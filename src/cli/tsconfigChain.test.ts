// `holdline tsconfig prune` chained over several configurations with no commit between them, end to
// end in scratch repositories: each writes its own file only, so every drop is kept in any order; a
// configuration in a subfolder; what was never committed is erased; a legacy base is read per
// configuration; and a single 0.1.0 file is rewritten at 0.3.0.
import { describe, expect, test } from "vitest";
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
import type { Ran } from "./testing/runHoldline.js";

const kept = removedAfterEach();

const ROOT = "tsconfig.json";
const ROOT_FILE = "tsconfig-baseline.json";
const TEST = "tsconfig.test.json";
const TEST_FILE = "tsconfig.test-baseline.json";
const SITE = "tsconfig.site.json";
const SITE_FILE = "tsconfig.site-baseline.json";
const SUB = "packages/a/tsconfig.json";
const SUB_FILE = "packages/a/tsconfig-baseline.json";
const FILES = [ROOT_FILE, TEST_FILE, SITE_FILE];

/** The three debts of the incident's configurations, and the two left once one is paid off. */
const DEBTS = ["erasableSyntaxOnly", "isolatedDeclarations", "skipLibCheck"].map((option) =>
  entry(option),
);
const REST = DEBTS.slice(1);

/** tsconfig.json as resolved once `erasableSyntaxOnly` is on, the two other debts still looser. */
const NOW = { ...STRICTEST, isolatedDeclarations: false, skipLibCheck: true };

/** What each configuration resolves to. */
const optionsOf = (config: string): Readonly<Record<string, boolean>> =>
  config === SITE ? STRICTEST : NOW;

/** `command` of `config`, its options piped, from the base HEAD. */
const fromHead = (project: TsconfigProject, command: "check" | "prune", config: string): Ran =>
  run(project, command, { config, options: optionsOf(config), args: ["--base", "HEAD"] });

/** The incident's repository, committed: three configurations, each with its own file,
 *  tsconfig.test.json extending tsconfig.json, which now sets `erasableSyntaxOnly: true`. */
function incident(): TsconfigProject {
  const project = kept(
    splitProject({
      [ROOT]: { options: NOW, entries: DEBTS },
      [TEST]: { entries: DEBTS },
      [SITE]: { entries: [] },
    }),
  );
  project.write({ [TEST]: '{ "extends": "./tsconfig.json" }\n' });
  project.commit();
  return project;
}

/** The line a prune of `config` that dropped `erasableSyntaxOnly` prints. */
const droppedLines = (file: string, config: string): string =>
  `✓ pruned ${file} from HEAD: ${config}, 1 dropped\n  ${config}  erasableSyntaxOnly\n`;

