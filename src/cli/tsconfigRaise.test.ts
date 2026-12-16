// `holdline tsconfig raise` run as a project runs it: in a fixture repository whose HEAD holds two
// configurations' own files, a resolved configuration on stdin, its exit code, stdout, stderr and the
// baseline's bytes the real ones. One `describe` per acceptance criterion; its refusals are in
// tsconfigRaiseRefusals.test.ts.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { hashOf } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import { answerOf } from "./testing/tsconfigProject.js";
import {
  BASELINE,
  COMMIT_LINE,
  HEAD_BASELINE,
  RAISED,
  RESOLVED,
  WARNING,
  raisedWith,
  raiseProject,
} from "./testing/tsconfigRaiseProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";

let project: TsconfigProject;

beforeEach(() => {
  project = raiseProject();
});

afterEach(() => {
  project.remove();
});

const short = (): string => hashOf(project.dir).slice(0, 7);

describe("ac-tsconfig-raise: a looser option is added, everything else kept", () => {
  test("writes the raise, lists what is new and gone, and ends with the commit line", () => {
    project.commit();
    expect(project.holdline(["raise"], RESOLVED)).toStrictEqual({
      code: 0,
      stdout: [
        `✓ raised tsconfig-baseline.json from HEAD (${short()}): tsconfig.json, 1 added, with the reason \`debt\``,
        "  tsconfig.json  erasableSyntaxOnly    new",
        WARNING,
        "  tsconfig.json  isolatedDeclarations",
        "→ format tsconfig-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base",
        COMMIT_LINE,
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(project.read(BASELINE)).toBe(RAISED);
  });

  test("--reason names the added entry only", () => {
    project.commit();
    expect(project.holdline(["raise", "--reason", "turned on"], RESOLVED).code).toBe(0);
    expect(project.read(BASELINE)).toBe(raisedWith("turned on"));
  });
});

describe("ac-nothing: with nothing past, nothing is raised", () => {
  test("says so, names the entry no longer needed and leaves the file", () => {
    project.write({ [BASELINE]: RAISED });
    project.commit();
    expect(project.holdline(["raise"], RESOLVED)).toStrictEqual({
      code: 0,
      stdout: [
        `✓ nothing past tsconfig-baseline.json at HEAD (${short()}): nothing raised`,
        WARNING,
        "  tsconfig.json  isolatedDeclarations",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(project.read(BASELINE)).toBe(RAISED);
  });
});

describe("ac-rerun: a raise run again over the formatted raise leaves the formatter's bytes", () => {
  test("same rows, exit 0, the file as formatted", () => {
    project.commit();
    const first = project.holdline(["raise"], RESOLVED);
    expect(first.code).toBe(0);
    const formatted = `${JSON.stringify(JSON.parse(project.read(BASELINE)), null, 4)}\n`;
    expect(formatted).not.toBe(RAISED);
    project.write({ [BASELINE]: formatted });
    expect(project.holdline(["raise"], RESOLVED)).toStrictEqual(first);
    expect(project.read(BASELINE)).toBe(formatted);
  });
});

describe("ac-json: raise --json answers a tsconfig-answer at 0.3.0", () => {
  test("with command raise and the raise under raised", () => {
    project.commit();
    expect(project.read(BASELINE)).toBe(HEAD_BASELINE);
    const ran = project.holdline(["raise", "--json"], RESOLVED);
    expect(ran.code).toBe(0);
    expect(holdline.parseDocument(ran.stdout)).toMatchObject({
      ok: true,
      format: "tsconfig-answer",
      stamp: "0.3.0",
    });
    expect(answerOf(ran.stdout)).toStrictEqual({
      tool: "tsconfig",
      command: "raise",
      ok: true,
      config: "tsconfig.json",
      typescript: "7.0.2",
      looser: [],
      stale: [],
      unreasoned: [],
      baseline: { entries: 3, debt: 1 },
      raised: {
        from: { ref: "HEAD", commit: hashOf(project.dir) },
        reason: "debt",
        added: [{ option: "erasableSyntaxOnly", reason: "debt" }],
        gone: [{ option: "isolatedDeclarations", reason: "Declarations are inferred." }],
      },
    });
  });
});

describe("holdline tsconfig raise --help", () => {
  test("shows --project and --reason, and no --base", () => {
    const ran = project.holdline(["raise", "--help"], "");
    expect(ran.stdout).toContain("--project <path>");
    expect(ran.stdout).toContain("--reason <text>");
    expect(ran.stdout).not.toContain("--base <ref>");
  });
});
