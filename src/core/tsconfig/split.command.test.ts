// The `split` use case, on plain inputs: the files it writes from a legacy tsconfig-baseline.json,
// the file it removes, the rows and the commit's files it answers, its refusals, each writing and
// removing nothing, and every legacy entry kept, for any legacy value.
import { Effect } from "effect";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { writeTsconfigBaselineV010 } from "../../contracts/testing/tsconfigBaselineV010.js";
import { split } from "./index.js";
import type { Split } from "./index.js";

type Legacy = Parameters<typeof writeTsconfigBaselineV010>[0];
type Entry = Legacy["entries"][number];

const ROOT = "tsconfig-baseline.json";
const TEST = "tsconfig.test.json";
const SITE = "tsconfig.site.json";

const debt = (config: string, option: string): Entry => ({ config, option, reason: "debt" });

const OPTIONS = ["erasableSyntaxOnly", "isolatedDeclarations", "skipLibCheck"];

/** holdline's own layout: tsconfig.json and tsconfig.test.json with three debt entries each,
 *  tsconfig.site.json with none. */
const HOLDLINE: Legacy = {
  configs: ["tsconfig.json", SITE, TEST],
  entries: ["tsconfig.json", TEST].flatMap((config) =>
    OPTIONS.map((option) => debt(config, option)),
  ),
};

/** A configuration's own file at 0.3.0. */
const ownOf = (config: string, entries: readonly Entry[] = []): string =>
  holdline.write("tsconfig-baseline", {
    config,
    entries: entries.map(({ option, reason }) => ({ option, reason })),
  });

/** `split` over a working copy holding `files`, by path, and every folder but `missing`. */
const splitOf = (
  files: Readonly<Record<string, string>>,
  missing: readonly string[] = [],
): Effect.Success<ReturnType<typeof split>> =>
  Effect.runSync(
    split({
      baselineText: (file) => Effect.succeed(files[file] ?? null),
      baselineExists: (file) => Effect.succeed(Object.hasOwn(files, file)),
      folderExists: (folder) => Effect.succeed(!missing.includes(folder)),
    }),
  );

/** The split decided over `files`; a refusal fails the test. */
function splitDone(files: Readonly<Record<string, string>>): Split {
  const decided = splitOf(files);
  if (!decided.ok) {
    throw new Error(`refused: ${decided.message}`);
  }
  return decided.split;
}

describe("split of a legacy tsconfig-baseline.json", () => {
  test("writes one 0.3.0 file per configuration, rewriting tsconfig.json's in place, last", () => {
    const done = splitDone({ [ROOT]: writeTsconfigBaselineV010(HOLDLINE) });
    const debts = (config: string): Entry[] => OPTIONS.map((option) => debt(config, option));
    expect(done).toStrictEqual({
      source: "0.1.0",
      rows: [
        { config: "tsconfig.json", file: ROOT, entries: 3 },
        { config: SITE, file: "tsconfig.site-baseline.json", entries: 0 },
        { config: TEST, file: "tsconfig.test-baseline.json", entries: 3 },
      ],
      writes: [
        { file: "tsconfig.site-baseline.json", text: ownOf(SITE) },
        { file: "tsconfig.test-baseline.json", text: ownOf(TEST, debts(TEST)) },
        { file: ROOT, text: ownOf("tsconfig.json", debts("tsconfig.json")) },
      ],
      removes: null,
      files: [ROOT, "tsconfig.site-baseline.json", "tsconfig.test-baseline.json"],
    });
  });

  test("removes tsconfig-baseline.json when it does not list tsconfig.json, naming it first", () => {
    const legacy = writeTsconfigBaselineV010({
      configs: [TEST, "packages/a/tsconfig.json"],
      entries: [debt(TEST, "skipLibCheck")],
    });
    const done = splitDone({ [ROOT]: legacy });
    expect(done.writes.map(({ file }) => file)).toStrictEqual([
      "tsconfig.test-baseline.json",
      "packages/a/tsconfig-baseline.json",
    ]);
    expect(done.removes).toBe(ROOT);
    expect(done.files).toStrictEqual([
      ROOT,
      "packages/a/tsconfig-baseline.json",
      "tsconfig.test-baseline.json",
    ]);
  });

  test("orders each file's entries by option, whatever the legacy order", () => {
    const legacy = writeTsconfigBaselineV010({
      configs: [TEST],
      entries: [
        debt(TEST, "skipLibCheck"),
        { config: TEST, option: "noEmit", reason: "A bundler" },
      ],
    });
    expect(splitDone({ [ROOT]: legacy }).writes).toStrictEqual([
      {
        file: "tsconfig.test-baseline.json",
        text: ownOf(TEST, [
          { config: TEST, option: "noEmit", reason: "A bundler" },
          debt(TEST, "skipLibCheck"),
        ]),
      },
    ]);
  });
});

