// `holdline tsconfig raise` refused, run as a project runs it: a configuration HEAD does not hold, an
// empty `--reason`, a working copy other than HEAD's and the raise, no git or no baseline at HEAD, and a
// pipe prune refuses. Each writes nothing. One `describe` per acceptance criterion.
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { runHoldline } from "./testing/runHoldline.js";
import { answerOf, baselineOf, entry, resolvedOf, STRICTEST } from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";
import { BASELINE, HEAD_BASELINE, RESOLVED, raiseProject } from "./testing/tsconfigRaiseProject.js";

let project: TsconfigProject;

beforeEach(() => {
  project = raiseProject();
});

afterEach(() => {
  project.remove();
});

/** The reason a `--json` raise was refused with. */
const refusedWith = (): string | undefined =>
  answerOf(project.holdline(["raise", "--json"], RESOLVED).stdout).refused?.reason;

describe("ac-tsconfig-unlisted: a configuration HEAD does not hold is refused", () => {
  test("exit 2, naming init, the file unchanged", () => {
    project.write({ "tsconfig.e2e.json": '{ "extends": "./tsconfig.json" }\n' });
    project.commit();
    expect(project.holdline(["raise", "--project", "tsconfig.e2e.json"], RESOLVED)).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ HEAD holds no tsconfig.e2e-baseline.json: write the first one with `holdline tsconfig init --project tsconfig.e2e.json`.\n",
    });
    expect(project.read(BASELINE)).toBe(HEAD_BASELINE);
  });
});

describe("ac-reason-empty: an empty --reason is a wrong call", () => {
  test.each(["", "  "])("--reason %j exits 64 and writes nothing", (reason) => {
    project.commit();
    const ran = project.holdline(["raise", "--reason", reason], RESOLVED);
    expect(ran).toMatchObject({ code: 64, stdout: "" });
    expect(ran.stderr.split("\n")[0]).toBe("error: option '--reason <text>' needs a text");
    expect(project.read(BASELINE)).toBe(HEAD_BASELINE);
  });
});

describe("ac-modified: a working copy other than HEAD's and the raise is refused", () => {
  const STDERR =
    "✗ tsconfig-baseline.json differs from HEAD's: commit it, or restore it (`git restore tsconfig-baseline.json`), then raise.\n";

  test.each([
    { copy: "edited", text: baselineOf(["tsconfig.json"], [entry("skipLibCheck", "edited")]) },
    { copy: "that does not parse", text: "{oops" },
  ])("$copy: exit 2, baseline-modified, left as it was", ({ text }) => {
    project.commit();
    project.write({ [BASELINE]: text });
    expect(project.holdline(["raise"], RESOLVED)).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: STDERR,
    });
    expect(refusedWith()).toBe("baseline-modified");
    expect(project.read(BASELINE)).toBe(text);
  });

  test("that was deleted: exit 2, baseline-modified, still absent", () => {
    project.commit();
    rmSync(path.join(project.dir, BASELINE));
    expect(project.holdline(["raise"], RESOLVED).stderr).toBe(STDERR);
    expect(refusedWith()).toBe("baseline-modified");
    expect(existsSync(path.join(project.dir, BASELINE))).toBe(false);
  });
});

describe("ac-refused-git: no raise without git and HEAD's baseline", () => {
  test("a folder in no work tree: no-git, nothing written", () => {
    const empty = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-no-git-")));
    try {
      const ran = runHoldline(["tsconfig", "raise", "--json"], { cwd: empty, input: RESOLVED });
      expect(ran.code).toBe(2);
      expect(answerOf(ran.stdout)).toMatchObject({
        command: "raise",
        refused: {
          reason: "no-git",
          message: "`raise` reads the baseline committed at HEAD: not a git repository",
        },
      });
      expect(existsSync(path.join(empty, BASELINE))).toBe(false);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  test("HEAD with no baseline: no-baseline, naming init", () => {
    rmSync(path.join(project.dir, BASELINE));
    project.commit();
    expect(project.holdline(["raise"], RESOLVED)).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ HEAD holds no tsconfig-baseline.json: write the first one with `holdline tsconfig init --project tsconfig.json`.\n",
    });
    expect(refusedWith()).toBe("no-baseline");
    expect(existsSync(path.join(project.dir, BASELINE))).toBe(false);
  });

  test("HEAD's with two entries for one key: duplicate-entries", () => {
    const twice = baselineOf(["tsconfig.json"], [entry("skipLibCheck"), entry("skipLibCheck")]);
    project.write({ [BASELINE]: twice });
    project.commit();
    expect(refusedWith()).toBe("duplicate-entries");
    expect(project.read(BASELINE)).toBe(twice);
  });
});

describe("ac-report-refused: a pipe prune refuses, raise refuses", () => {
  test("a pipe of another configuration: exit 2, pipe-mismatch, the baseline unchanged", () => {
    project.commit();
    const other = resolvedOf({ ...STRICTEST, skipLibCheck: false });
    const ran = project.holdline(["raise", "--json"], other);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout).refused?.reason).toBe("pipe-mismatch");
    expect(project.read(BASELINE)).toBe(HEAD_BASELINE);
  });
});
