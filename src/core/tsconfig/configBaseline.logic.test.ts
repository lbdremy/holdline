// Each configuration's baseline file and how one state holds a configuration: the file a
// configuration is named to, whether tsconfig-baseline.json is a legacy baseline, and the
// per-configuration read for every combination of an own file, a single 0.1.0 file, a legacy root,
// a missing file and an unreadable one, the refusal of a legacy root and the rule of a `--project`
// path.
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { writeTsconfigBaselineV010 } from "../../contracts/testing/tsconfigBaselineV010.js";
import type { TsconfigEntry } from "./baseline.logic.js";
import {
  baselineFileFor,
  isLegacy,
  LEGACY_REFUSAL,
  readBaseBaseline,
  readStartingBaseline,
  unnamedProject,
} from "./configBaseline.logic.js";

const ROOT = "tsconfig.json";
const TEST = "tsconfig.test.json";

const entry = (option: string, reason = "debt", config = ROOT): TsconfigEntry => ({
  config,
  option,
  reason,
});

const own = (config: string, entries: readonly TsconfigEntry[]): string =>
  holdline.write("tsconfig-baseline", {
    config,
    entries: entries.map(({ option, reason }) => ({ option, reason })),
  });

const v010 = (configs: readonly string[], entries: readonly TsconfigEntry[] = []): string =>
  writeTsconfigBaselineV010({ configs, entries });

const ROOT_ENTRY = entry("skipLibCheck");
const TEST_ENTRY = entry("noEmit", "built elsewhere", TEST);
const OWN_ROOT = own(ROOT, [ROOT_ENTRY]);
const OWN_TEST = own(TEST, [TEST_ENTRY]);
const SINGLE = v010([ROOT], [ROOT_ENTRY]);
const LEGACY = v010([ROOT, TEST], [ROOT_ENTRY, TEST_ENTRY]);
const UNREADABLE = "{";

/** What a read answers, as `toMatchObject` compares it. */
const held = (config: string, entries: readonly TsconfigEntry[]): object => ({
  kind: "held",
  baseline: { configs: [config], entries },
});
const NOT_HELD = { kind: "not-held" };
const refusedWith = (reason: string): object => ({ kind: "refused", refusal: { reason } });

describe("baselineFileFor", () => {
  test.each([
    [ROOT, "tsconfig-baseline.json"],
    [TEST, "tsconfig.test-baseline.json"],
    ["./tsconfig.site.json", "tsconfig.site-baseline.json"],
    ["packages/a/tsconfig.json", "packages/a/tsconfig-baseline.json"],
    ["./packages//a/./tsconfig.json", "packages/a/tsconfig-baseline.json"],
    ["tsconfig", "tsconfig-baseline.json"],
    ["configs/tsconfig.build", "configs/tsconfig.build-baseline.json"],
  ])("%s → %s", (project, file) => {
    expect(baselineFileFor(project)).toBe(file);
  });
});

describe("isLegacy", () => {
  test.each([
    { name: "no file", text: null, legacy: false },
    { name: "an unreadable file", text: UNREADABLE, legacy: false },
    { name: "a 0.3.0 file", text: OWN_ROOT, legacy: false },
    { name: "a 0.1.0 file listing only tsconfig.json", text: SINGLE, legacy: false },
    { name: "a 0.1.0 file listing several", text: LEGACY, legacy: true },
    { name: "a 0.1.0 file listing none", text: v010([]), legacy: true },
    { name: "a 0.1.0 file listing only another", text: v010([TEST]), legacy: true },
    {
      name: "a 0.1.0 file listing tsconfig.json with another's entry",
      text: v010([ROOT], [TEST_ENTRY]),
      legacy: true,
    },
  ])("$name: $legacy", ({ text, legacy }) => {
    expect(isLegacy(text)).toBe(legacy);
  });
});

