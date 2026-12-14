import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { digestOf } from "../../contracts/testing/history.js";
import { releaseChecks } from "./cut.js";
import { openingChecks, rehearse } from "./rehearsal.js";
import type { RehearsalOptions } from "./rehearsal.js";
import {
  FAKE_GENERATORS,
  READY_FORMATS,
  READY_MODULE,
  READY_NOTES,
  fakeCheck,
  scratchCut,
} from "./scratchRelease.js";

type Scratch = ReturnType<typeof scratchCut>;
type FakeCheck = ReturnType<typeof fakeCheck>;

const NOTES = "docs/releases/0.2.0.md";
const REHEARSAL =
  "~ rehearsal of 0.2.0: no git check, no notes check, nothing committed, tagged or pushed";
const LOCKED_FORMATS = READY_FORMATS.map(({ name }) => ({ name, stamp: "0.1.0" }));

const made: Scratch[] = [];

afterEach(() => {
  for (const scratch of made.splice(0)) {
    scratch.remove();
  }
});

/** A scratch repository ready to cut, removed after the test. */
function ready(): Scratch {
  const scratch = scratchCut();
  made.push(scratch);
  return scratch;
}

/** A fake check named `label`, which appends its name to `record`. */
function recorded(label: string, record: string): FakeCheck {
  const line = JSON.stringify(`${label}\n`);
  return fakeCheck(label, `require("node:fs").appendFileSync(${JSON.stringify(record)}, ${line});`);
}

/** A fake check named `label`, which writes the text of each of `files` into `record`. */
function looking(label: string, files: readonly string[], record: string): FakeCheck {
  return fakeCheck(
    label,
    [
      'const fs = require("node:fs");',
      `const seen = ${JSON.stringify(files)}.map((file) => fs.readFileSync(file, "utf8"));`,
      `fs.writeFileSync(${JSON.stringify(record)}, seen.join(""));`,
    ].join(" "),
  );
}

/** A fake check named `label`, which writes `file`, its folders created. */
function writing(label: string, file: string): FakeCheck {
  const name = JSON.stringify(file);
  return fakeCheck(
    label,
    [
      'const fs = require("node:fs");',
      `fs.mkdirSync(require("node:path").dirname(${name}), { recursive: true });`,
      `fs.writeFileSync(${name}, "written by a check");`,
    ].join(" "),
  );
}

/** The release checks, `refusing` in the place of the one it names, every other appending its name
 *  to `record`. */
function refusedAt(refusing: FakeCheck, record: string): RehearsalOptions["checks"] {
  return (version) =>
    releaseChecks(version).map(({ label }) =>
      label === refusing.label ? refusing : recorded(label, record),
    );
}

/** Rehearses in `scratch` with fake generators, every check passing unless `options` says
 *  otherwise, and captures its lines. */
function rehearsed(
  scratch: Scratch,
  options: Partial<Pick<RehearsalOptions, "checks" | "openingChecks" | "formats">> = {},
): { readonly code: number; readonly out: readonly string[]; readonly err: readonly string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const code = rehearse({
    root: scratch.root,
    env: scratch.env,
    formats: READY_FORMATS,
    generators: FAKE_GENERATORS,
    checks: (version) => releaseChecks(version).map(({ label }) => fakeCheck(label, "")),
    openingChecks: () => openingChecks().map(({ label }) => fakeCheck(label, "")),
    stdio: "pipe",
    output: {
      out: (line): void => {
        out.push(line);
      },
      err: (line): void => {
        err.push(line);
      },
    },
    ...options,
  });
  return { code, out, err };
}

