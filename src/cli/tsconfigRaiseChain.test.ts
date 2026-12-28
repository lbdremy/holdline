// `holdline tsconfig raise` on each configuration's own file, end to end in scratch repositories:
// raises chained with no commit between them, a configuration's own hand edit, a legacy baseline at
// HEAD, a single 0.1.0 file, and the refusals of a configuration HEAD does not hold as its own.
import { describe, expect, test } from "vitest";
import { LOOSE, removedAfterEach, run } from "./testing/tsconfigCalls.js";
import {
  answerOf,
  baselineOf,
  changedFiles,
  entry,
  filesOf,
  heldBytes,
  ownBaselineOf,
  splitProject,
} from "./testing/tsconfigProject.js";
import type { TsconfigProject } from "./testing/tsconfigProject.js";

const kept = removedAfterEach();

const ROOT_FILE = "tsconfig-baseline.json";
const TEST = "tsconfig.test.json";
const TEST_FILE = "tsconfig.test-baseline.json";

/** Two configurations, each with its own file holding no entry, committed. */
const chained = (): TsconfigProject => {
  const project = kept(
    splitProject({ "tsconfig.json": { entries: [] }, [TEST]: { entries: [] } }, LOOSE),
  );
  project.commit();
  return project;
};

describe("ac-raise-chain: raises of several configurations need no commit between them", () => {
  test("each writes its own file only, and a hand edit refuses that configuration alone", () => {
    const project = chained();
    const before = filesOf(project);
    expect(run(project, "raise").code).toBe(0);
    expect(changedFiles(before, filesOf(project))).toStrictEqual([ROOT_FILE]);
    const between = filesOf(project);
    expect(run(project, "raise", { config: TEST }).code).toBe(0);
    expect(changedFiles(between, filesOf(project))).toStrictEqual([TEST_FILE]);
    expect(heldBytes(project, [ROOT_FILE, TEST_FILE])).toStrictEqual([
      ownBaselineOf("tsconfig.json", [entry("skipLibCheck")]),
      ownBaselineOf(TEST, [entry("skipLibCheck")]),
    ]);

    project.write({ [TEST_FILE]: ownBaselineOf(TEST, [entry("skipLibCheck", "by hand")]) });
    const edited = filesOf(project);
    const refused = run(project, "raise", { config: TEST, args: ["--json"] });
    expect(refused.code).toBe(2);
    expect(answerOf(refused.stdout).refused).toStrictEqual({
      reason: "baseline-modified",
      message: `${TEST_FILE} differs from HEAD's: commit it, or restore it (\`git restore ${TEST_FILE}\`), then raise.`,
    });
    expect(run(project, "raise").code).toBe(0);
    expect(changedFiles(edited, filesOf(project))).toStrictEqual([]);
  });
});

describe("ac-legacy-refused: a legacy tsconfig-baseline.json at HEAD", () => {
  const MESSAGE =
    "tsconfig-baseline.json at `HEAD` holds configurations other than tsconfig.json alone: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split` and commit the split, then raise.";

  test.each(["tsconfig.json", TEST])("is refused for %s, writing nothing", (config) => {
    const project = chained();
    project.write({ [ROOT_FILE]: baselineOf(["tsconfig.json", TEST]) });
    project.commit();
    const before = filesOf(project);
    expect(run(project, "raise", { config })).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: `✗ ${MESSAGE}\n`,
    });
    const json = run(project, "raise", { config, args: ["--json"] });
    expect(json.code).toBe(2);
    expect(answerOf(json.stdout).refused).toStrictEqual({
      reason: "legacy-baseline",
      message: MESSAGE,
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});

describe("ac-legacy-single: a 0.1.0 file listing only tsconfig.json", () => {
  test("is rewritten at 0.3.0, every entry and reason kept", () => {
    const project = kept(splitProject({ "tsconfig.json": {} }, LOOSE));
    const reasoned = entry("noEmit", "A bundler emits.");
    project.write({ [ROOT_FILE]: baselineOf(["tsconfig.json"], [reasoned]) });
    project.commit();
    expect(run(project, "raise").code).toBe(0);
    expect(heldBytes(project, [ROOT_FILE])).toStrictEqual([
      ownBaselineOf("tsconfig.json", [reasoned, entry("skipLibCheck")]),
    ]);
  });
});

describe("a configuration HEAD does not hold as its own", () => {
  test.each([
    { held: "no file", files: {}, reason: "no-baseline" },
    {
      held: "a file naming another configuration",
      files: { [TEST_FILE]: ownBaselineOf("tsconfig.json") },
      reason: "not-listed",
    },
  ])("$held: $reason, writing nothing", ({ files, reason }) => {
    const project = kept(splitProject({ [TEST]: {} }, LOOSE));
    project.write(files);
    project.commit();
    const before = filesOf(project);
    const ran = run(project, "raise", { config: TEST, args: ["--json"] });
    expect(ran.code).toBe(2);
    expect(answerOf(ran.stdout).refused?.reason).toBe(reason);
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});
