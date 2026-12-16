// tsconfig-baseline.json as the commands read it: refused when it cannot be read or repeats an
// entry, and, for the checked configuration, its entries, the ones no longer needed, the ones
// without a reason and its size.
import { describe, expect, test } from "vitest";
import { writeTsconfigBaselineV010 } from "../../contracts/tsconfigBaseline.js";
import {
  entriesFor,
  isListed,
  newConfigs,
  NO_BASELINE,
  prunedBaseline,
  readBaseline,
  sizeOf,
  staleEntries,
  unaccepted,
  unreasonedEntries,
  withConfig,
} from "./baseline.logic.js";
import type { TsconfigBaseline, TsconfigEntry } from "./baseline.logic.js";
import { parseVersion, setFor } from "./strictest.logic.js";

const FILE = "tsconfig-baseline.json";

const entry = (option: string, reason = "debt", config = "tsconfig.json"): TsconfigEntry => ({
  config,
  option,
  reason,
});

const textOf = (configs: readonly string[], entries: readonly TsconfigEntry[]): string =>
  writeTsconfigBaselineV010({ configs, entries });

/** The baseline `text` holds; a text that cannot be read fails the test. */
function baselineOf(text: string): TsconfigBaseline {
  const read = readBaseline(text, FILE);
  if (!read.ok) {
    throw new Error(read.refusal.message);
  }
  return read.baseline;
}

/** The refusal of `text`; a text that is read fails the test. */
function refusalOf(text: string): { readonly reason: string; readonly message: string } {
  const read = readBaseline(text, FILE);
  if (read.ok) {
    throw new Error("the baseline was read");
  }
  return read.refusal;
}

const SET = setFor(parseVersion("7.0.2") ?? { major: 0, minor: 0, patch: 0 }, true);

describe("readBaseline", () => {
  test("reads the configurations and the entries, ordered by configuration then option", () => {
    const entries = [
      entry("skipLibCheck", "debt", "tsconfig.test.json"),
      entry("skipLibCheck"),
      entry("erasableSyntaxOnly"),
    ];
    expect(baselineOf(textOf(["tsconfig.json"], entries))).toStrictEqual({
      configs: ["tsconfig.json"],
      entries: [entries[2], entries[1], entries[0]],
    });
  });

  test("refuses a baseline stamped by a newer holdline, naming newer-release", () => {
    const text = textOf([], []).replace("holdline@0.1.0", "holdline@0.5.0");
    const { reason, message } = refusalOf(text);
    expect(reason).toBe("baseline-unreadable");
    expect(message).toContain(`${FILE} cannot be read (newer-release)`);
  });

  test("refuses an option that is not text, naming invalid and its path", () => {
    const text = textOf(["tsconfig.json"], [entry("skipLibCheck")]).replace(
      '"option": "skipLibCheck"',
      '"option": 7',
    );
    const { reason, message } = refusalOf(text);
    expect(reason).toBe("baseline-unreadable");
    expect(message).toContain(`${FILE} cannot be read (invalid at entries[0].option)`);
  });

  test("refuses two entries for one configuration and option, naming them once", () => {
    const text = textOf(
      ["tsconfig.json"],
      [entry("skipLibCheck"), entry("skipLibCheck", "why"), entry("skipLibCheck", "again")],
    );
    expect(readBaseline(text, FILE)).toStrictEqual({
      ok: false,
      refusal: {
        reason: "duplicate-entries",
        message: `${FILE} holds more than one entry for tsconfig.json skipLibCheck: keep one entry per configuration and option.`,
      },
    });
  });
});

describe("a configuration's entries", () => {
  const baseline = baselineOf(
    textOf(
      ["tsconfig.json", "tsconfig.test.json"],
      [
        entry("skipLibCheck", "  "),
        entry("erasableSyntaxOnly"),
        entry("noEmit", "x", "tsconfig.test.json"),
      ],
    ),
  );

  test("are listed only under the configurations init ran for", () => {
    expect(isListed(baseline, "tsconfig.json")).toBe(true);
    expect(isListed(baseline, "tsconfig.build.json")).toBe(false);
  });

  test("are its own, ordered, and counted with their debt", () => {
    const entries = entriesFor(baseline, "tsconfig.json");
    expect(entries.map(({ option }) => option)).toStrictEqual([
      "erasableSyntaxOnly",
      "skipLibCheck",
    ]);
    expect(sizeOf(entries)).toStrictEqual({ entries: 2, debt: 1 });
    expect(unreasonedEntries(entries)).toStrictEqual([{ option: "skipLibCheck" }]);
  });

  test("are stale when their option is no longer looser or not in the set", () => {
    const entries = [entry("erasableSyntaxOnly"), entry("skipLibCheck"), entry("target")];
    const looser = [{ option: "skipLibCheck", value: true, strictest: false }];
    expect(staleEntries(entries, looser, SET)).toStrictEqual([
      { option: "erasableSyntaxOnly", reason: "debt" },
      { option: "target", reason: "debt" },
    ]);
  });

  test("accept their looser options, leaving the others", () => {
    const looser = [
      { option: "skipLibCheck", value: true, strictest: false },
      { option: "erasableSyntaxOnly", value: false, strictest: true },
    ];
    expect(unaccepted(looser, [entry("skipLibCheck")])).toStrictEqual([looser[1]]);
  });
});