describe("ac-incident-chain: prunes of several configurations from one base", () => {
  test("each exits 0 naming its own file, and every drop is kept", () => {
    const project = incident();
    const site = project.read(SITE_FILE);
    const ran = [ROOT, TEST, SITE].map((config) => fromHead(project, "prune", config));
    expect(ran).toStrictEqual(
      [
        droppedLines(ROOT_FILE, ROOT),
        droppedLines(TEST_FILE, TEST),
        `✓ pruned ${SITE_FILE} from HEAD: ${SITE}, 0 dropped\n`,
      ].map((stdout) => ({ code: 0, stdout, stderr: "" })),
    );
    expect(heldBytes(project, FILES)).toStrictEqual([
      ownBaselineOf(ROOT, REST),
      ownBaselineOf(TEST, REST),
      site,
    ]);
    const checked = [ROOT, TEST, SITE].map((config) => fromHead(project, "check", config));
    expect(checked.map(({ code }) => code)).toStrictEqual([0, 0, 0]);
    expect(checked.map(({ stdout }) => stdout).join("")).not.toContain("no longer needed");
  });

  test("a configuration in a subfolder is pruned in its own file, beside it", () => {
    const project = kept(
      splitProject({
        [ROOT]: { options: NOW, entries: DEBTS },
        [SUB]: { options: NOW, entries: DEBTS },
      }),
    );
    project.commit();
    const before = filesOf(project);
    expect(fromHead(project, "prune", SUB)).toStrictEqual({
      code: 0,
      stdout: droppedLines(SUB_FILE, SUB),
      stderr: "",
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([SUB_FILE]);
    expect(fromHead(project, "prune", ROOT).code).toBe(0);
    expect(heldBytes(project, [ROOT_FILE, SUB_FILE])).toStrictEqual([
      ownBaselineOf(ROOT, REST),
      ownBaselineOf(SUB, REST),
    ]);
    expect(fromHead(project, "check", SUB).code).toBe(0);
  });
});

describe("ac-chain-order: the order of the chain", () => {
  const ORDERS = [
    [ROOT, TEST, SITE],
    [ROOT, SITE, TEST],
    [TEST, ROOT, SITE],
    [TEST, SITE, ROOT],
    [SITE, ROOT, TEST],
    [SITE, TEST, ROOT],
  ];

  // One test per order, all held to the same bytes: six orders in one test are eighteen calls of
  // holdline under one time limit.
  test.each(ORDERS.map((order) => ({ name: order.join(", "), order })))(
    "gives the same bytes in the order $name, from HEAD's files",
    ({ order }) => {
      const project = incident();
      const site = project.read(SITE_FILE);
      const codes = order.map((config) => fromHead(project, "prune", config).code);
      expect(codes).toStrictEqual([0, 0, 0]);
      expect(heldBytes(project, FILES)).toStrictEqual([
        ownBaselineOf(ROOT, REST),
        ownBaselineOf(TEST, REST),
        site,
      ]);
    },
  );
});

describe("ac-prune-from-commit: prune never reads the working copy", () => {
  test("erases an uncommitted entry and reason of its configuration, and no other file", () => {
    const project = incident();
    project.write({
      [TEST_FILE]: ownBaselineOf(TEST, [
        ...REST,
        entry("erasableSyntaxOnly", "Edited by hand."),
        entry("noUnusedLocals", "Added by hand."),
      ]),
    });
    const before = filesOf(project);
    expect(fromHead(project, "prune", TEST).code).toBe(0);
    expect(changedFiles(before, filesOf(project))).toStrictEqual([TEST_FILE]);
    expect(heldBytes(project, [TEST_FILE])).toStrictEqual([ownBaselineOf(TEST, REST)]);
  });
});

describe("ac-prune-legacy-base: a base holding a legacy tsconfig-baseline.json", () => {
  const onMain = (config: string): readonly Entry[] =>
    DEBTS.map(({ option }) => entry(option, "On main.", config));

  test("is read as the configuration's slice", () => {
    const resolved = { ...STRICTEST, erasableSyntaxOnly: false, skipLibCheck: true };
    const project = kept(splitProject({ [TEST]: { options: resolved } }));
    project.write({
      [ROOT_FILE]: baselineOf([ROOT, TEST], [...onMain(ROOT), ...onMain(TEST)]),
    });
    based(project);
    project.write({
      [ROOT_FILE]: ownBaselineOf(ROOT, DEBTS),
      [TEST_FILE]: ownBaselineOf(TEST, DEBTS),
    });
    project.commit("split");
    const before = filesOf(project);
    const args = ["--base", "origin/main"];
    expect(run(project, "prune", { config: TEST, options: resolved, args }).code).toBe(0);
    expect(changedFiles(before, filesOf(project))).toStrictEqual([TEST_FILE]);
    expect(heldBytes(project, [TEST_FILE])).toStrictEqual([
      ownBaselineOf(TEST, [
        entry("erasableSyntaxOnly", "On main."),
        entry("skipLibCheck", "On main."),
      ]),
    ]);
  });
});

describe("ac-legacy-single: a 0.1.0 file listing only tsconfig.json", () => {
  test("check reports its stale entry, and prune drops it, writing the file at 0.3.0", () => {
    const reasoned = entry("erasableSyntaxOnly", "A tool needs enums.");
    const options = { ...STRICTEST, erasableSyntaxOnly: false };
    const project = kept(splitProject({ [ROOT]: { options } }));
    project.write({
      [ROOT_FILE]: baselineOf([ROOT], [reasoned, entry("skipLibCheck")]),
    });
    project.commit();
    const call = { options, args: ["--base", "HEAD"] };
    const checked = run(project, "check", call);
    expect(checked.code).toBe(1);
    expect(checked.stdout).toContain(
      "✗ no longer needed — run `holdline tsconfig prune`\n  tsconfig.json  skipLibCheck\n",
    );
    expect(run(project, "prune", call).code).toBe(0);
    expect(heldBytes(project, [ROOT_FILE])).toStrictEqual([ownBaselineOf(ROOT, [reasoned])]);
  });
});
