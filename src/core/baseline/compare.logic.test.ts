// The comparison of found counts with a baseline's entries, on plain values.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { compare } from "./index.js";
import type { Entry, Found } from "./index.js";

type Kind = "diagnostic" | "line";

const found = (file: string, count: number, kind: Kind = "diagnostic"): Found<Kind> => ({
  file,
  rule: "r",
  kind,
  count,
  reasons: [],
});

const entry = (file: string, count: number, reason = "debt"): Entry<Kind> => ({
  file,
  rule: "r",
  kind: "diagnostic",
  count,
  reason,
});

const item = (
  file: string,
  [baseline, had]: readonly [number, number],
  kind: Kind = "diagnostic",
): object => ({ file, rule: "r", kind, baseline, found: had });

describe("compare", () => {
  test("passes a count equal to its entry's", () => {
    expect(compare([found("a", 2)], [entry("a", 2)])).toStrictEqual({
      past: [],
      stale: [],
      unreasoned: [],
    });
  });

  test("lists a count above its entry's, a missing entry counting as 0", () => {
    const compared = compare([found("b", 1, "line"), found("a", 3)], [entry("a", 2)]);
    expect(compared.past).toStrictEqual([item("a", [2, 3]), item("b", [0, 1], "line")]);
    expect(compared.stale).toStrictEqual([]);
  });

  test("lists an entry above what the code has, ordered", () => {
    const compared = compare([found("b", 1)], [entry("b", 2), entry("a", 1)]);
    expect(compared.stale).toStrictEqual([item("a", [1, 0]), item("b", [2, 1])]);
    expect(compared.past).toStrictEqual([]);
  });

  test.each([
    { reason: "", unreasoned: 1 },
    { reason: "  \t\n", unreasoned: 1 },
    { reason: "why", unreasoned: 0 },
  ])("counts the reason $reason as missing $unreasoned time(s)", ({ reason, unreasoned }) => {
    expect(compare([found("a", 1)], [entry("a", 1, reason)]).unreasoned).toHaveLength(unreasoned);
  });

  test("does not depend on the order of the counts or the entries", () => {
    const counts = [found("a", 3), found("b", 1, "line"), found("c", 1)];
    const entries = [entry("a", 1), entry("c", 2, " "), entry("d", 1, "")];
    const expected = compare(counts, entries);
    const shuffled = <T>(items: readonly T[]): fc.Arbitrary<T[]> =>
      fc.shuffledSubarray([...items], { minLength: items.length });
    fc.assert(
      fc.property(shuffled(counts), shuffled(entries), (someCounts, someEntries) => {
        expect(compare(someCounts, someEntries)).toStrictEqual(expected);
      }),
      { seed: 20_261_204 },
    );
  });
});
