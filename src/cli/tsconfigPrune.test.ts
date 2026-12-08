// `holdline tsconfig prune` run as a project runs it: in a fixture repository with committed
// baselines, a resolved configuration on stdin, its exit code, stdout, stderr and the baseline's
// bytes the real ones. The tsc outputs piped are written by hand here, as tsc 7.0.2 prints them;
// tsconfigRealTsc.test.ts pipes the real one.
import { afterEach, describe, expect, test } from "vitest";
import { git } from "../adapters/testing/fixtureRepository.js";
import { holdline } from "../contracts/holdline.js";
import {
  answerOf,
  baselineOf,
  entry,
  heldBytes,
  nothingGrownSinceHead,
  projectWith,
  resolvedOf,
  STRICTEST,
} from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "tsconfig-baseline.json";

const projects: TsconfigProject[] = [];

afterEach(() => {
  for (const project of projects.splice(0)) {
    project.remove();
  }
});

/** The spec's project: both configurations listed, `skipLibCheck` and `isolatedDeclarations`
 *  accepted for tsconfig.json, `skipLibCheck` for tsconfig.test.json. The options are at their
 *  strictest but `erasableSyntaxOnly` and `isolatedDeclarations`. */
const OPTIONS = { ...STRICTEST, erasableSyntaxOnly: false, isolatedDeclarations: false };
const TWO = baselineOf(
  ["tsconfig.json", "tsconfig.test.json"],
  [
    entry("skipLibCheck", "A dependency's types fail."),
    entry("isolatedDeclarations", "Declarations are inferred."),
    entry("skipLibCheck", "The tests import untyped code.", "tsconfig.test.json"),
  ],
);

/** A committed project for `options`, with the baseline `baseline` committed, removed after the
 *  test. */