describe("split refuses, deciding no write and no removal", () => {
  const legacy = writeTsconfigBaselineV010(HOLDLINE);
  test.each([
    {
      held: "no tsconfig-baseline.json",
      files: {},
      message: "no tsconfig-baseline.json to split: there is nothing to split",
    },
    {
      held: "a file that is not JSON",
      files: { [ROOT]: "{" },
      message:
        "tsconfig-baseline.json cannot be read (not-json): The text is not JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2).",
    },
    {
      held: "two entries for a configuration and option",
      files: {
        [ROOT]: writeTsconfigBaselineV010({
          configs: [TEST],
          entries: [debt(TEST, "skipLibCheck"), debt(TEST, "skipLibCheck")],
        }),
      },
      message:
        "tsconfig-baseline.json holds more than one entry for tsconfig.test.json skipLibCheck: keep one entry per configuration and option.",
    },
    {
      held: "tsconfig.json's own 0.3.0 file",
      files: { [ROOT]: ownOf("tsconfig.json") },
      message: "tsconfig-baseline.json holds only tsconfig.json: there is nothing to split",
    },
    {
      held: "a 0.1.0 file listing only tsconfig.json",
      files: { [ROOT]: writeTsconfigBaselineV010({ configs: ["tsconfig.json"], entries: [] }) },
      message: "tsconfig-baseline.json holds only tsconfig.json: there is nothing to split",
    },
    {
      held: "a file it would write",
      files: { [ROOT]: legacy, "tsconfig.test-baseline.json": ownOf(TEST) },
      message:
        "tsconfig.test-baseline.json already exists: split writes it from tsconfig-baseline.json; remove it, then split",
    },
    {
      held: "a configuration outside the folder",
      files: {
        [ROOT]: writeTsconfigBaselineV010({ configs: ["../x/tsconfig.json"], entries: [] }),
      },
      message:
        "tsconfig-baseline.json lists a configuration split cannot write: ../x/tsconfig.json leaves the folder holdline runs in: give the configuration's path under it, with no .. segment",
    },
  ])("$held", ({ files, message }) => {
    expect(splitOf(files)).toStrictEqual({ ok: false, message });
  });

  test("two entries for a configuration and option, spelt two ways", () => {
    const twice = writeTsconfigBaselineV010({
      configs: [TEST],
      entries: [debt(TEST, "skipLibCheck"), debt("./tsconfig.test.json", "skipLibCheck")],
    });
    expect(splitOf({ [ROOT]: twice })).toStrictEqual({
      ok: false,
      message:
        "tsconfig-baseline.json holds more than one entry for tsconfig.test.json skipLibCheck: keep one entry per configuration and option.",
    });
  });

  test("two configurations whose files are one where case is ignored, naming both", () => {
    const clash = writeTsconfigBaselineV010({
      configs: [TEST, "Tsconfig.test.json"],
      entries: [debt(TEST, "skipLibCheck"), debt("Tsconfig.test.json", "noEmit")],
    });
    expect(splitOf({ [ROOT]: clash })).toStrictEqual({
      ok: false,
      message:
        "tsconfig-baseline.json lists tsconfig.test.json and Tsconfig.test.json, which split would write to one file, Tsconfig.test-baseline.json: merge them into one configuration in tsconfig-baseline.json, then split",
    });
  });

  test("a configuration whose folder does not exist", () => {
    const listed = writeTsconfigBaselineV010({
      configs: ["tsconfig.json", "web/tsconfig.json"],
      entries: [debt("tsconfig.json", "skipLibCheck"), debt("web/tsconfig.json", "skipLibCheck")],
    });
    expect(splitOf({ [ROOT]: listed }, ["web"])).toStrictEqual({
      ok: false,
      message:
        "tsconfig-baseline.json lists web/tsconfig.json, whose folder web does not exist: restore the folder, or remove web/tsconfig.json and its entries from tsconfig-baseline.json, then split",
    });
  });
});

