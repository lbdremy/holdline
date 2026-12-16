// `holdline tsconfig split`, end to end in scratch repositories: holdline's own three-configuration
// layout split and then checked against the legacy base, the printed git lines run as printed, the
// removal of a tsconfig-baseline.json that does not list tsconfig.json, the refusals, and `--json`,
// which split does not take. The git lines are only ever run in a scratch repository.
import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { git } from "../adapters/testing/fixtureRepository.js";
import type { Ran } from "./testing/runHoldline.js";
import { based, removedAfterEach, run } from "./testing/tsconfigCalls.js";
import {
  baselineOf,
  changedFiles,
  entry,
  filesOf,
  heldBytes,
  ownBaselineOf,
  splitProject,
  STRICTEST,
} from "./testing/tsconfigProject.js";
import type { Entry, TsconfigProject } from "./testing/tsconfigProject.js";

const kept = removedAfterEach();

const ROOT = "tsconfig.json";
const TEST = "tsconfig.test.json";
const SITE = "tsconfig.site.json";
const ROOT_FILE = "tsconfig-baseline.json";
const TEST_FILE = "tsconfig.test-baseline.json";
const SITE_FILE = "tsconfig.site-baseline.json";
const FILES = [ROOT_FILE, SITE_FILE, TEST_FILE];

/** The options holdline's tsconfig.json and tsconfig.test.json keep looser, each as `debt`. */
const DEBTS = ["erasableSyntaxOnly", "isolatedDeclarations", "skipLibCheck"];

/** Those three options set looser, every other at its strictest. */
const LOOSER: Readonly<Record<string, boolean>> = {
  ...STRICTEST,
  erasableSyntaxOnly: false,
  isolatedDeclarations: false,
  skipLibCheck: true,
};

const debtsOf = (config: string): Entry[] => DEBTS.map((option) => entry(option, "debt", config));

/** holdline's layout: three configurations, tsconfig.json and tsconfig.test.json each with three
 *  debt entries, tsconfig.site.json with none, in one legacy tsconfig-baseline.json committed at
 *  HEAD and as `origin/main`. */
function holdlineLayout(): TsconfigProject {
  const project = kept(
    splitProject({ [ROOT]: { options: LOOSER }, [TEST]: { options: LOOSER }, [SITE]: {} }),
  );
  project.write({
    [ROOT_FILE]: baselineOf([ROOT, SITE, TEST], [...debtsOf(ROOT), ...debtsOf(TEST)]),
  });
  based(project);
  return project;
}

/** `holdline tsconfig split` in `project`, with `args`, nothing on stdin. */
const split = (project: TsconfigProject, args: readonly string[] = []): Ran =>
  project.holdline(["split", ...args], "");

/** The `PATH` this process was given, which finds git and sh: a child prints it. */
const inheritedPath = (): string =>
  spawnSync(process.execPath, ["-p", "process.env.PATH"], { encoding: "utf8" }).stdout.trim();

/** Runs the shell line `line` in `project`'s folder, under a fixed identity, as a person pastes
 *  it; answers its exit status. */
const shellIn = (project: TsconfigProject, line: string): number | null =>
  spawnSync("sh", ["-c", line], {
    cwd: project.dir,
    encoding: "utf8",
    env: {
      PATH: inheritedPath(),
      HOME: project.dir,
      GIT_AUTHOR_NAME: "holdline",
      GIT_AUTHOR_EMAIL: "holdline@example.invalid",
      GIT_COMMITTER_NAME: "holdline",
      GIT_COMMITTER_EMAIL: "holdline@example.invalid",
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "commit.gpgsign",
      GIT_CONFIG_VALUE_0: "false",
    },
  }).status;

/** The lines of `stdout` that start with `prefix`, indented as the split prints them. */
const linesStarting = (stdout: string, prefix: string): readonly string[] =>
  stdout.split("\n").filter((line) => line.startsWith(`  ${prefix}`));

const SPLIT_LINES = [
  "✓ split tsconfig-baseline.json (0.1.0) into 3 files, every entry and reason kept",
  "  tsconfig.json       tsconfig-baseline.json       3 entries",
  "  tsconfig.site.json  tsconfig.site-baseline.json  0 entries",
  "  tsconfig.test.json  tsconfig.test-baseline.json  3 entries",
  "→ check and prune each configuration as before:",
  "  tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main",
  "  tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD",
  "  tsc --showConfig -p tsconfig.site.json | holdline tsconfig check --project tsconfig.site.json --base origin/main",
  "  tsc --showConfig -p tsconfig.site.json | holdline tsconfig prune --project tsconfig.site.json --base HEAD",
  "  tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json --base origin/main",
  "  tsc --showConfig -p tsconfig.test.json | holdline tsconfig prune --project tsconfig.test.json --base HEAD",
  "→ wherever your wiring names tsconfig-baseline.json (to protect, format or add), name:",
  "  tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json",
  "→ format them as the project does, then commit the split alone:",
  "  git add -- tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json",
  "  git commit -m 'chore(tsconfig): split tsconfig-baseline.json into 3 files' -- tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json",
];

