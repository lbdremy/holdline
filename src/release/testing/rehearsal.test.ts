import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { digestOf } from "../../contracts/testing/history.js";
import type { CutOptions } from "./cut.js";
import { rehearsalChecks, rehearse } from "./rehearsal.js";
import {
  FAKE_GENERATORS,
  READY_FORMATS,
  READY_MODULE,
  READY_NOTES,
  fakeCheck,
  scratchCut,
} from "./scratchRelease.js";

type Scratch = ReturnType<typeof scratchCut>;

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

/** Rehearses in `scratch` with fake generators, every check passing unless `options` says
 *  otherwise, and captures its lines. */
function rehearsed(
  scratch: Scratch,
  options: Partial<Pick<CutOptions, "checks" | "formats">> = {},
): { readonly code: number; readonly out: readonly string[]; readonly err: readonly string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const code = rehearse({
    root: scratch.root,
    env: scratch.env,
    formats: READY_FORMATS,
    generators: FAKE_GENERATORS,
    checks: () => rehearsalChecks().map(({ label }) => fakeCheck(label, "")),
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
    const { code, err } = rehearsed(scratch, { checks: () => [releaseBound] });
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
      [NOTES]: `${READY_NOTES}- Not committed yet.\n`,
    });
    const before = scratch.state();
    const { code } = rehearsed(scratch);
    expect({ code, after: scratch.state() }).toStrictEqual({ code: 0, after: before });
  });

  test("shows its checks the frozen lock, the Formats section and the next version", () => {
    const scratch = ready();
    const before = scratch.state();
    const record = path.join(scratch.folder, "seen.txt");
    const files = ["history.lock.json", NOTES, "package.json"];
    const look = fakeCheck(
      "pnpm test",
      [
        'const fs = require("node:fs");',
        `const seen = ${JSON.stringify(files)}.map((file) => fs.readFileSync(file, "utf8"));`,
        `fs.writeFileSync(${JSON.stringify(record)}, seen.join(""));`,
      ].join(" "),
    );
    expect(rehearsed(scratch, { checks: () => [look] }).code).toBe(0);
    const seen = readFileSync(record, "utf8");
    expect(seen).toContain(`"0.2.0": "${digestOf(READY_MODULE)}"`);
    expect(seen).toContain("## Formats");
    expect(seen).toContain('"version": "0.3.0"');
    expect(scratch.state()).toStrictEqual(before);
  });
});

describe("the rehearsal's checks", () => {
  test("are pnpm typecheck, then pnpm test", () => {
    expect(rehearsalChecks()).toStrictEqual([
      { label: "pnpm typecheck", command: "pnpm", args: ["typecheck"] },
      { label: "pnpm test", command: "pnpm", args: ["test"] },
    ]);
  });
});