function committed(
  options: Readonly<Record<string, boolean>>,
  baseline: string | null = TWO,
): TsconfigProject {
  const project = projectWith(options, { baseline });
  projects.push(project);
  project.write({ "tsconfig.test.json": '{ "extends": "./tsconfig.json" }\n' });
  project.commit();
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
function refusedPrune(project: TsconfigProject, input: string, args: readonly string[] = []): Ran {
  const ran = refusedKeeping(project, input, args);
  expect(ran.stdout).toBe("");
  return ran;
}

/** A refused `prune --json`, its answer on stdout. */
const refusedJson = (project: TsconfigProject, input: string, args: readonly string[] = []): Ran =>
  refusedKeeping(project, input, [...args, "--json"]);

/** The entries of the baseline `project` holds now, as `[config, option, reason]`. */
function entriesOf(project: TsconfigProject): readonly (readonly string[])[] {
  const read = holdline.parse["tsconfig-baseline"](project.read(BASELINE));
  if (!read.ok) {
    throw new Error("the baseline cannot be read");
  }
  return read.value.entries.map(({ config, option, reason }) => [config, option, reason]);
}

describe("holdline tsconfig prune on the spec's two configurations", () => {
  test("drops skipLibCheck of tsconfig.json, keeps the others with their reasons, then check names erasableSyntaxOnly only", () => {
    const project = committed(OPTIONS);
    expect(project.holdline(["prune"], resolvedOf(OPTIONS))).toStrictEqual({
      code: 0,
      stdout: [
        "✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped",
        "  tsconfig.json  skipLibCheck",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(entriesOf(project)).toStrictEqual([
      ["tsconfig.json", "isolatedDeclarations", "Declarations are inferred."],
      ["tsconfig.test.json", "skipLibCheck", "The tests import untyped code."],
    ]);
    expect(holdline.parse["tsconfig-baseline"](project.read(BASELINE))).toMatchObject({
      ok: true,
      value: { configs: ["tsconfig.json", "tsconfig.test.json"] },
    });
    expect(project.holdline(["check"], resolvedOf(OPTIONS))).toStrictEqual({
      code: 1,
      stdout: `✗ looser than the strictest for TypeScript 7.0.2\n  tsconfig.json  erasableSyntaxOnly  false  strictest: true\n${nothingGrownSinceHead(project)}\n`,
      stderr: "",
    });
  });

  test("writes the configurations ordered when the committed baseline lists them out of order", () => {
    const unordered = baselineOf(
      ["tsconfig.test.json", "tsconfig.json"],
      [entry("skipLibCheck", "A dependency's types fail.")],
    );
    const project = committed(OPTIONS, unordered);
    expect(project.holdline(["prune"], resolvedOf(OPTIONS))).toMatchObject({ code: 0, stderr: "" });
    expect(holdline.parse["tsconfig-baseline"](project.read(BASELINE))).toMatchObject({
      ok: true,
      value: { configs: ["tsconfig.json", "tsconfig.test.json"], entries: [] },
    });
  });

  test("answers --json with what it dropped, as a tsconfig-answer", () => {
    const project = committed(OPTIONS);
    const ran = project.holdline(["prune", "--json"], resolvedOf(OPTIONS));
    expect(ran).toMatchObject({ code: 0, stderr: "" });
    expect(answerOf(ran.stdout)).toMatchObject({
      tool: "tsconfig",
      command: "prune",
      ok: true,
      config: "tsconfig.json",
      baseline: { entries: 2, debt: 0 },
      pruned: {
        base: "HEAD",
        dropped: [{ option: "skipLibCheck", reason: "A dependency's types fail." }],
      },
    });
  });

  test("drops nothing, and still exits 0, when every entry is needed", () => {
    const project = committed({ ...OPTIONS, skipLibCheck: true });
    const before = entriesOf(project);
    const ran = project.holdline(["prune"], resolvedOf({ ...OPTIONS, skipLibCheck: true }));
    expect(ran).toMatchObject({
      code: 0,
      stdout: "✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 0 dropped\n",
    });
    // The file is written ordered by configuration then option; the entries are the same.
    const flat = (rows: readonly (readonly string[])[]): ReadonlySet<string> =>
      new Set(rows.map((row) => row.join(" | ")));
    expect(flat(entriesOf(project))).toStrictEqual(flat(before));
  });
});

describe("holdline tsconfig prune reads the committed baselines, never the working copy", () => {
  const ACCEPTED = { ...STRICTEST, noUnusedLocals: false, noUnusedParameters: false };
  const LOOSE = { ...ACCEPTED, allowUnusedLabels: true };

  test("erases an entry added by hand and never committed", () => {
    const project = committed(
      ACCEPTED,
      baselineOf(["tsconfig.json"], [entry("noUnusedLocals", "Locals.")]),
    );
    project.write({
      [BASELINE]: baselineOf(
        ["tsconfig.json"],
        [entry("noUnusedLocals", "Locals."), entry("noUnusedParameters", "Added by hand.")],
      ),
    });
    expect(project.holdline(["prune"], resolvedOf(ACCEPTED)).code).toBe(0);
    expect(entriesOf(project)).toStrictEqual([["tsconfig.json", "noUnusedLocals", "Locals."]]);
  });

  test("--base main writes HEAD's entries without the one main lacks and none HEAD lacks", () => {
    const project = committed(
      LOOSE,
      baselineOf(
        ["tsconfig.json"],
        [entry("allowUnusedLabels", "Only main."), entry("noUnusedLocals", "main reason")],
      ),
    );
    git(project.dir, ["checkout", "--quiet", "-b", "work"]);
    project.write({
      [BASELINE]: baselineOf(
        ["tsconfig.json"],
        [entry("noUnusedLocals", "head reason"), entry("noUnusedParameters", "Only HEAD.")],
      ),
    });
    project.commit("work");
    const ran = project.holdline(["prune", "--base", "main"], resolvedOf(LOOSE));
    expect(ran).toMatchObject({
      code: 0,
      stdout:
        "✓ pruned tsconfig-baseline.json from main: tsconfig.json, 1 dropped\n  tsconfig.json  allowUnusedLabels\n",
    });
    expect(entriesOf(project)).toStrictEqual([["tsconfig.json", "noUnusedLocals", "main reason"]]);
  });
});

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
    const ran = project.holdline(["prune"], "", true);
    expect(heldBytes(project)).toStrictEqual(before);
    expect(ran).toMatchObject({ code: 2, stdout: "" });
    expect(ran.stderr).toContain("stdin is a terminal, not a pipe");
  });

  test("tsconfig.json's pipe named as tsconfig.test.json names noUnusedLocals and both values", () => {
    const project = committed(OPTIONS);
    project.write({ "tsconfig.test.json": '{ "compilerOptions": { "noUnusedLocals": false } }\n' });
    const ran = refusedPrune(project, resolvedOf(OPTIONS), ["--project", "tsconfig.test.json"]);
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
    const ran = refusedPrune(project, resolvedOf(OPTIONS), ["--project", "missing.json"]);
    expect(ran.stderr).toContain(says);
  });

  test("a configuration the committed baseline does not list names it and init", () => {
    const project = committed(OPTIONS, baselineOf(["tsconfig.json"]));
    project.write({ "tsconfig.build.json": '{ "extends": "./tsconfig.json" }\n' });
    const ran = refusedPrune(project, resolvedOf(OPTIONS), ["--project", "tsconfig.build.json"]);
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
