// `holdline tsconfig check` run as a project runs it: in a fixture project, a resolved configuration
// on stdin, its exit code, stdout, stderr and the files' bytes the real ones.
import { afterEach, describe, expect, test } from "vitest";
import { tsconfigProjects } from "../contracts/testing/tsconfigProjects.js";
import {
  answerOf,
  baselineOf,
  entry,
  heldBytes,
  keysOf,
  nothingGrownSinceHead,
  passedLine,
  projectWith,
  recordedResolved as recorded,
  resolvedOf,
  STRICTEST,
} from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";
import type { Ran } from "./testing/runHoldline.js";

/** `STRICTEST` without `erasableSyntaxOnly`. */
const { erasableSyntaxOnly: _erasable, ...WITHOUT_ERASABLE } = STRICTEST;

const LISTED = baselineOf(["tsconfig.json"]);

const projects: TsconfigProject[] = [];

afterEach(() => {
  for (const project of projects.splice(0)) {
    project.remove();
  }
});

/** `projectWith`'s project, removed after the test. */
function projectOf(
  options: Readonly<Record<string, boolean>>,
  setup?: Parameters<typeof projectWith>[1],
): TsconfigProject {
  const project = projectWith(options, setup);
  projects.push(project);
  return project;
}

/** Commits the project, runs `check --base HEAD` with `args`, and asserts the configuration's and
 *  the baseline's bytes stay. */
function check(project: TsconfigProject, input: string, args: readonly string[] = []): Ran {
  const before = heldBytes(project);
  const ran = project.checkCommitted(args, input);
  expect(heldBytes(project)).toStrictEqual(before);
  return ran;
}

describe("holdline tsconfig check judges the configuration", () => {
  test("passes a configuration at its strictest, naming TypeScript 7.0.2 and 0 exceptions", () => {
    const project = projectOf(STRICTEST, { typescript: null });
    const ran = check(project, resolvedOf(STRICTEST), ["--typescript", "7.0.2"]);
    expect(ran).toMatchObject({ code: 0, stderr: "" });
    expect(ran.stdout).toBe(passedLine(project, "7.0.2", "0 exceptions, 0 debt"));
  });

  test("finds holdline's own configuration looser on exactly three options", () => {
    const project = projectOf(STRICTEST);
    project.write(tsconfigProjects.holdlineOwn.files);
    expect(check(project, recorded("holdlineOwn"))).toStrictEqual({
      code: 1,
      stdout: [
        "✗ looser than the strictest for TypeScript 7.0.2",
        "  tsconfig.json  erasableSyntaxOnly    false  strictest: true",
        "  tsconfig.json  skipLibCheck          true   strictest: false",
        "  tsconfig.json  isolatedDeclarations  false  strictest: true (declarations are emitted)",
        nothingGrownSinceHead(project),
        "",
      ].join("\n"),
      stderr: "",
    });
  });

  // strict: true alone covering its family is the configuration at its strictest, passed above.
  test("names strictNullChecks only, set false beside strict: true", () => {
    const weakened = { ...STRICTEST, strictNullChecks: false };
    const project = projectOf(weakened);
    expect(check(project, resolvedOf(weakened))).toMatchObject({
      code: 1,
      stdout: `✗ looser than the strictest for TypeScript 7.0.2\n  tsconfig.json  strictNullChecks  false  strictest: true\n${nothingGrownSinceHead(project)}\n`,
    });
  });

  test("lists a looser option, a stale entry and an unreasoned one in one answer, as JSON too", () => {
    const options = { ...STRICTEST, skipLibCheck: true, noUnusedLocals: false };
    const project = projectOf(options, {
      baseline: baselineOf(
        ["tsconfig.json"],
        [entry("erasableSyntaxOnly"), entry("skipLibCheck", "  ")],
      ),
    });
    const text = check(project, resolvedOf(options));
    expect(text).toMatchObject({ code: 1, stderr: "" });
    expect(text.stdout).toBe(
      [
        "✗ looser than the strictest for TypeScript 7.0.2",
        "  tsconfig.json  noUnusedLocals      false  strictest: true",
        "✗ no longer needed — run `holdline tsconfig prune`",
        "  tsconfig.json  erasableSyntaxOnly",
        "✗ without a reason",
        "  tsconfig.json  skipLibCheck",
        nothingGrownSinceHead(project),
        "",
      ].join("\n"),
    );
    const json = check(project, resolvedOf(options), ["--json"]);
    expect(json.code).toBe(1);
    expect(keysOf(json.stdout)[0]).toBe("$schema");
    expect(answerOf(json.stdout)).toMatchObject({
      typescript: "7.0.2",
      looser: [{ option: "noUnusedLocals" }],
      stale: [{ option: "erasableSyntaxOnly", reason: "debt" }],
      unreasoned: [{ option: "skipLibCheck" }],
    });
  });

  test("accepts an exception with its reason, counted as 1 exception and 0 debt", () => {
    const options = { ...STRICTEST, skipLibCheck: true };
    const project = projectOf(options, {
      baseline: baselineOf(
        ["tsconfig.json"],
        [entry("skipLibCheck", "A dependency's types fail.")],
      ),
    });
    expect(check(project, resolvedOf(options)).stdout).toBe(
      passedLine(project, "7.0.2", "1 exception, 0 debt"),
    );
  });
});

