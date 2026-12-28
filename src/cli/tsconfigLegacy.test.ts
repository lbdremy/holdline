// The tsconfig commands over a legacy `tsconfig-baseline.json`, the file holdline 0.2.0 wrote for
// several configurations, end to end in scratch repositories: each refuses it in the state it
// starts from, writing nothing, after the stdin and configuration refusals and before every other
// baseline refusal; `prune` refuses it at HEAD even after an uncommitted split; a 0.1.0 file
// listing only tsconfig.json is refused by none; and one listing only another configuration is
// refused in words that fit it, and split.
import { describe, expect, test } from "vitest";
import type { Ran } from "./testing/runHoldline.js";
import { based, LOOSE, removedAfterEach, run } from "./testing/tsconfigCalls.js";
import type { Call } from "./testing/tsconfigCalls.js";
import {
  answerOf,
  baselineOf,
  changedFiles,
  entry,
  filesOf,
  splitProject,
  STRICTEST,
} from "./testing/tsconfigProject.js";
import type { Entry, TsconfigProject } from "./testing/tsconfigProject.js";

const kept = removedAfterEach();

const ROOT = "tsconfig.json";
const TEST = "tsconfig.test.json";
const SITE = "tsconfig.site.json";
const E2E = "tsconfig.e2e.json";
const ROOT_FILE = "tsconfig-baseline.json";
const TEST_FILE = "tsconfig.test-baseline.json";

const debtsOf = (config: string): readonly Entry[] => [entry("skipLibCheck", "debt", config)];
const LEGACY = baselineOf([ROOT, SITE, TEST], [...debtsOf(ROOT), ...debtsOf(TEST)]);

/** holdline's layout before the split: one legacy tsconfig-baseline.json for three
 *  configurations, in the working copy, committed at HEAD and as `origin/main`; a fourth
 *  configuration, tsconfig.e2e.json, not listed. */
function preSplit(): TsconfigProject {
  const project = kept(
    splitProject({
      [ROOT]: { options: LOOSE },
      [TEST]: { options: LOOSE },
      [SITE]: {},
      [E2E]: { options: LOOSE },
    }),
  );
  project.write({ [ROOT_FILE]: LEGACY });
  based(project);
  return project;
}

const WORKING =
  "tsconfig-baseline.json holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split`, then commit the split.";
const atHead = (command: "prune" | "raise"): string =>
  `tsconfig-baseline.json at \`HEAD\` holds configurations other than tsconfig.json alone: split it once with \`npx @lbdremy/holdline@0.3.0 tsconfig split\` and commit the split, then ${command}.`;

/** Each command over the pre-split layout, and the sentence it refuses with. */
const REFUSALS: readonly {
  readonly command: string;
  readonly call: Call;
  readonly message: string;
}[] = [
  { command: "check", call: { config: TEST, args: ["--base", "HEAD"] }, message: WORKING },
  { command: "prune", call: { config: TEST, args: ["--base", "HEAD"] }, message: atHead("prune") },
  { command: "raise", call: { config: TEST }, message: atHead("raise") },
  { command: "init", call: { config: E2E }, message: WORKING },
];

/** Each command, and the arguments it needs beside `--project`. */
const ARGS = [
  { command: "check", args: ["--base", "HEAD"] },
  { command: "prune", args: ["--base", "HEAD"] },
  { command: "raise", args: [] },
  { command: "init", args: [] },
];

/** `call` with `--json` added. */
const asJson = ({ args = [], ...call }: Call): Call => ({ ...call, args: [...args, "--json"] });

describe("ac-legacy-refused: holdline's layout before the split", () => {
  test.each(REFUSALS)(
    "$command exits 2 giving the split command, writing nothing",
    ({ command, call, message }) => {
      const project = preSplit();
      const before = filesOf(project);
      expect(run(project, command, call)).toStrictEqual({
        code: 2,
        stdout: "",
        stderr: `✗ ${message}\n`,
      });
      const json = run(project, command, asJson(call));
      expect(json.code).toBe(2);
      expect(answerOf(json.stdout)).toMatchObject({
        ok: false,
        command,
        refused: { reason: "legacy-baseline", message },
      });
      expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
    },
  );
});

describe("ac-help: the help of each command that refuses a legacy baseline", () => {
  test.each(ARGS)("$command --help gives the split command", ({ command }) => {
    const project = kept(splitProject({ [ROOT]: {} }));
    const { code, stdout } = project.holdline([command, "--help"], "");
    const help = stdout.replaceAll(/\s+/gu, " ");
    expect(code).toBe(0);
    expect(help.split("npx @lbdremy/holdline@0.3.0 tsconfig split")).toHaveLength(3);
    expect(help).not.toContain("holdline tsconfig split");
  });
});

describe("ac-legacy-head: a split that is not committed yet", () => {
  test("prune is refused at HEAD, leaving the split's file byte for byte", () => {
    const project = preSplit();
    expect(project.holdline(["split"], "").code).toBe(0);
    const before = filesOf(project);
    expect(before.has(TEST_FILE)).toBe(true);
    expect(run(project, "prune", { config: TEST, args: ["--base", "HEAD"] })).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: `✗ ${atHead("prune")}\n`,
    });
    expect(changedFiles(before, filesOf(project))).toStrictEqual([]);
  });
});

/** `command` of tsconfig.test.json over the pre-split layout, `input` piped. */
const piped = (command: string, input: string, args: readonly string[] = []): Ran =>
  preSplit().holdline([command, "--project", TEST, ...args, "--json"], input);

describe("the order of the legacy refusal", () => {
  test.each(ARGS)(
    "$command: after the stdin and configuration refusals, before the other baseline ones",
    ({ command, args }) => {
      const project = preSplit();
      const call = asJson({ args });
      const missing = run(project, command, { ...call, config: "tsconfig.none.json" });
      project.write({ [TEST_FILE]: "{" });
      const unreadable = run(project, command, { ...call, config: TEST });
      expect(
        [piped(command, "", args), missing, unreadable].map(
          ({ stdout }) => answerOf(stdout).refused?.reason,
        ),
      ).toStrictEqual(["stdin-empty", "config-missing", "legacy-baseline"]);
    },
  );
});

describe("ac-legacy-single: a 0.1.0 file listing only tsconfig.json", () => {
  test("is refused by neither check nor prune", () => {
    const project = kept(splitProject({ [ROOT]: { options: LOOSE } }, STRICTEST));
    project.write({ [ROOT_FILE]: baselineOf([ROOT], debtsOf(ROOT)) });
    project.commit();
    const call = { args: ["--base", "HEAD"] };
    expect([run(project, "check", call).code, run(project, "prune", call).code]).toStrictEqual([
      0, 0,
    ]);
  });
});

describe("ac-legacy-other: a 0.1.0 file listing only tsconfig.test.json", () => {
  test("is refused in words that fit it, then split, which the refusal names", () => {
    const project = kept(splitProject({ [TEST]: { options: LOOSE } }));
    project.write({ [ROOT_FILE]: baselineOf([TEST], debtsOf(TEST)) });
    project.commit();
    expect(run(project, "check", { config: TEST, args: ["--base", "HEAD"] })).toStrictEqual({
      code: 2,
      stdout: "",
      stderr: `✗ ${WORKING}\n`,
    });
    expect(project.holdline(["split"], "").code).toBe(0);
  });
});