describe("ac-split: holdline's three-configuration layout", () => {
  test("is split into three 0.3.0 files, each check against the legacy base passing", () => {
    const project = holdlineLayout();
    const before = filesOf(project);
    expect(split(project)).toStrictEqual({
      code: 0,
      stdout: `${SPLIT_LINES.join("\n")}\n`,
      stderr: "",
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual(FILES);
    expect(heldBytes(project, FILES)).toStrictEqual([
      ownBaselineOf(ROOT, debtsOf(ROOT)),
      ownBaselineOf(SITE),
      ownBaselineOf(TEST, debtsOf(TEST)),
    ]);
    for (const [config, options] of [
      [ROOT, LOOSER],
      [SITE, STRICTEST],
      [TEST, LOOSER],
    ] as const) {
      const checked = run(project, "check", { config, options, args: ["--base", "origin/main"] });
      expect(checked.code).toBe(0);
      expect(checked.stdout).toContain(`✓ ${config}: at the strictest`);
      expect(checked.stdout).toContain(", nothing grown since origin/main (");
    }
  });
});

describe("ac-split-wiring: the printed git lines", () => {
  test("run as printed, make a commit of exactly the three files", () => {
    const project = holdlineLayout();
    const { stdout } = split(project);
    const lines = [...linesStarting(stdout, "git add "), ...linesStarting(stdout, "git commit ")];
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(shellIn(project, line)).toBe(0);
    }
    expect(git(project.dir, ["show", "--name-only", "--format=", "HEAD"])).toBe(
      `${FILES.join("\n")}\n`,
    );
    expect(git(project.dir, ["log", "-1", "--format=%s"])).toBe(
      "chore(tsconfig): split tsconfig-baseline.json into 3 files\n",
    );
    expect(git(project.dir, ["status", "--porcelain"])).toBe("");
  });
});

describe("ac-split-no-json: split takes no --json", () => {
  test.each(["--json", "--json-schema"])("%s exits 64, changing no file", (option) => {
    const project = holdlineLayout();
    const before = filesOf(project);
    expect(split(project, [option])).toStrictEqual({
      code: 64,
      stdout: "",
      stderr: `error: unknown option '${option}'\nRun \`holdline --help\` for usage.\n`,
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});

describe("ac-split-removes: a legacy file that does not list tsconfig.json", () => {
  test("is removed, and named first in the git lines, which commit the removal", () => {
    const project = kept(splitProject({ [TEST]: { options: LOOSER }, [SITE]: {} }));
    project.write({ [ROOT_FILE]: baselineOf([TEST, SITE], debtsOf(TEST)) });
    project.commit();
    const before = filesOf(project);
    const ran = split(project);
    expect(ran.code).toBe(0);
    expect(changedFiles(before, filesOf(project))).toStrictEqual(FILES);
    expect(heldBytes(project, FILES)).toStrictEqual([
      "(none)",
      ownBaselineOf(SITE),
      ownBaselineOf(TEST, debtsOf(TEST)),
    ]);
    const commit = linesStarting(ran.stdout, "git commit ");
    expect(commit).toStrictEqual([
      "  git commit -m 'chore(tsconfig): split tsconfig-baseline.json into 2 files' -- tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json",
    ]);
    for (const line of [...linesStarting(ran.stdout, "git add "), ...commit]) {
      expect(shellIn(project, line)).toBe(0);
    }
    expect(git(project.dir, ["show", "--name-status", "--format=", "HEAD"])).toBe(
      `D\t${ROOT_FILE}\nA\t${SITE_FILE}\nA\t${TEST_FILE}\n`,
    );
  });
});

describe("ac-split-refuses: split writes and removes nothing", () => {
  test("beside a file it would write, naming it", () => {
    const project = holdlineLayout();
    project.write({ [TEST_FILE]: ownBaselineOf(TEST) });
    const before = filesOf(project);
    expect(split(project)).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ tsconfig.test-baseline.json already exists: split writes it from tsconfig-baseline.json; remove it, then split\n",
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });

  test.each([
    { held: "no web folder", files: {} },
    { held: "a file named web", files: { web: "not a folder\n" } },
  ])("beside a listed configuration whose folder does not exist: $held", ({ files }) => {
    const project = kept(splitProject({ [ROOT]: { options: LOOSER } }));
    project.write({
      ...files,
      [ROOT_FILE]: baselineOf(
        [ROOT, "web/tsconfig.json"],
        [...debtsOf(ROOT), entry("skipLibCheck", "debt", "web/tsconfig.json")],
      ),
    });
    project.commit();
    const before = filesOf(project);
    expect(split(project)).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ tsconfig-baseline.json lists web/tsconfig.json, whose folder web does not exist: restore the folder, or remove web/tsconfig.json and its entries from tsconfig-baseline.json, then split\n",
    });
    expect(filesOf(project)).toStrictEqual(before);
  });

  test("in a split project, saying there is nothing to split", () => {
    const project = holdlineLayout();
    expect(split(project).code).toBe(0);
    const before = filesOf(project);
    expect(split(project)).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: "✗ tsconfig-baseline.json holds only tsconfig.json: there is nothing to split\n",
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });

  test("with no tsconfig-baseline.json, saying there is nothing to split", () => {
    const project = kept(splitProject({ [TEST]: {} }));
    const before = filesOf(project);
    expect(split(project)).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: "✗ no tsconfig-baseline.json to split: there is nothing to split\n",
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});
