// The lowering of a baseline to what the code has, whatever the tool: every entry above its found
// count is brought down to it, and dropped when that is 0. An entry is never added or raised, and
// every reason is kept. Ported from phax's `prune` (scripts/lintBaseline.ts at a5bbcf4). The counts
// found may first be capped by another baseline, so that the result never goes past it either.
import { compare } from "./compare.logic.js";
import { ordered, textOf } from "./entries.logic.js";
import type { Entry, Found } from "./entries.logic.js";

/** An entry the lowering changed: its count before, and the count found. */
type Change<K extends string> = ReturnType<typeof compare<K>>["stale"][number];

/** A lowered baseline: its entries, and what changed, each list ordered by file, rule and kind. */
interface Pruned<K extends string> {
  /** The entries left, ordered. */
  readonly entries: readonly Entry<K>[];
  /** Entries whose count came down, still above 0. */
  readonly lowered: readonly Change<K>[];
  /** Entries gone: the code has none of what they accepted. */
  readonly dropped: readonly Change<K>[];
}

/** Lowers `entries`, one per file, rule and kind, to the counts found in the code. */
export function prune<K extends string>(
  found: readonly Found<K>[],
  entries: readonly Entry<K>[],
): Pruned<K> {
  const { stale } = compare(found, entries);
  const lowerTo = new Map(stale.map((item) => [textOf(item), item.found]));
  const kept = entries.map(({ file, rule, kind, count, reason }) => ({
    file,
    rule,
    kind,
    count: lowerTo.get(textOf({ file, rule, kind })) ?? count,
    reason,
  }));
  return {
    entries: ordered(kept.filter(({ count }) => count > 0)),
    lowered: stale.filter((item) => item.found > 0),
    dropped: stale.filter((item) => item.found === 0),
  };
}

/** The counts `found`, each capped by the count `entries` accept for its file, rule and kind, and
 *  0 where they have no entry: lowering a baseline to them never leaves it above `entries`. */
export function cappedBy<K extends string>(
  found: readonly Found<K>[],
  entries: readonly Entry<K>[],
): readonly Found<K>[] {
  const accepted = new Map(entries.map((entry) => [textOf(entry), entry.count]));
  return found.map((item) => ({
    ...item,
    count: Math.min(item.count, accepted.get(textOf(item)) ?? 0),
  }));
}