describe("readBaseBaseline", () => {
  test.each([
    // tsconfig.json, whose own file is tsconfig-baseline.json itself.
    { name: "its own 0.3.0 file", project: ROOT, root: OWN_ROOT, read: held(ROOT, [ROOT_ENTRY]) },
    { name: "a single 0.1.0 file", project: ROOT, root: SINGLE, read: held(ROOT, [ROOT_ENTRY]) },
    {
      name: "a legacy root, as its slice",
      project: ROOT,
      root: LEGACY,
      read: held(ROOT, [ROOT_ENTRY]),
    },
    { name: "a legacy root without it", project: ROOT, root: v010([TEST]), read: NOT_HELD },
    { name: "no file", project: ROOT, root: null, read: NOT_HELD },
    {
      name: "an unreadable file",
      project: ROOT,
      root: UNREADABLE,
      read: refusedWith("baseline-unreadable"),
    },
    {
      name: "a file naming another",
      project: ROOT,
      root: OWN_TEST,
      read: refusedWith("not-listed"),
    },
  ])("tsconfig.json from $name", ({ project, root, read }) => {
    expect(readBaseBaseline(project, { own: root, root }, "main")).toMatchObject(read);
  });

  test.each([
    { name: "its own file", own: OWN_TEST, root: null, read: held(TEST, [TEST_ENTRY]) },
    {
      name: "its own file beside a legacy root",
      own: OWN_TEST,
      root: LEGACY,
      read: held(TEST, [TEST_ENTRY]),
    },
    {
      name: "a missing file beside a legacy root",
      own: null,
      root: LEGACY,
      read: held(TEST, [TEST_ENTRY]),
    },
    { name: "a missing file beside a single root", own: null, root: SINGLE, read: NOT_HELD },
    { name: "a missing file beside an own root", own: null, root: OWN_ROOT, read: NOT_HELD },
    {
      name: "a missing file beside an unreadable root",
      own: null,
      root: UNREADABLE,
      read: refusedWith("baseline-unreadable"),
    },
    {
      name: "a missing file beside an own root with two entries for an option",
      own: null,
      root: own(ROOT, [ROOT_ENTRY, ROOT_ENTRY]),
      read: NOT_HELD,
    },
    { name: "no file at all", own: null, root: null, read: NOT_HELD },
    {
      name: "a file naming tsconfig.json",
      own: OWN_ROOT,
      root: null,
      read: refusedWith("not-listed"),
    },
    {
      name: "a legacy copy of the root",
      own: LEGACY,
      root: LEGACY,
      read: refusedWith("not-listed"),
    },
    {
      name: "an unreadable file",
      own: UNREADABLE,
      root: null,
      read: refusedWith("baseline-unreadable"),
    },
    {
      name: "a file with two entries for an option",
      own: own(TEST, [TEST_ENTRY, TEST_ENTRY]),
      root: null,
      read: refusedWith("duplicate-entries"),
    },
  ])("tsconfig.test.json from $name", ({ own: ownText, root, read }) => {
    expect(readBaseBaseline(TEST, { own: ownText, root }, "main")).toMatchObject(read);
  });

  test("a configuration a legacy root does not list is not held", () => {
    expect(
      readBaseBaseline("tsconfig.e2e.json", { own: null, root: LEGACY }, "main"),
    ).toStrictEqual(NOT_HELD);
  });

  test("a starting state takes no slice of a legacy root, which its command refuses first", () => {
    expect(readStartingBaseline(TEST, { own: null, root: LEGACY })).toStrictEqual(NOT_HELD);
    expect(readStartingBaseline(ROOT, { own: null, root: LEGACY })).toMatchObject(
      refusedWith("not-listed"),
    );
  });

  test("a slice holds the configuration's entries alone, ordered by option", () => {
    const text = v010([ROOT, TEST], [entry("skipLibCheck"), TEST_ENTRY, entry("noEmit", "x")]);
    expect(readBaseBaseline(ROOT, { own: text, root: text }, "main")).toStrictEqual(
      held(ROOT, [entry("noEmit", "x"), entry("skipLibCheck")]),
    );
  });

  test("a slice reads each spelling of the configuration as one, under its normalised name", () => {
    const text = v010([`./${TEST}`], [entry("skipLibCheck", "debt", `./${TEST}`), TEST_ENTRY]);
    const slice = held(TEST, [TEST_ENTRY, entry("skipLibCheck", "debt", TEST)]);
    expect(readBaseBaseline(TEST, { own: null, root: text }, "main")).toStrictEqual(slice);
  });

  test.each([
    {
      name: "a file naming another configuration",
      text: OWN_ROOT,
      message: `tsconfig.test-baseline.json names tsconfig.json, not tsconfig.test.json: each configuration's baseline file names its own configuration.`,
    },
    {
      name: "a legacy copy",
      text: LEGACY,
      message: `tsconfig.test-baseline.json names several configurations (tsconfig.json, tsconfig.test.json), not tsconfig.test.json: each configuration's baseline file names its own configuration.`,
    },
  ])("refuses $name naming the file and the configurations", ({ text, message }) => {
    expect(readStartingBaseline(TEST, { own: text, root: null })).toStrictEqual({
      kind: "refused",
      refusal: { reason: "not-listed", message },
    });
  });

  test("names each file at the state the read is told", () => {
    expect(readBaseBaseline(TEST, { own: OWN_ROOT, root: null }, "main")).toStrictEqual({
      kind: "refused",
      refusal: {
        reason: "not-listed",
        message:
          "tsconfig.test-baseline.json at `main` names tsconfig.json, not tsconfig.test.json: each configuration's baseline file names its own configuration.",
      },
    });
    const twice = v010([ROOT, TEST], [TEST_ENTRY, TEST_ENTRY]);
    expect(readBaseBaseline(TEST, { own: null, root: twice }, "main")).toStrictEqual({
      kind: "refused",
      refusal: {
        reason: "duplicate-entries",
        message:
          "tsconfig-baseline.json at `main` holds more than one entry for tsconfig.test.json noEmit: keep one entry per configuration and option.",
      },
    });
  });
});

