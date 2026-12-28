// `holdline tsconfig init` and `check` on each configuration's own baseline file, run as a project
// runs them: in scratch git repositories whose `origin/main` is a commit the tests make, a
// configuration in a subfolder included. init writes only the named configuration's file, every
// other file of the project left byte for byte, and refuses one already held (naming its prune
// pipe), a legacy tsconfig-baseline.json and a file naming another configuration; check judges the
// configuration on its own file alone, a configuration the base does not hold being new, a legacy
// base read as the configuration's slice, and a base whose tsconfig-baseline.json cannot be read
// refused.
import { describe, expect, test } from "vitest";
import { holdline } from "../contracts/holdline.js";
import { based, LOOSE, removedAfterEach, run } from "./testing/tsconfigCalls.js";
import {
  answerOf,
  baselineOf,
  changedFiles,
  entry,
  filesOf,
  heldBytes,
  nothingGrownSinceHead,
  ownBaselineOf,
  projectWith,
  resolvedOf,
  splitProject,
  STRICTEST,
  tsconfigProject,
} from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";

const ROOT = "tsconfig.json";
const TEST = "tsconfig.test.json";
const NESTED = "packages/a/tsconfig.json";
const LEGACY = "tsconfig-baseline.json";
const HEADING = "— only the maintainer raises the baseline";

const kept = removedAfterEach();

/** A split project of `configs`, each set `LOOSE` unless it says otherwise. */
const split = (configs: Parameters<typeof splitProject>[0]): TsconfigProject =>
  kept(splitProject(configs, LOOSE));

const ORIGIN = ["--base", "origin/main"];