describe("withConfig", () => {
  const listed = baselineOf(
    textOf(
      ["tsconfig.json", "tsconfig.test.json"],
      [entry("skipLibCheck"), entry("noEmit", "kept as written", "tsconfig.test.json")],
    ),
  );

  test("lists a configuration among the others, ordered, with one debt entry per option", () => {
    const added = withConfig(listed, "tsconfig.build.json", ["skipLibCheck", "noUnusedLocals"]);
    expect(added).toStrictEqual({
      configs: ["tsconfig.build.json", "tsconfig.json", "tsconfig.test.json"],
      entries: [
        entry("noUnusedLocals", "debt", "tsconfig.build.json"),
        entry("skipLibCheck", "debt", "tsconfig.build.json"),
        entry("skipLibCheck"),
        entry("noEmit", "kept as written", "tsconfig.test.json"),
      ],
    });
  });

  test("starts a project without a baseline, and lists a configuration without entries", () => {
    expect(withConfig(NO_BASELINE, "tsconfig.json", [])).toStrictEqual({
      configs: ["tsconfig.json"],
      entries: [],
    });
  });
});

describe("prunedBaseline", () => {
  const base = baselineOf(
    textOf(
      ["tsconfig.json", "tsconfig.test.json"],
      [
        entry("noEmit", "base reason"),
        entry("skipLibCheck", "base reason"),
        entry("skipLibCheck", "tests", "tsconfig.test.json"),
      ],
    ),
  );

  test("drops the stale options of the checked configuration only, keeping the base's reasons", () => {
    const { baseline, dropped } = prunedBaseline(base, base, {
      config: "tsconfig.json",
      stale: [{ option: "skipLibCheck" }],
    });
    expect(baseline.entries).toStrictEqual([
      entry("noEmit", "base reason"),
      entry("skipLibCheck", "tests", "tsconfig.test.json"),
    ]);
    expect(baseline.configs).toStrictEqual(["tsconfig.json", "tsconfig.test.json"]);
    expect(dropped).toStrictEqual([{ option: "skipLibCheck", reason: "base reason" }]);
  });

  test("lists the configurations ordered and each once, whatever the base's order", () => {
    const listed = ["tsconfig.test.json", "tsconfig.json", "tsconfig.test.json"];
    const unordered = baselineOf(textOf(listed, []));
    const { baseline } = prunedBaseline(unordered, unordered, {
      config: "tsconfig.json",
      stale: [],
    });
    expect(baseline.configs).toStrictEqual(["tsconfig.json", "tsconfig.test.json"]);
  });

  test("keeps only what the ceiling also holds, adding nothing of its own", () => {
    const ceiling = baselineOf(
      textOf(["tsconfig.json"], [entry("noEmit", "ceiling reason"), entry("noUnusedLocals")]),
    );
    const { baseline, dropped } = prunedBaseline(base, ceiling, {
      config: "tsconfig.json",
      stale: [],
    });
    expect(baseline).toStrictEqual({
      configs: ["tsconfig.json"],
      entries: [entry("noEmit", "base reason")],
    });
    expect(dropped).toStrictEqual([{ option: "skipLibCheck", reason: "base reason" }]);
  });
});

describe("newConfigs", () => {
  const listing = (...configs: readonly string[]): TsconfigBaseline => ({ configs, entries: [] });

  test.each([
    { name: "added", base: ["a.json"], now: ["a.json", "b.json"], expected: ["b.json"] },
    { name: "removed", base: ["a.json", "b.json"], now: ["a.json"], expected: [] },
    { name: "kept", base: ["a.json"], now: ["a.json"], expected: [] },
    { name: "empty base", base: [], now: ["b.json", "a.json"], expected: ["b.json", "a.json"] },
    { name: "empty now", base: ["a.json"], now: [], expected: [] },
  ])("$name: $expected", ({ base, now, expected }) => {
    expect(newConfigs(listing(...base), listing(...now))).toStrictEqual(expected);
  });
});