describe("the running TypeScript", () => {
  test("--typescript 5.7.3 passes without erasableSyntaxOnly, naming 5.7.3", () => {
    const project = projectOf(WITHOUT_ERASABLE);
    const ran = check(project, resolvedOf(WITHOUT_ERASABLE), ["--typescript", "5.7.3"]);
    expect(ran.code).toBe(0);
    expect(ran.stdout).toBe(passedLine(project, "5.7.3", "0 exceptions, 0 debt"));
  });

  test("--typescript 9.0.0 names erasableSyntaxOnly and the newest set", () => {
    const project = projectOf(WITHOUT_ERASABLE);
    expect(check(project, resolvedOf(WITHOUT_ERASABLE), ["--typescript", "9.0.0"])).toMatchObject({
      code: 1,
      stdout: `✗ looser than the strictest for TypeScript 9.0.0 (the set of TypeScript 7.0, the newest holdline ships)\n  tsconfig.json  erasableSyntaxOnly  false  strictest: true\n${nothingGrownSinceHead(project)}\n`,
    });
  });

  test("the installed 7.0.2 is found without the flag", () => {
    const project = projectOf(WITHOUT_ERASABLE);
    expect(check(project, resolvedOf(WITHOUT_ERASABLE)).stdout).toContain("TypeScript 7.0.2");
  });

  test("none installed and no flag exits 2 naming --typescript, on stderr only", () => {
    const project = projectOf(WITHOUT_ERASABLE, { typescript: null });
    const ran = check(project, resolvedOf(WITHOUT_ERASABLE));
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("`--typescript <version>`");
  });

  test("a flag that is not a version is a refused call, 64", () => {
    const project = projectOf(STRICTEST);
    expect(check(project, resolvedOf(STRICTEST), ["--typescript", "latest"]).code).toBe(64);
  });
});

