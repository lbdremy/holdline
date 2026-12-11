// `holdline oxlint raise` refused, run as a project runs it: an empty `--reason`, a working copy
// other than HEAD's and the raise, no git or no baseline at HEAD, and a report prune refuses. Each
// writes nothing. One `describe` per acceptance criterion.
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { answerOf, reportOf } from "./testing/oxlintReports.js";
import {
  BASELINE,
  HEAD_BASELINE,
  KEPT,
  OLD,
  REPORT,
  SOURCES,
  baselineOf,
  raiseProject,
} from "./testing/oxlintRaiseProject.js";
import type { RaiseProject } from "./testing/oxlintRaiseProject.js";
import { runHoldline } from "./testing/runHoldline.js";

let project: RaiseProject;

beforeEach(() => {
  project = raiseProject();
});

afterEach(() => {
  project.repository.remove();
});

/** The reason a `--json` raise of `input` was refused with. */
const refusedWith = (input = REPORT): string | undefined =>
  answerOf(project.raise(input, ["--json"]).stdout).refused?.reason;

describe("ac-reason-empty: an empty --reason is a wrong call", () => {
  test.each(["", "  "])("--reason %j exits 64 and writes nothing", (reason) => {
    project.commit();
    const ran = project.raise(REPORT, ["--reason", reason]);
    expect(ran).toMatchObject({ code: 64, stdout: "" });
    expect(ran.stderr.split("\n")[0]).toBe("error: option '--reason <text>' needs a text");
    expect(project.repository.read(BASELINE)).toBe(HEAD_BASELINE);
  });
});

describe("ac-modified: a working copy other than HEAD's and the raise is refused", () => {
  const MODIFIED = "oxlint-baseline.json differs from HEAD's";

  test.each([
    { copy: "with a reason edited", text: baselineOf({ ...KEPT, reason: "edited" }, OLD) },
    { copy: "that does not parse", text: "{oops" },
  ])("$copy: exit 2, baseline-modified, left as it was", ({ text }) => {
    project.commit();
    project.repository.write({ [BASELINE]: text });
    const ran = project.raise();
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toBe(
      `✗ ${MODIFIED}: commit it, or restore it (\`git restore oxlint-baseline.json\`), then raise.\n`,
    );
    expect(refusedWith()).toBe("baseline-modified");
    expect(project.repository.read(BASELINE)).toBe(text);
  });

  test("that was deleted: exit 2, baseline-modified, still absent", () => {
    project.commit();
    rmSync(path.join(project.repository.dir, BASELINE));
    const ran = project.raise();
    expect(ran.code).toBe(2);
    expect(ran.stderr).toContain(MODIFIED);
    expect(refusedWith()).toBe("baseline-modified");
    expect(project.present()).toBe(false);
  });
});

describe("ac-refused-git: no raise without git and HEAD's baseline", () => {
  test("a folder in no work tree: no-git, nothing written", () => {
    const empty = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-no-git-")));
    try {
      const ran = runHoldline(["oxlint", "raise", "--json"], { cwd: empty, input: REPORT });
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
    project.commit(null);
    expect(project.raise()).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ HEAD holds no oxlint-baseline.json: write the first one with `holdline oxlint init`.\n",
    });
    expect(refusedWith()).toBe("no-baseline");
    expect(project.present()).toBe(false);
  });

  test("HEAD naming no commit: no-baseline", () => {
    project.repository.write({ ...SOURCES, [BASELINE]: HEAD_BASELINE });
    const ran = project.raise(REPORT, ["--json"]);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout).refused?.reason).toBe("no-baseline");
    expect(project.repository.read(BASELINE)).toBe(HEAD_BASELINE);
  });

  test("HEAD's with two entries for one key: duplicate-entries", () => {
    const twice = baselineOf(KEPT, KEPT);
    project.commit(twice);
    const ran = project.raise(REPORT, ["--json"]);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout).refused?.reason).toBe("duplicate-entries");
    expect(project.repository.read(BASELINE)).toBe(twice);
  });
});

describe("ac-report-refused: a report prune refuses, raise refuses", () => {
  test.each([
    { input: "", reason: "stdin-empty", names: "no Oxlint report on stdin" },
    {
      input: reportOf(5),
      reason: "file-count",
      names: "Oxlint linted 5 files; holdline reads the directives of 3",
    },
    {
      input: reportOf(2),
      reason: "file-count",
      names: "Oxlint linted 2 files; holdline reads the directives of 3",
    },
  ])("$reason: exit 2, the baseline unchanged", ({ input, reason, names }) => {
    project.commit();
    const ran = project.raise(input);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(names);
    expect(refusedWith(input)).toBe(reason);
    expect(project.repository.read(BASELINE)).toBe(HEAD_BASELINE);
  });
});
