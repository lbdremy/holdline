// `holdline knip raise` run as a project runs it: in a fixture repository whose HEAD holds a
// baseline, the production run's report on stdin and the default run's in a file, its exit code,
// stdout, stderr and the baseline's bytes the real ones. One `describe` per acceptance criterion;
// its refusals are in knipRaiseRefusals.test.ts.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { hashOf } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf, finding } from "./testing/knipReports.js";
import {
  ADDED,
  BASELINE,
  COMMIT_LINE,
  GONE,
  KEPT,
  RAISED,
  WARNING,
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

const raisedText = (): string =>
  [
    `✓ raised knip-baseline.json from HEAD (${project.short()}): 1 added, with the reason \`debt\``,
    "  src/b.ts    exports  runLegacy   new",
    WARNING,
    "  src/old.ts  files    src/old.ts",
    "→ format knip-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base",
    COMMIT_LINE,
    "",
  ].join("\n");

describe("ac-knip-raise: new findings are added, every entry kept", () => {
  test("writes the raise, lists what is new and gone, and ends with the commit line", () => {
    project.commit();
    expect(project.raise()).toStrictEqual({ code: 0, stdout: raisedText(), stderr: "" });
    expect(project.repository.read(BASELINE)).toBe(RAISED);
  });

  test("--reason names the added entry only", () => {
    project.commit();
    expect(project.raise(["--reason", "turned on"]).code).toBe(0);
    expect(project.repository.read(BASELINE)).toBe(
      baselineOf([KEPT, "plugin loader"], [ADDED, "turned on"], [GONE, "debt"]),
    );
  });
});

describe("ac-nothing: with nothing past, nothing is raised", () => {
  test("says so, names the gone entry, prints no closing line and leaves the file", () => {
    project.commit(RAISED);
    expect(project.raise()).toStrictEqual({
      code: 0,
      stdout: [
        `✓ nothing past knip-baseline.json at HEAD (${project.short()}): nothing raised`,
        WARNING,
        "  src/old.ts  files  src/old.ts",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(project.repository.read(BASELINE)).toBe(RAISED);
  });
});

describe("ac-rerun: a raise run again over the formatted raise leaves the formatter's bytes", () => {
  test("same rows, exit 0, the file as formatted", () => {
    project.commit();
    const first = project.raise();
    expect(first.code).toBe(0);
    const formatted = `${JSON.stringify(JSON.parse(project.repository.read(BASELINE)), null, 4)}\n`;
    expect(formatted).not.toBe(RAISED);
    project.repository.write({ [BASELINE]: formatted });
    expect(project.raise()).toStrictEqual(first);
    expect(project.repository.read(BASELINE)).toBe(formatted);
  });
});

describe("ac-json: raise --json answers a knip-answer at 0.2.0", () => {
  test("with command raise and the raise under raised", () => {
    project.commit();
    const ran = project.raise(["--json"]);
    expect(ran.code).toBe(0);
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      format: "knip-answer",
      stamp: "0.2.0",
    });
    expect(answerOf(ran.stdout)).toStrictEqual({
      tool: "knip",
      command: "raise",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      hints: [],
      baseline: { entries: 3, debt: 2 },
      raised: {
        from: { ref: "HEAD", commit: hashOf(project.repository.dir) },
        reason: "debt",
        added: [Object.assign(finding(ADDED), { reason: "debt" })],
        gone: [Object.assign(finding(GONE), { reason: "debt" })],
      },
    });
  });
});

describe("holdline knip raise --help", () => {
  test("shows --report and --reason, and no --base", () => {
    project.commit();
    const ran = runHoldline(["knip", "raise", "--help"], {
      cwd: project.repository.dir,
      input: "",
    });
    expect(ran.stdout).toContain("--report <file>");
    expect(ran.stdout).toContain("--reason <text>");
    expect(ran.stdout).not.toContain("--base <ref>");
  });
});
