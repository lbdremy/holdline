// `holdline tsconfig check --base` on a baseline file that grew since the base, run as a project runs
// it: in a fixture repository whose `origin/main` is a commit the tests make. A base listing several
// configurations is a legacy file, read as the piped configuration's slice, and the working copy
// holds each configuration's own file: only the piped configuration's growth is judged.
import { afterEach, describe, expect, test } from "vitest";
import { hashOf, pointOriginMainAt } from "../adapters/testing/fixtureRepository.js";
import {
  answerOf,
  baselineOf,
  entry,
  ownBaselineOf,
  projectWith,
  resolvedOf,
  STRICTEST,
} from "./testing/tsconfigProject.js";
import type { Entry, TsconfigProject } from "./testing/tsconfigProject.js";
import type { Ran } from "./testing/runHoldline.js";

const BASELINE = "tsconfig-baseline.json";
const TEST_BASELINE = "tsconfig.test-baseline.json";
const ORIGIN = ["--base", "origin/main"];
const LOOSE = { ...STRICTEST, skipLibCheck: true };
const ROOT = "tsconfig.json";
const TEST = "tsconfig.test.json";
const HEADING = "— only the maintainer raises the baseline";

/** A baseline: the configurations it lists and its entries. */
interface Held {
  readonly configs: readonly string[];
  readonly entries: readonly Entry[];
}

const projects: TsconfigProject[] = [];

afterEach(() => {
  for (const project of projects.splice(0)) {
    project.remove();
  }
});

/** `config`'s own file, its path and its text, holding its entries of `held`. */
const ownFile = (config: string, held: Held): readonly [string, string] => [
  config === ROOT ? BASELINE : TEST_BASELINE,
  ownBaselineOf(
    config,
    held.entries.filter((found) => found.config === config),
  ),
];

/** A project committed with the `base` baseline (none when `null`), `origin/main` pointing there,
 *  and each configuration of `working` written over it, in its own file. */
function setup(base: Held | null, working: Held): TsconfigProject {
  const project = projectWith(LOOSE, { baseline: null });
  projects.push(project);
  project.write({
    [TEST]: `${JSON.stringify({ compilerOptions: LOOSE }, null, 2)}\n`,
    ...(base === null ? {} : { [BASELINE]: baselineOf(base.configs, base.entries) }),
  });
  project.commit();
  pointOriginMainAt(project.dir);
  project.write(Object.fromEntries(working.configs.map((config) => ownFile(config, working))));
  return project;
}

/** `check` piping `config`, with `args` beside `--project` when it is not the root one. */
const check = (project: TsconfigProject, config: string, args: readonly string[] = ORIGIN): Ran =>
  project.holdline(
    ["check", ...(config === ROOT ? [] : ["--project", config]), ...args],
    resolvedOf(LOOSE),
  );

const BASE_HELD: Held = { configs: [ROOT], entries: [entry("skipLibCheck")] };
const GROWN: Held = {
  configs: [ROOT, TEST],
  entries: [entry("skipLibCheck", "kept on purpose"), entry("skipLibCheck", "kept", TEST)],
};

/** The first 7 characters of the commit `origin/main` names. */
const shortOf = (project: TsconfigProject): string =>
  hashOf(project.dir, "origin/main").slice(0, 7);

describe("holdline tsconfig check fails on growth of the piped configuration alone", () => {
  test.each([
    { config: ROOT, rows: ["  tsconfig.json  skipLibCheck  debt → exception"] },
    {
      config: TEST,
      rows: [
        "  tsconfig.test.json                new configuration",
        "  tsconfig.test.json  skipLibCheck  new",
      ],
    },
  ])("lists only $config's growth when it is piped", ({ config, rows }) => {
    const project = setup(BASE_HELD, GROWN);
    expect(check(project, config)).toStrictEqual({
      code: 1,
      stdout: [`✗ grown since origin/main (${shortOf(project)}) ${HEADING}`, ...rows, ""].join(
        "\n",
      ),
      stderr: "",
    });
  });

  test("passes when the working copy removes a configuration with its entries", () => {
    const project = setup(GROWN, BASE_HELD);
    const ran = check(project, ROOT);
    expect(ran.code).toBe(0);
    expect(ran.stdout).toBe(
      `✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (${shortOf(project)})\n`,
    );
  });

  test("makes the configuration and its entry new when the base holds no baseline", () => {
    const project = setup(null, BASE_HELD);
    expect(check(project, ROOT)).toStrictEqual({
      code: 1,
      stdout: [
        `✗ grown since origin/main (${shortOf(project)}) ${HEADING}`,
        "  tsconfig.json                new configuration",
        "  tsconfig.json  skipLibCheck  new",
        "",
      ].join("\n"),
      stderr: "",
    });
  });
});

describe("holdline tsconfig check --json", () => {
  test.each([
    {
      outcome: "growth",
      working: GROWN,
      code: 1,
      grownConfigs: [],
      grown: [{ config: ROOT, option: "skipLibCheck", growth: "debt-relabelled" }],
    },
    { outcome: "a pass", working: BASE_HELD, code: 0, grownConfigs: [], grown: [] },
  ])("answers $outcome with the base, grownConfigs, grown and the same exit", (held) => {
    const project = setup(BASE_HELD, held.working);
    const json = check(project, ROOT, [...ORIGIN, "--json"]);
    expect(json.code).toBe(held.code);
    expect(check(project, ROOT).code).toBe(held.code);
    const answer = answerOf(json.stdout);
    expect(answer.ok).toBe(held.code === 0);
    expect(answer.base).toStrictEqual({
      ref: "origin/main",
      commit: hashOf(project.dir, "origin/main"),
    });
    expect(answer.grownConfigs).toStrictEqual(held.grownConfigs);
    expect(answer.grown).toStrictEqual(held.grown);
  });
});
