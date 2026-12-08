// `holdline tsconfig prune` refusing, run as a project runs it: in a fixture repository with
// committed baselines, an empty or broken stdin, a terminal, a configuration that is not the one
// piped or not listed, a base that names no commit and a baseline that cannot be read; each exits
// 2 and leaves every byte of the configuration and the baseline.
import { afterEach, describe, expect, test } from "vitest";
import { answerOf, baselineOf, entry, heldBytes, resolvedOf } from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";
import { committedProject, HEAD, OPTIONS } from "./testing/tsconfigPruneProject.js";
import type { Ran } from "./testing/runHoldline.js";

const projects: TsconfigProject[] = [];

afterEach(() => {
  for (const project of projects.splice(0)) {
    project.remove();
  }
});

/** `committedProject`'s project, removed after the test. */
function committed(
  options: Readonly<Record<string, boolean>>,
  baseline?: string | null,
): TsconfigProject {
  const project = committedProject(options, baseline);
  projects.push(project);
  return project;
}

/** Runs `prune` with `args`, and asserts it exits 2 and leaves every byte of both files. */
function refusedKeeping(project: TsconfigProject, input: string, args: readonly string[]): Ran {
  const before = heldBytes(project);
  const ran = project.holdline(["prune", ...args], input);
  expect(ran.code).toBe(2);
  expect(heldBytes(project)).toStrictEqual(before);
  return ran;
}

/** A refused `prune` as a person sees it: nothing on stdout, the sentence on stderr. */
function refusedPrune(
  project: TsconfigProject,
  input: string,
  args: readonly string[] = HEAD,
): Ran {
  const ran = refusedKeeping(project, input, args);
  expect(ran.stdout).toBe("");
  return ran;
}

/** A refused `prune --json`, its answer on stdout. */
const refusedJson = (
  project: TsconfigProject,
  input: string,
  args: readonly string[] = HEAD,
): Ran => refusedKeeping(project, input, [...args, "--json"]);

describe("holdline tsconfig prune refuses with 2, leaving every file's bytes", () => {
  const OXLINT_REPORT = '{ "diagnostics": [], "number_of_files": 1 }';
  const TSC_ERROR = "error TS5057: Cannot find a tsconfig.json file at the specified directory.";

  test("an empty stdin, naming what to pipe", () => {
    const project = committed(OPTIONS);
    const ran = refusedPrune(project, "");
    expect(ran.stderr).toBe(
      "✗ no configuration on stdin: pipe `tsc --showConfig -p tsconfig.json` into `holdline tsconfig prune`\n",
    );
  });

  test.each([
    { name: "{oops", input: "{oops", reason: "not-json" },
    { name: "an Oxlint report", input: OXLINT_REPORT, reason: "not-resolved-config" },
    { name: "tsc's error text", input: TSC_ERROR, reason: "not-json" },
  ])("$name: $reason", ({ input, reason }) => {
    const project = committed(OPTIONS);
    const ran = refusedJson(project, input);
    expect(answerOf(ran.stdout).refused).toMatchObject({ reason });
  });

  test("a terminal: stdin-terminal", () => {
    const project = committed(OPTIONS);
    const before = heldBytes(project);
    const ran = project.holdline(["prune", ...HEAD], "", true);
    expect(heldBytes(project)).toStrictEqual(before);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("stdin is a terminal, not a pipe");
  });

  test("tsconfig.json's pipe named as tsconfig.test.json names noUnusedLocals and both values", () => {
    const project = committed(OPTIONS);
    project.write({ "tsconfig.test.json": '{ "compilerOptions": { "noUnusedLocals": false } }\n' });
    const ran = refusedPrune(project, resolvedOf(OPTIONS), [
      "--project",
      "tsconfig.test.json",
      ...HEAD,
    ]);
    expect(ran.stderr).toBe(
      "✗ tsconfig.test.json sets noUnusedLocals: false; the piped configuration has noUnusedLocals: true. Pipe `tsc --showConfig -p tsconfig.test.json`.\n",
    );
  });

  test.each([
    { name: "a missing --project", files: {}, says: "missing.json does not exist here" },
    {
      name: "a named file that is not JSON with comments",
      files: { "missing.json": "{ oops" },
      says: "missing.json is not JSON with comments",
    },
  ])("$name names the file", ({ files, says }) => {
    const project = committed(OPTIONS);
    project.write(files);
    const ran = refusedPrune(project, resolvedOf(OPTIONS), ["--project", "missing.json", ...HEAD]);
    expect(ran.stderr).toContain(says);
  });

  test("a configuration the committed baseline does not list names it and init", () => {
    const project = committed(OPTIONS, baselineOf(["tsconfig.json"]));
    project.write({ "tsconfig.build.json": '{ "extends": "./tsconfig.json" }\n' });
    const ran = refusedPrune(project, resolvedOf(OPTIONS), [
      "--project",
      "tsconfig.build.json",
      ...HEAD,
    ]);
    expect(ran.stderr).toContain("tsconfig.build.json");
    expect(ran.stderr).toContain("`holdline tsconfig init`");
  });

  test("a base that names no commit, and a repository without a baseline", () => {
    const project = committed(OPTIONS);
    const unresolved = refusedJson(project, resolvedOf(OPTIONS), ["--base", "nowhere"]);
    expect(answerOf(unresolved.stdout).refused).toMatchObject({ reason: "base-unresolved" });
    const bare = committed(OPTIONS, null);
    const missing = refusedPrune(bare, resolvedOf(OPTIONS));
    expect(missing.stderr).toContain("`holdline tsconfig init`");
  });

  const LISTED_ENTRY = baselineOf(["tsconfig.json"], [entry("skipLibCheck")]);

  test.each([
    {
      name: "stamped by holdline 0.5.0",
      baseline: baselineOf(["tsconfig.json"]).replace("holdline@0.1.0", "holdline@0.5.0"),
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
  ])("a committed baseline $name", ({ baseline, says }) => {
    const project = committed(OPTIONS, baseline);
    const ran = refusedPrune(project, resolvedOf(OPTIONS));
    expect(ran.stderr).toContain("tsconfig-baseline.json at `HEAD`");
    expect(ran.stderr).toContain(says);
  });
});