describe("a rehearsal", () => {
  test("fails on a test that holds only until the next release, changing nothing", () => {
    const scratch = ready();
    const before = scratch.state();
    const releaseBound = fakeCheck(
      "pnpm test",
      [
        'const { version } = JSON.parse(require("node:fs").readFileSync("package.json", "utf8"));',
        'if (version !== "0.2.0") { console.error("failed: names 0.2.0"); process.exit(1); }',
      ].join(" "),
    );
    const { code, err } = rehearsed(scratch, { openingChecks: () => [releaseBound] });
    expect({ code, err, after: scratch.state() }).toStrictEqual({
      code: 1,
      err: ["failed: names 0.2.0", "✗ pnpm test failed (output above)"],
      after: before,
    });
  });

  test("passes on skeleton notes and locked formats, leaving every file as it was", () => {
    const scratch = ready();
    scratch.write({ [NOTES]: "# holdline 0.2.0\n" });
    scratch.commit("a skeleton");
    const before = scratch.state();
    const { code, out, err } = rehearsed(scratch, { formats: LOCKED_FORMATS });
    expect({ code, out, err, after: scratch.state() }).toStrictEqual({
      code: 0,
      out: [
        REHEARSAL,
        "✓ froze nothing: every format is locked",
        "✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md",
        "✓ preflight v0.2.0, check:full, audit:security, site:build, build, package verification",
        "✓ opened 0.3.0: package.json, docs/releases/0.3.0.md",
        "✓ typecheck, test",
        "✓ working tree as it was",
      ],
      err: [],
      after: before,
    });
  });

  test("keeps the uncommitted edits of a dirty tree", () => {
    const scratch = ready();
    scratch.write({
      "README.md": "# an uncommitted edit\n",
      "draft.txt": "not tracked yet\n",
      [NOTES]: `${READY_NOTES}- Not committed yet.\n`,
    });
    const before = scratch.state();
    const { code, err } = rehearsed(scratch);
    expect({ code, err, after: scratch.state() }).toStrictEqual({
      code: 0,
      err: [],
      after: before,
    });
  });

  test("shows its release checks the frozen lock, the Formats section and the opened version", () => {
    const scratch = ready();
    const before = scratch.state();
    const record = path.join(scratch.folder, "seen.txt");
    const look = looking("pnpm check:full", ["history.lock.json", NOTES, "package.json"], record);
    expect(rehearsed(scratch, { checks: () => [look] }).code).toBe(0);
    const seen = readFileSync(record, "utf8");
    expect(seen).toContain(`"0.2.0": "${digestOf(READY_MODULE)}"`);
    expect(seen).toContain("## Formats");
    expect(seen).toContain('"version": "0.2.0"');
    expect(scratch.state()).toStrictEqual(before);
  });

  test("shows its opening checks the next version", () => {
    const scratch = ready();
    const before = scratch.state();
    const record = path.join(scratch.folder, "seen.txt");
    const look = looking("pnpm test", ["package.json"], record);
    expect(rehearsed(scratch, { openingChecks: () => [look] }).code).toBe(0);
    expect(readFileSync(record, "utf8")).toContain('"version": "0.3.0"');
    expect(scratch.state()).toStrictEqual(before);
  });

  test("stops at a failed release check, before it opens the next minor", () => {
    const scratch = ready();
    const before = scratch.state();
    const record = path.join(scratch.folder, "ran.txt");
    const refusing = fakeCheck(
      "pnpm check:full",
      'console.error("refused: json/x.schema.json is not formatted"); process.exit(1);',
    );
    const { code, out, err } = rehearsed(scratch, {
      checks: refusedAt(refusing, record),
      openingChecks: () => openingChecks().map(({ label }) => recorded(label, record)),
    });
    expect({ code, err, ran: readFileSync(record, "utf8") }).toStrictEqual({
      code: 1,
      err: [
        "refused: json/x.schema.json is not formatted",
        "✗ pnpm check:full failed (output above)",
      ],
      ran: "preflight v0.2.0\n",
    });
    expect(out.filter((line) => line.startsWith("✓ opened"))).toStrictEqual([]);
    expect(scratch.state()).toStrictEqual(before);
  });
});

describe("a change the release checks make", () => {
  test("outside the cut's files fails the rehearsal, naming it, before the opening", () => {
    const scratch = ready();
    const before = scratch.state();
    const record = path.join(scratch.folder, "ran.txt");
    const stray = "site/public/stray.json";
    const { code, out, err } = rehearsed(scratch, {
      checks: () => [writing("pnpm site:build", stray)],
      openingChecks: () => openingChecks().map(({ label }) => recorded(label, record)),
    });
    expect({ code, err, opening: existsSync(record) }).toStrictEqual({
      code: 1,
      err: [`✗ the release checks failed: changed outside the cut's files: ${stray}`],
      opening: false,
    });
    expect(out.filter((line) => line.startsWith("✓ opened"))).toStrictEqual([]);
    expect(out.at(-1)).toBe(`✓ put back the files it wrote; left in place: ${stray}`);
    rmSync(path.join(scratch.root, stray));
    expect(scratch.state()).toStrictEqual(before);
  });

  test("to a file git ignores is not refused", () => {
    const scratch = ready();
    scratch.write({ ".gitignore": "dist/\n" });
    scratch.commit("ignore dist");
    const build = writing("pnpm build", "dist/index.js");
    const { code, err } = rehearsed(scratch, { checks: () => [build] });
    expect({ code, err }).toStrictEqual({ code: 0, err: [] });
  });

  test("to a committed file outside the cut's files is refused", () => {
    const scratch = ready();
    const rewrite = writing("pnpm check:full", "README.md");
    const { code, err } = rehearsed(scratch, { checks: () => [rewrite] });
    expect({ code, err }).toStrictEqual({
      code: 1,
      err: ["✗ the release checks failed: changed outside the cut's files: README.md"],
    });
  });
});

describe("the opening checks", () => {
  test("are pnpm typecheck, then pnpm test", () => {
    expect(openingChecks()).toStrictEqual([
      { label: "pnpm typecheck", command: "pnpm", args: ["typecheck"] },
      { label: "pnpm test", command: "pnpm", args: ["test"] },
    ]);
  });
});