describe("holdline tsconfig init writes the named configuration's own file", () => {
  test.each([
    ["./tsconfig.test.json", "tsconfig.test-baseline.json", TEST],
    [NESTED, "packages/a/tsconfig-baseline.json", NESTED],
  ])("init of %s writes %s at 0.3.0 and nothing else", (named, file, config) => {
    const project = split({
      [ROOT]: { entries: [entry("skipLibCheck")] },
      [TEST]: {},
      [NESTED]: {},
    });
    const before = filesOf(project);
    const ran = run(project, "init", { config: named });
    expect(ran).toStrictEqual({
      code: 0,
      stdout: [
        `✓ ${config}: nothing to add (TypeScript 7.0.2)`,
        `✓ wrote ${file}: ${config} with 1 exception, each with the reason \`debt\``,
        "  skipLibCheck",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(holdline.parseDocument(project.read(file))).toStrictEqual({
      ok: true,
      format: "tsconfig-baseline",
      stamp: "0.3.0",
      upgradedFrom: null,
      value: { config, entries: [{ option: "skipLibCheck", reason: "debt" }] },
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([file]);
  });

  test("refuses a configuration already held, naming its prune pipe, changing no file", () => {
    const project = split({ [ROOT]: { entries: [] }, [TEST]: { entries: [] } });
    const before = filesOf(project);
    expect(run(project, "init", { config: TEST })).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ tsconfig.test-baseline.json already holds tsconfig.test.json; `init` runs once per configuration. Run `holdline tsconfig prune` to lower it (pipe `tsc --showConfig -p tsconfig.test.json` into `holdline tsconfig prune --project tsconfig.test.json`).\n",
    });
    const json = run(project, "init", { config: TEST, args: ["--json"] });
    expect([json.code, answerOf(json.stdout).refused?.reason]).toStrictEqual([2, "already-listed"]);
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});

describe("holdline tsconfig init over a legacy tsconfig-baseline.json", () => {
  const MESSAGE =
    "tsconfig-baseline.json holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split`, then commit the split.";

  test.each([ROOT, TEST])("refuses %s, with and without --json, creating no file", (config) => {
    const project = kept(
      tsconfigProject({
        files: { [ROOT]: "{}\n", [TEST]: "{}\n" },
        typescript: "7.0.2",
        baseline: baselineOf([ROOT, TEST], [entry("skipLibCheck")]),
      }),
    );
    const files = [ROOT, TEST, LEGACY, "tsconfig.test-baseline.json"];
    const before = heldBytes(project, files);
    expect(run(project, "init", { config, options: {} })).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: `✗ ${MESSAGE}\n`,
    });
    const json = run(project, "init", { config, options: {}, args: ["--json"] });
    expect(json.code).toBe(2);
    expect(answerOf(json.stdout).refused).toStrictEqual({
      reason: "legacy-baseline",
      message: MESSAGE,
    });
    expect(heldBytes(project, files)).toStrictEqual(before);
  });
});

describe("a baseline file naming another configuration", () => {
  test("tsconfig.test-baseline.json copied from tsconfig-baseline.json is refused for tsconfig.test.json", () => {
    const project = split({ [ROOT]: { entries: [entry("skipLibCheck")] }, [TEST]: {} });
    project.write({ "tsconfig.test-baseline.json": project.read(LEGACY) });
    const files = [ROOT, TEST, LEGACY, "tsconfig.test-baseline.json"];
    const before = heldBytes(project, files);
    const stderr =
      "✗ tsconfig.test-baseline.json names tsconfig.json, not tsconfig.test.json: each configuration's baseline file names its own configuration.\n";
    expect(run(project, "init", { config: TEST })).toStrictEqual({ code: 2, stdout: "", stderr });
    expect(run(project, "check", { config: TEST, args: ORIGIN })).toStrictEqual({
      code: 2,
      stdout: "",
      stderr,
    });
    expect(heldBytes(project, files)).toStrictEqual(before);
  });
});

describe("holdline tsconfig check on each configuration's own file", () => {
  test("refuses a configuration no file holds, naming its file and init", () => {
    const project = split({
      [ROOT]: { entries: [] },
      [TEST]: { entries: [] },
      "tsconfig.e2e.json": {},
    });
    based(project);
    expect(run(project, "check", { config: "tsconfig.e2e.json", args: ORIGIN })).toStrictEqual({
      code: 2,
      stdout: "",
      stderr:
        "✗ no tsconfig.e2e-baseline.json to compare tsconfig.e2e.json with: list it once with `holdline tsconfig init` (pipe `tsc --showConfig -p tsconfig.e2e.json` into `holdline tsconfig init --project tsconfig.e2e.json`).\n",
    });
  });

  test("refuses a base whose tsconfig-baseline.json cannot be read, naming it at the base", () => {
    const project = split({ [ROOT]: {}, [TEST]: {} });
    project.write({ [LEGACY]: "{\n" });
    based(project);
    project.write({
      [LEGACY]: ownBaselineOf(ROOT),
      "tsconfig.test-baseline.json": ownBaselineOf(TEST, [entry("skipLibCheck")]),
    });
    const before = filesOf(project);
    const ran = run(project, "check", { config: TEST, args: ORIGIN });
    expect([ran.code, ran.stdout]).toStrictEqual([2, ""]);
    expect(ran.stderr).toMatch(/^✗ tsconfig-baseline\.json at `origin\/main` cannot be read \(/u);
    const json = run(project, "check", { config: TEST, args: [...ORIGIN, "--json"] });
    const { refused } = answerOf(json.stdout);
    expect([json.code, refused?.reason]).toStrictEqual([2, "baseline-unreadable"]);
    expect(`✗ ${refused?.message}\n`).toBe(ran.stderr);
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });

  test.each([TEST, NESTED])(
    "reports %s, whose file origin/main lacks, as a new configuration",
    (config) => {
      const project = split({ [ROOT]: { entries: [] }, [config]: {} });
      const short = based(project);
      project.write({
        [config.replace(/\.json$/u, "-baseline.json")]: ownBaselineOf(config, [
          entry("skipLibCheck"),
        ]),
      });
      expect(run(project, "check", { config, args: ORIGIN })).toStrictEqual({
        code: 1,
        stdout: [
          `✗ grown since origin/main (${short}) ${HEADING}`,
          `  ${config}  ${" ".repeat("skipLibCheck".length)}  new configuration`,
          `  ${config}  skipLibCheck  new`,
          "",
        ].join("\n"),
        stderr: "",
      });
      const json = run(project, "check", { config, args: [...ORIGIN, "--json"] });
      const answer = answerOf(json.stdout);
      expect([json.code, answer.grownConfigs, answer.grown]).toStrictEqual([
        1,
        [config],
        [{ config, option: "skipLibCheck", growth: "new-entry" }],
      ]);
    },
  );

  test("growth in tsconfig.test-baseline.json fails only tsconfig.test.json's check", () => {
    const held = [entry("skipLibCheck")];
    const project = split({ [ROOT]: { entries: held }, [TEST]: { entries: held } });
    const short = based(project);
    project.write({
      "tsconfig.test-baseline.json": ownBaselineOf(TEST, [
        entry("skipLibCheck", "kept on purpose"),
      ]),
    });
    expect(run(project, "check", { config: TEST, args: ORIGIN })).toStrictEqual({
      code: 1,
      stdout: `✗ grown since origin/main (${short}) ${HEADING}\n  tsconfig.test.json  skipLibCheck  debt → exception\n`,
      stderr: "",
    });
    expect(run(project, "check", { args: ORIGIN })).toStrictEqual({
      code: 0,
      stdout: `✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (${short})\n`,
      stderr: "",
    });
  });

  test("reads a 0.1.0 file listing only tsconfig.json as its own, reporting its stale entry", () => {
    const project = kept(
      projectWith(STRICTEST, { baseline: baselineOf([ROOT], [entry("skipLibCheck")]) }),
    );
    expect(project.checkCommitted([], resolvedOf(STRICTEST))).toStrictEqual({
      code: 1,
      stdout: `✗ no longer needed — run \`holdline tsconfig prune\`\n  tsconfig.json  skipLibCheck\n${nothingGrownSinceHead(project)}\n`,
      stderr: "",
    });
    const answer = answerOf(
      project.holdline(["check", "--json", "--base", "HEAD"], resolvedOf(STRICTEST)).stdout,
    );
    expect([answer.refused, answer.stale]).toStrictEqual([
      undefined,
      [{ option: "skipLibCheck", reason: "debt" }],
    ]);
  });
});

describe("holdline tsconfig check of a split project against a legacy origin/main", () => {
  const TEST_LOOSE = { ...LOOSE, noUnusedLocals: false };

  /** A project whose origin/main holds the legacy file, with the split written over it. */
  function splitSinceLegacy(): { readonly project: TsconfigProject; readonly short: string } {
    const project = split({ [ROOT]: {}, [TEST]: { options: TEST_LOOSE } });
    project.write({
      [LEGACY]: baselineOf(
        [ROOT, TEST],
        [entry("skipLibCheck"), entry("skipLibCheck", "debt", TEST)],
      ),
    });
    const short = based(project);
    project.write({
      [LEGACY]: ownBaselineOf(ROOT, [entry("skipLibCheck")]),
      "tsconfig.test-baseline.json": ownBaselineOf(TEST, [
        entry("noUnusedLocals"),
        entry("skipLibCheck"),
      ]),
    });
    return { project, short };
  }

  test("finds nothing grown for a configuration whose slice is unchanged", () => {
    const { project, short } = splitSinceLegacy();
    expect(run(project, "check", { args: ORIGIN })).toStrictEqual({
      code: 0,
      stdout: `✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (${short})\n`,
      stderr: "",
    });
  });

  test("lists only the entry added to the configuration's slice as new", () => {
    const { project, short } = splitSinceLegacy();
    expect(
      run(project, "check", { config: TEST, options: TEST_LOOSE, args: ORIGIN }),
    ).toStrictEqual({
      code: 1,
      stdout: `✗ grown since origin/main (${short}) ${HEADING}\n  tsconfig.test.json  noUnusedLocals  new\n`,
      stderr: "",
    });
  });
});
