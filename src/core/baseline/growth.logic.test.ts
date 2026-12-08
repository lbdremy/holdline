// The growth of a baseline since its base, on plain values: the table of the spec's definition and
// the property that every lowering is free.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { growthSince } from "./index.js";

/** The growth kinds and the projection `growthSince` is typed with. */
type Growth = ReturnType<typeof growthSince>[number]["growth"];
type Projection<E> = Parameters<typeof growthSince<E>>[2];

interface Row {
  readonly key: string;
  readonly count: number;
  readonly reason: string;
}

const project: Projection<Row> = {
  key: ({ key }) => key,
  reason: ({ reason }) => reason,
  count: ({ count }) => count,
};

const row = (key: string, count: number, reason: string): Row => ({ key, count, reason });

const growthOf = (base: readonly Row[], now: readonly Row[]): readonly [string, Growth, number][] =>
  growthSince(base, now, project).map((item) => [item.entry.key, item.growth, item.base]);

describe("growthSince lists, for one key", () => {
  const COUNTS = [
    { name: "absent", base: null },
    { name: "lower", base: 1 },
    { name: "equal", base: 2 },
    { name: "higher", base: 3 },
  ];
  const REASONS = ["debt", "kept"];

  /** The base's baseline: the key with count `base` and reason `was`, or nothing. */
  const heldBy = (base: number | null, was: string): readonly Row[] =>
    base === null ? [] : [row("k", base, was)];

  /** What the spec's definition lists for a key of count 2 now, the base's count `base` (none when
   *  absent) and its reason `was`, the reason now `is`. */
  function expectedFor(
    base: number | null,
    was: string,
    is: string,
  ): readonly [string, Growth, number][] {
    if (base === null) {
      return [["k", "new-entry", 0]];
    }
    const higher: [string, Growth, number][] = base < 2 ? [["k", "higher-count", base]] : [];
    const relabelled: [string, Growth, number][] =
      was === "debt" && is !== "debt" ? [["k", "debt-relabelled", base]] : [];
    return [...higher, ...relabelled];
  }

  // Now: count 2. The base holds the count above, or none; the reason is debt or an exception, at
  // the base and now.
  test.each(
    COUNTS.flatMap(({ name, base }) =>
      REASONS.flatMap((was) =>
        REASONS.map((is) => ({
          name,
          was,
          is,
          before: heldBy(base, was),
          expected: expectedFor(base, was, is),
        })),
      ),
    ),
  )("a base count $name, reason $was → $is", ({ before, is, expected }) => {
    expect(growthOf(before, [row("k", 2, is)])).toStrictEqual(expected);
  });
});

describe("growthSince", () => {
  test("lists a count raised and debt relabelled at once as higher-count, then debt-relabelled", () => {
    expect(growthOf([row("k", 1, "debt")], [row("k", 2, "kept")])).toStrictEqual([
      ["k", "higher-count", 1],
      ["k", "debt-relabelled", 1],
    ]);
  });

  test("lists the growth in the order of the working copy", () => {
    const base = [row("a", 1, "debt"), row("b", 1, "kept")];
    const now = [row("z", 1, "debt"), row("b", 2, "kept"), row("a", 1, "why")];
    expect(growthOf(base, now)).toStrictEqual([
      ["z", "new-entry", 0],
      ["b", "higher-count", 1],
      ["a", "debt-relabelled", 1],
    ]);
  });

  test("lists every entry as new when the base holds none", () => {
    expect(growthOf([], [row("a", 1, "debt"), row("b", 3, "why")])).toStrictEqual([
      ["a", "new-entry", 0],
      ["b", "new-entry", 0],
    ]);
  });

  test("reads the count of a tool without one as 1", () => {
    const countless: Projection<{ key: string; reason: string }> = {
      key: ({ key }) => key,
      reason: ({ reason }) => reason,
      count: () => 1,
    };
    const grown = growthSince(
      [{ key: "a", reason: "debt" }],
      [
        { key: "a", reason: "why" },
        { key: "b", reason: "debt" },
      ],
      countless,
    );
    expect(grown.map(({ entry, growth, base }) => [entry.key, growth, base])).toStrictEqual([
      ["a", "debt-relabelled", 1],
      ["b", "new-entry", 0],
    ]);
  });
});

/** What a base entry becomes when the working copy lowers it: gone, a lower count, debt, or an
 *  exception reworded (debt staying debt). */
const LOWERINGS: readonly ((base: Row) => readonly Row[])[] = [
  (): readonly Row[] => [],
  (base): readonly Row[] => [{ ...base, count: base.count - 1 }],
  (base): readonly Row[] => [{ ...base, reason: "debt" }],
  (base): readonly Row[] => [
    { ...base, reason: base.reason === "debt" ? "debt" : `${base.reason}, reworded` },
  ],
];

test("no lowering of a baseline is growth", () => {
  const entries = fc.uniqueArray(
    fc.record({
      row: fc.record({
        key: fc.string({ minLength: 1, maxLength: 4 }),
        count: fc.integer({ min: 1, max: 5 }),
        reason: fc.constantFrom("debt", "kept", "on purpose"),
      }),
      lower: fc.constantFrom(...LOWERINGS),
    }),
    { selector: ({ row: { key } }) => key, maxLength: 8 },
  );
  fc.assert(
    fc.property(entries, (held) => {
      const base = held.map(({ row: kept }) => kept);
      const now = held.flatMap(({ row: kept, lower }) => lower(kept));
      expect(growthSince(base, now, project)).toStrictEqual([]);
    }),
    { seed: 20_261_208 },
  );
});
