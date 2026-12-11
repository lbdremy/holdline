// `holdline knip raise` refused, run as a project runs it: an empty `--reason`, a working copy
// other than HEAD's and the raise, no git or no baseline at HEAD, and a report prune refuses. Each
// writes nothing. One `describe` per acceptance criterion.
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { answerOf, reportText } from "./testing/knipReports.js";
import {
  BASELINE,
  GONE,
  HEAD_BASELINE,
  KEPT,
  PRODUCTION,
  baselineOf,
  raiseProject,
} from "./testing/knipRaiseProject.js";
import type { RaiseProject } from "./testing/knipRaiseProject.js";
import { runHoldline } from "./testing/runHoldline.js";

let project: RaiseProject;

beforeEach(() => {
  project = raiseProject();
});

afterEach(() => {
  project.repository.remove();
});

/** The reason a `--json` raise was refused with. */
const refusedWith = (): string | undefined =>
  answerOf(project.raise(["--json"]).stdout).refused?.reason;

describe("ac-reason-empty: an empty --reason is a wrong call", () => {
  test.each(["", "  "])("--reason %j exits 64 and writes nothing", (reason) => {
    project.commit();
    const ran = project.raise(["--reason", reason]);
    expect(ran).toMatchObject({ code: 64, stdout: "" });
    expect(ran.stderr.split("\n")[0]).toBe("error: option '--reason <text>' needs a text");
    expect(project.repository.read(BASELINE)).toBe(HEAD_BASELINE);
  });
});

describe("ac-modified: a working copy other than HEAD's and the raise is refused", () => {
  const STDERR =
    "✗ knip-baseline.json differs from HEAD's: commit it, or restore it (`git restore knip-baseline.json`), then raise.\n";

  test.each([
    { copy: "with a reason edited", text: baselineOf([KEPT, "edited"], [GONE, "debt"]) },
    { copy: "that does not parse", text: "{oops" },
  ])("$copy: exit 2, baseline-modified, left as it was", ({ text }) => {
    project.commit();
    project.repository.write({ [BASELINE]: text });
    expect(project.raise()).toStrictEqual({ code: 2, stdout: "", stderr: STDERR });
    expect(refusedWith()).toBe("baseline-modified");
    expect(project.repository.read(BASELINE)).toBe(text);
  });

  test("that was deleted: exit 2, baseline-modified, still absent", () => {
    project.commit();
    rmSync(path.join(project.repository.dir, BASELINE));
    expect(project.raise()).toStrictEqual({ code: 2, stdout: "", stderr: STDERR });
    expect(refusedWith()).toBe("baseline-modified");
    expect(project.present()).toBe(false);
  });
});

describe("ac-refused-git: no raise without git and HEAD's baseline", () => {
  test("a folder in no work tree: no-git, nothing written", () => {
    const empty = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-no-git-")));
    try {
      const ran = runHoldline(["knip", "raise", "--json"], { cwd: empty, input: PRODUCTION });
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
        "✗ HEAD holds no knip-baseline.json: write the first one with `holdline knip init`.\n",
    });
    expect(refusedWith()).toBe("no-baseline");
    expect(project.present()).toBe(false);
  });

  test("HEAD's with two entries for one key: duplicate-entries", () => {
    const twice = baselineOf([KEPT, "debt"], [KEPT, "debt"]);
    project.commit(twice);
    expect(refusedWith()).toBe("duplicate-entries");
    expect(project.repository.read(BASELINE)).toBe(twice);
  });
});

describe("ac-report-refused: a report prune refuses, raise refuses", () => {
  test("a configuration hint: exit 2, config-hints, the baseline unchanged", () => {
    project.commit();
    const call = {
      cwd: project.repository.dir,
      input: reportText([KEPT], { hints: [{ type: "entry-empty", identifier: "src/nope.ts" }] }),
    };
    const ran = runHoldline(["knip", "raise"], call);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("entry-empty  src/nope.ts");
    expect(ran.stderr).toContain("holdline knip raise");
    const json = runHoldline(["knip", "raise", "--json"], call);
    expect(answerOf(json.stdout).refused?.reason).toBe("config-hints");
    expect(project.repository.read(BASELINE)).toBe(HEAD_BASELINE);
  });
});