/** Whether a 0.1.0 value is tsconfig.json's own file, which split refuses: it lists tsconfig.json
 *  alone and every entry names it. */
const isSingle = ({ configs, entries }: Legacy): boolean =>
  configs.length === 1 &&
  configs[0] === "tsconfig.json" &&
  entries.every(({ config }) => config === "tsconfig.json");

/** The entries of a configuration's own file `text`, each tagged with its configuration; a text
 *  that is none fails the test. */
function taggedEntries(text: string): Entry[] {
  const read = holdline.parse["tsconfig-baseline"](text);
  if (!read.ok || "configs" in read.value) {
    throw new Error("not a configuration's own file");
  }
  const { config, entries } = read.value;
  return entries.map(({ option, reason }) => ({ config, option, reason }));
}

const keyOf = ({ config, option }: Entry): string => `${config} ${option}`;

/** `entries` as plain objects (fast-check's records have no prototype), ordered by configuration
 *  and option. */
function sorted(entries: readonly Entry[]): Entry[] {
  const plain = entries.map(({ config, option, reason }) => ({ config, option, reason }));
  plain.sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
  return plain;
}

describe("a split keeps every entry", () => {
  const config = fc.constantFrom("tsconfig.json", TEST, SITE, "packages/a/tsconfig.json");
  const anyLegacy = fc.record({
    configs: fc.uniqueArray(config, { maxLength: 4 }),
    entries: fc.uniqueArray(
      fc.record({
        config,
        option: fc.constantFrom(...OPTIONS, "noEmit", "strict"),
        reason: fc.string(),
      }),
      { selector: (item) => `${item.config} ${item.option}`, maxLength: 12 },
    ),
  });

  test("the written entries, tagged with their file's configuration, are the legacy ones", () => {
    fc.assert(
      fc.property(anyLegacy, (legacy) => {
        fc.pre(!isSingle(legacy));
        const done = splitDone({ [ROOT]: writeTsconfigBaselineV010(legacy) });
        const written = done.writes.flatMap(({ text }) => taggedEntries(text));
        expect(sorted(written)).toStrictEqual(sorted(legacy.entries));
      }),
      { seed: 20_261_216, numRuns: 200 },
    );
  });
});

const SLASHED = String.raw`packages\a//tsconfig.json`;

describe("split names each configuration as the baseline files name it", () => {
  test.each([
    { spelt: "one listed two ways", listed: [TEST, `./${TEST}`], named: [TEST, `./${TEST}`] },
    {
      spelt: "an entry naming a listed one another way",
      listed: [TEST],
      named: [TEST, `.//${TEST}`],
    },
    { spelt: "one not normalised", listed: ["./x.json"], named: ["./x.json"], config: "x.json" },
    {
      spelt: "one with a backslash and a repeated slash",
      listed: [SLASHED],
      named: [SLASHED, "packages/a/tsconfig.json"],
      config: "packages/a/tsconfig.json",
    },
  ])(
    "$spelt: one file, under the normalised name, every entry kept",
    ({ listed, named, config = TEST }) => {
      const entries = named.map((name, index) => debt(name, `option${String(index)}`));
      const done = splitDone({ [ROOT]: writeTsconfigBaselineV010({ configs: listed, entries }) });
      expect(done.rows.map((row) => row.config)).toStrictEqual([config]);
      expect(done.writes).toHaveLength(1);
      const written = done.writes.flatMap(({ text }) => taggedEntries(text));
      const kept = entries.map(({ option, reason }) => ({ config, option, reason }));
      expect(sorted(written)).toStrictEqual(sorted(kept));
    },
  );
});