/** The message of a refused read, `null` for any other. */
const messageOf = (read: ReturnType<typeof readBaseBaseline>): string | null =>
  read.kind === "refused" ? read.refusal.message : null;

describe("an unreadable tsconfig-baseline.json beside a missing own file", () => {
  const texts = { own: null, root: UNREADABLE };

  test.each([
    {
      where: "",
      read: readStartingBaseline(TEST, texts),
      message: /^tsconfig-baseline\.json cannot be read \(/u,
    },
    {
      where: " at `main`",
      read: readBaseBaseline(TEST, texts, "main"),
      message: /^tsconfig-baseline\.json at `main` cannot be read \(/u,
    },
  ])("is refused baseline-unreadable, naming the file$where", ({ read, message }) => {
    expect(read).toMatchObject({ kind: "refused", refusal: { reason: "baseline-unreadable" } });
    expect(messageOf(read)).toMatch(message);
  });
});

test("the legacy refusal gives the split command", () => {
  expect(LEGACY_REFUSAL).toStrictEqual({
    reason: "legacy-baseline",
    message:
      "tsconfig-baseline.json holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split`, then commit the split.",
  });
});

describe("unnamedProject", () => {
  test.each([
    "tsconfig.json",
    "./tsconfig.test.json",
    "packages/a/tsconfig.json",
    String.raw`packages\a\tsconfig.json`,
    "configs/..json",
  ])("%s names a configuration", (project) => {
    expect(unnamedProject(project)).toBeNull();
  });

  test.each([
    { project: "tsconfig", problem: "tsconfig names no .json file" },
    { project: "tsconfig.jsonc", problem: "tsconfig.jsonc names no .json file" },
    { project: "../x/tsconfig.json", problem: "../x/tsconfig.json leaves the folder" },
    { project: "a/../../tsconfig.json", problem: "a/../../tsconfig.json leaves the folder" },
    { project: String.raw`a\..\tsconfig.json`, problem: String.raw`a\..\tsconfig.json leaves` },
    { project: "/abs/tsconfig.json", problem: "/abs/tsconfig.json is absolute" },
    {
      project: String.raw`\\host\tsconfig.json`,
      problem: String.raw`\\host\tsconfig.json is absolute`,
    },
    {
      project: String.raw`C:\x\tsconfig.json`,
      problem: String.raw`C:\x\tsconfig.json is absolute`,
    },
    { project: "c:tsconfig.json", problem: "c:tsconfig.json is absolute" },
  ])("$project: $problem", ({ project, problem }) => {
    expect(unnamedProject(project)).toContain(problem);
  });
});
