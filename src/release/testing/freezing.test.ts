import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Result } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { digestOf, readLock } from "../../contracts/testing/history.js";
import { completeNotes, cycleStamps, formatsSection, freeze, regenerate } from "./freezing.js";

const NAMES = [
  "oxlint-baseline",
  "check-answer",
  "tsconfig-baseline",
  "tsconfig-answer",
  "knip-report",
  "knip-baseline",
  "knip-answer",
];
const MODULE = "export const OxlintBaselineV020 = 1;\n";
const MODULE_PATH = "src/contracts/frozen/oxlint-baseline/v0.2.0.ts";
const NOTES = "# holdline 0.2.0\n\n- A change.\n\n## More\n\nThe maintainer's words.\n";
const NOTES_PATH = "docs/releases/0.2.0.md";
const URL_020 = "https://unpkg.com/@lbdremy/holdline@0.2.0/json/oxlint-baseline.schema.json";

/** The lock of every format at 0.1.0, as the committed file has it. */
const LOCKED = Object.fromEntries(NAMES.map((name) => [name, { "0.1.0": digestOf(name) }]));
const LOCK = `${JSON.stringify({ formats: LOCKED }, null, 2)}\n`;

const formats = (oxlint: string): { name: string; stamp: string }[] =>
  NAMES.map((name) => ({ name, stamp: name === "oxlint-baseline" ? oxlint : "0.1.0" }));

let root: string;

const write = (file: string, text: string): void => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};

const read = (file: string): string => readFileSync(path.join(root, file), "utf8");

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "holdline-freezing-"));
  write("history.lock.json", LOCK);
  write(NOTES_PATH, NOTES);
  write(MODULE_PATH, MODULE);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** The freeze of the cut of 0.2.0 over the lock on disk. */
function freezeCut(written: Parameters<typeof freeze>[0]["formats"]): ReturnType<typeof freeze> {
  const lock = Result.getOrThrow(readLock(read("history.lock.json")));
  return freeze({ root, formats: written, lock, opened: "0.2.0" });
}

describe("freezing the cycle's stamps", () => {
  test("locks the opened stamp at its module's digest, every locked entry as it was", () => {
    expect(Result.getOrThrow(freezeCut(formats("0.2.0")))).toStrictEqual({
      frozen: [{ name: "oxlint-baseline", stamp: "0.2.0", previous: "0.1.0" }],
      line: "✓ froze oxlint-baseline 0.2.0 in history.lock.json",
      paths: ["history.lock.json"],
    });
    const before = `"${digestOf("oxlint-baseline")}"`;
    const after = `${before},\n      "0.2.0": "${digestOf(MODULE)}"`;
    expect(read("history.lock.json")).toBe(LOCK.replace(before, after));
  });

  test("takes only the opened stamps the lock does not record, in the given order", () => {
    const written = [
      { name: "knip-answer", stamp: "0.2.0" },
      { name: "check-answer", stamp: "0.1.0" },
      { name: "added", stamp: "0.2.0" },
      { name: "locked", stamp: "0.2.0" },
    ];
    const lock = { formats: { locked: { "0.2.0": digestOf(MODULE) } } };
    expect(cycleStamps({ formats: written, lock, opened: "0.2.0" })).toStrictEqual([
      { name: "knip-answer", stamp: "0.2.0" },
      { name: "added", stamp: "0.2.0" },
    ]);
  });

  test("refuses a missing module and writes nothing", () => {
    const written = [...formats("0.2.0"), { name: "added", stamp: "0.2.0" }];
    expect(freezeCut(written)).toStrictEqual(
      Result.fail("added: src/contracts/frozen/added/v0.2.0.ts does not exist"),
    );
    expect(read("history.lock.json")).toBe(LOCK);
  });
});

describe("the release notes", () => {
  test("keep their lines and end with the formats frozen", () => {
    const { frozen } = Result.getOrThrow(freezeCut(formats("0.2.0")));
    expect(completeNotes({ root, opened: "0.2.0", frozen })).toStrictEqual(
      Result.succeed({ paths: [NOTES_PATH] }),
    );
    expect(read(NOTES_PATH)).toBe(
      `${NOTES}\n## Formats\n\n- \`oxlint-baseline\` is stamped 0.2.0: ${URL_020}. A file stamped 0.1.0 is still read, upgraded in memory; a holdline before 0.2.0 refuses a file stamped 0.2.0.\n`,
    );
  });

  test("say that a format with no older stamp is new", () => {
    const frozen = [{ name: "oxlint-baseline", stamp: "0.2.0", previous: undefined }];
    expect(formatsSection(frozen)).toStrictEqual([
      `- \`oxlint-baseline\` is new, stamped 0.2.0: ${URL_020}.`,
    ]);
  });

  test("name every holdline before the release as refusing it, not the previous stamp", () => {
    const URL_050 = "https://unpkg.com/@lbdremy/holdline@0.5.0/json/oxlint-baseline.schema.json";
    const frozen = [{ name: "oxlint-baseline", stamp: "0.5.0", previous: "0.1.0" }];
    expect(formatsSection(frozen)).toStrictEqual([
      `- \`oxlint-baseline\` is stamped 0.5.0: ${URL_050}. A file stamped 0.1.0 is still read, upgraded in memory; a holdline before 0.5.0 refuses a file stamped 0.5.0.`,
    ]);
  });

  test("and the lock stay byte for byte when every format is locked", () => {
    const step = Result.getOrThrow(freezeCut(formats("0.1.0")));
    expect(step).toStrictEqual({
      frozen: [],
      line: "✓ froze nothing: every format is locked",
      paths: [],
    });
    expect(completeNotes({ root, opened: "0.2.0", frozen: step.frozen })).toStrictEqual(
      Result.succeed({ paths: [] }),
    );
    expect(read("history.lock.json")).toBe(LOCK);
    expect(read(NOTES_PATH)).toBe(NOTES);
  });
});

describe("regenerating", () => {
  /** A generator that records that it ran, then exits with `code`. */
  function generator(word: string, code = 0): { command: string; args: string[] } {
    const script = `require("node:fs").appendFileSync("generated.txt", "${word};"); process.exit(${code})`;
    return { command: process.execPath, args: ["-e", script] };
  }

  test("runs the generators in order and names what they write", () => {
    const generators = [generator("schemas"), generator("usage"), generator("reference")];
    expect(regenerate({ root, generators })).toStrictEqual(
      Result.succeed({
        line: "✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md",
        paths: ["json", "holdline.usage.kdl", "docs/cli/reference.md"],
      }),
    );
    expect(read("generated.txt")).toBe("schemas;usage;reference;");
  });

  test("stops at the first generator that fails, naming it", () => {
    const failing = generator("usage", 3);
    const generators = [generator("schemas"), failing, generator("reference")];
    const result = regenerate({ root, generators });
    expect(Result.getOrThrow(Result.flip(result))).toContain(
      `${[failing.command, ...failing.args].join(" ")} failed`,
    );
    expect(read("generated.txt")).toBe("schemas;usage;");
  });
});
