// The lowering of a baseline to the found counts, on plain values.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { cappedBy, prune } from "./index.js";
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

const change = (file: string, baseline: number, had: number): object => ({
  file,
  rule: "r",
  kind: "diagnostic",
  baseline,
  found: had,
});

const keyOf = (item: { readonly file: string; readonly kind: Kind }): string =>
  `${item.file} ${item.kind}`;

const key = {
  file: fc.constantFrom("a", "b", "c", "d"),
  rule: fc.constant("r"),
  kind: fc.constantFrom<Kind>("diagnostic", "line"),
  count: fc.integer({ min: 1, max: 5 }),
};

describe("prune", () => {
  test("lowers an entry above the code, drops one at 0, and keeps every reason", () => {
    expect(prune([found("a", 1)], [entry("b", 2), entry("a", 3, "why")])).toStrictEqual({
      entries: [entry("a", 1, "why")],
      lowered: [change("a", 3, 1)],
      dropped: [change("b", 2, 0)],
    });
  });

  test("keeps an entry that is not stale, and adds or raises nothing", () => {
    const entries = [entry("a", 1, " "), entry("c", 2)];
    const had = [found("a", 3), found("b", 1), found("c", 2), found("c", 5, "line")];
    expect(prune(had, entries)).toStrictEqual({ entries, lowered: [], dropped: [] });
  });

  test("orders the entries by file, rule and kind", () => {
    const had = [found("a", 1), found("b", 1)];
    const { entries } = prune(had, [entry("b", 1), entry("a", 1)]);
    expect(entries.map(({ file }) => file)).toStrictEqual(["a", "b"]);
  });

  test("never holds a key absent from the base, nor a count above the base's or below 1", () => {
    const base = fc.uniqueArray(fc.record({ ...key, reason: fc.string() }), { selector: keyOf });
    const had = fc.uniqueArray(fc.record({ ...key, reasons: fc.constant([]) }), {
      selector: keyOf,
    });
    fc.assert(
      fc.property(had, base, (counts, entries) => {
        const accepted = new Map(entries.map((item) => [keyOf(item), item]));
        for (const kept of prune(counts, entries).entries) {
          const before = accepted.get(keyOf(kept));
          expect(before).toBeDefined();
          expect(kept.reason).toBe(before?.reason);
          expect(kept.count).toBeGreaterThanOrEqual(1);
          // NaN, so a failure, when the base has no such entry.
          expect(kept.count).toBeLessThanOrEqual(Number(before?.count));
        }
      }),
      { seed: 20_261_204 },
    );
  });
});

describe("cappedBy", () => {
  test("caps each count by the entry's, and counts 0 where there is none", () => {
    const had = [found("a", 3), found("b", 1), found("c", 2)];
    expect(cappedBy(had, [entry("a", 2), entry("c", 5)])).toStrictEqual([
      found("a", 2),
      found("b", 0),
      found("c", 2),
    ]);
  });

  test("lowering a base to counts capped by a second baseline never goes past either", () => {
    const entries = fc.uniqueArray(fc.record({ ...key, reason: fc.string() }), {
      selector: keyOf,
    });
    const had = fc.uniqueArray(fc.record({ ...key, reasons: fc.constant([]) }), {
      selector: keyOf,
    });
    fc.assert(
      fc.property(had, entries, entries, (counts, base, head) => {
        const capped = new Map(head.map((item) => [keyOf(item), item.count]));
        for (const kept of prune(cappedBy(counts, head), base).entries) {
          // NaN, so a failure, when the second baseline has no such entry.
          expect(kept.count).toBeLessThanOrEqual(Number(capped.get(keyOf(kept))));
        }
      }),
      { seed: 20_261_204 },
    );
  });
});