describe("a configuration holdline cannot trust exits 2 and writes nothing", () => {
  const OXLINT_REPORT = JSON.stringify({ diagnostics: [], number_of_files: 1 });
  const TSC_ERROR = "tsconfig.json(1,1): error TS1005: '{' expected.\n";

  test("empty stdin: stdin-empty, the same as JSON", () => {
    const project = projectOf(STRICTEST);
    expect(check(project, "")).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ no configuration on stdin: pipe `tsc --showConfig -p tsconfig.json` into `holdline tsconfig check`\n",
    });
    const json = check(project, "", ["--json"]);
    expect(json.code).toBe(2);
    expect(answerOf(json.stdout).refused).toMatchObject({ reason: "stdin-empty" });
  });

  // Their text is rendered as stdin-empty's is; the answer names the reason.
  test.each([
    { name: "{oops", input: "{oops", reason: "not-json" },
    { name: "an Oxlint report", input: OXLINT_REPORT, reason: "not-resolved-config" },
    { name: "tsc's error text", input: TSC_ERROR, reason: "not-json" },
  ])("$name: $reason", ({ input, reason }) => {
    const ran = check(projectOf(STRICTEST), input, ["--json"]);
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout).refused).toMatchObject({ reason });
  });

  test("a terminal: stdin-terminal", () => {
    const project = projectOf(STRICTEST);
    const before = heldBytes(project);
    const ran = project.checkCommitted([], "", true);
    expect(heldBytes(project)).toStrictEqual(before);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("stdin is a terminal, not a pipe");
  });

  test.each([
    {
      name: "a strict that is a string",
      input: recorded("strictest").replace('"strict": true', '"strict": "yes"'),
      path: "compilerOptions.strict",
    },
    {
      name: "no compilerOptions",
      input: JSON.stringify({ files: ["./src/index.ts"], include: ["src"] }),
      path: "compilerOptions",
    },
  ])("$name names $path and tsc 7.0.2", ({ input, path: at }) => {
    const project = projectOf(STRICTEST);
    const ran = check(project, input);
    expect(ran.code).toBe(2);
    expect(ran.stderr).toContain(`\`${at}\``);
    expect(ran.stderr).toContain("tsc 7.0.2");
  });
});

describe("a pipe of another configuration than --project names exits 2 and writes nothing", () => {
  test("tsconfig.json's pipe named as tsconfig.test.json names noUnusedLocals, both values and the file", () => {
    const project = projectOf(STRICTEST);
    project.write({
      "tsconfig.test.json":
        '{\n  "extends": "./tsconfig.json",\n  // the tests\n  "compilerOptions": { "noUnusedLocals": false, },\n}\n',
    });
    const ran = check(project, resolvedOf(STRICTEST), ["--project", "./tsconfig.test.json"]);
    expect(ran).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ tsconfig.test.json sets noUnusedLocals: false; the piped configuration has noUnusedLocals: true. Pipe `tsc --showConfig -p tsconfig.test.json`.\n",
    });
  });

  test.each([
    { name: "a missing --project", files: {}, says: "missing.json does not exist here" },
    {
      name: "a named file that is not JSON with comments",
      files: { "missing.json": "{ oops" },
      says: "missing.json is not JSON with comments",
    },
  ])("$name names the file", ({ files, says }) => {
    const project = projectOf(STRICTEST);
    project.write(files);
    const ran = check(project, resolvedOf(STRICTEST), ["--project", "missing.json"]);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(says);
  });
});

describe("a configuration the baseline does not list exits 2 naming init", () => {
  test.each([
    { name: "listing only tsconfig.json", baseline: LISTED, config: "tsconfig.build.json" },
    { name: "no baseline", baseline: null, config: "tsconfig.json" },
  ])("$name", ({ baseline, config }) => {
    const project = projectOf(STRICTEST, { baseline });
    project.write({ "tsconfig.build.json": '{ "extends": "./tsconfig.json" }' });
    const ran = check(project, resolvedOf(STRICTEST), ["--project", config]);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(config);
    expect(ran.stderr).toContain("`holdline tsconfig init`");
  });
});

describe("a baseline holdline cannot read exits 2 and writes nothing", () => {
  const LISTED_ENTRY = baselineOf(["tsconfig.json"], [entry("skipLibCheck")]);

  test.each([
    {
      name: "stamped by holdline 0.5.0",
      baseline: LISTED.replace("holdline@0.1.0", "holdline@0.5.0"),
      says: "(newer-release)",
    },
    {
      name: "whose first option is a number",
      baseline: LISTED_ENTRY.replace('"option": "skipLibCheck"', '"option": 7'),
      says: "(invalid at entries[0].option)",
    },
    {
      name: "with a repeated entry",
      baseline: baselineOf(["tsconfig.json"], [entry("skipLibCheck"), entry("skipLibCheck")]),
      says: "more than one entry for tsconfig.json skipLibCheck",
    },
  ])("$name", ({ baseline, says }) => {
    const project = projectOf(STRICTEST, { baseline });
    const ran = check(project, resolvedOf(STRICTEST));
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain(says);
  });
});
