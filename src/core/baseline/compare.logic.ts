// The comparison of what the code has with what a baseline accepts, whatever the tool: per file,
// rule and kind, the counts past their entry, the entries above what the code has, and the entries
// without a reason. Ported from phax's `compare` (scripts/lintBaseline.ts at a5bbcf4).
import { isUnreasoned, ordered, textOf } from "./entries.logic.js";
import type { Entry, Found, Key } from "./entries.logic.js";

/** A file, a rule and a kind, with its entry's count (0 without one) and the count found. */
interface Counted<K extends string> extends Key<K> {
  readonly baseline: number;
  readonly found: number;
}

/** What fails a comparison, each list ordered by file, rule and kind. */
interface Comparison<K extends string> {
  /** Counts found above their entry's. */
  readonly past: readonly Counted<K>[];
  /** Entries whose count is above the one found. */
  readonly stale: readonly Counted<K>[];
  /** Entries whose reason is empty or only whitespace. */
  readonly unreasoned: readonly Key<K>[];
}

/** The count each file, rule and kind of `items` holds. */
const countsOf = (
  items: readonly (Key<string> & { readonly count: number })[],
): ReadonlyMap<string, number> => new Map(items.map((item) => [textOf(item), item.count]));

/** Compares the counts found in the code with the baseline's entries, one per file, rule and kind. */
export function compare<K extends string>(
  found: readonly Found<K>[],
  entries: readonly Entry<K>[],
): Comparison<K> {
  const accepted = countsOf(entries);
  const had = countsOf(found);
  const past = found.map(({ file, rule, kind, count }) => ({
    file,
    rule,
    kind,
    baseline: accepted.get(textOf({ file, rule, kind })) ?? 0,
    found: count,
  }));
  const stale = entries.map(({ file, rule, kind, count }) => ({
    file,
    rule,
    kind,
    baseline: count,
    found: had.get(textOf({ file, rule, kind })) ?? 0,
  }));
  return {
    past: ordered(past.filter((item) => item.found > item.baseline)),
    stale: ordered(stale.filter((item) => item.found < item.baseline)),
    unreasoned: ordered(
      entries
        .filter(({ reason }) => isUnreasoned(reason))
        .map(({ file, rule, kind }) => ({ file, rule, kind })),
    ),
  };
}
