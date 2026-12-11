// The raising of a baseline to what the code has, whatever the tool: every count found past its
// entry is accepted, as an added entry where the baseline has none, or by raising the entry's count
// to the one found. An entry is never lowered, dropped or relabelled, and every reason is kept; the
// entries the code no longer has are kept and named. Then what a raise does to the working copy of
// the file, whatever its entries: leave it, write over it, or refuse it.
import { compare } from "./compare.logic.js";
import { ordered, textOf } from "./entries.logic.js";
import type { Entry, Found, Key } from "./entries.logic.js";

/** A file, a rule and a kind, with its entry's count (0 for an added one) and the count found. */
interface Counted<K extends string> extends Key<K> {
  readonly baseline: number;
  readonly found: number;
}

/** A raised baseline: its entries, and what changed, each list ordered by file, rule and kind. */
interface Raised<K extends string> {
  /** Every entry given, its count raised to the one found when that is higher, and the added
   *  entries, ordered. */
  readonly entries: readonly Entry<K>[];
  /** Entries added: the baseline had none for what the code has. */
  readonly added: readonly Counted<K>[];
  /** Entries whose count went up to the one found. */
  readonly raised: readonly Counted<K>[];
  /** Entries kept though the code has none of what they accept. */
  readonly gone: readonly Counted<K>[];
}

/** Raises `entries`, one per file, rule and kind, to the counts found in the code; an added entry
 *  takes `reasonOf` what was found. An entry found fewer times, but not 0, is left as it is. */
export function raiseCounted<K extends string>(
  found: readonly Found<K>[],
  entries: readonly Entry<K>[],
  reasonOf: (found: Found<K>) => string,
): Raised<K> {
  const { past, stale } = compare(found, entries);
  const held = new Set(entries.map((entry) => textOf(entry)));
  const raiseTo = new Map(past.map((item) => [textOf(item), item.found]));
  const kept = entries.map(({ file, rule, kind, count, reason }) => ({
    file,
    rule,
    kind,
    count: raiseTo.get(textOf({ file, rule, kind })) ?? count,
    reason,
  }));
  const fresh = found.filter((item) => item.count > 0 && !held.has(textOf(item)));
  const added = fresh.map(({ file, rule, kind, count }) => ({
    file,
    rule,
    kind,
    baseline: 0,
    found: count,
  }));
  const addedEntries = fresh.map((item) => ({
    file: item.file,
    rule: item.rule,
    kind: item.kind,
    count: item.count,
    reason: reasonOf(item),
  }));
  return {
    entries: ordered([...kept, ...addedEntries]),
    added: ordered(added),
    raised: past.filter((item) => held.has(textOf(item))),
    gone: stale.filter((item) => item.found === 0),
  };
}

/** What a raise does to the working copy of the file: it already holds the raise, and is left as
 *  it is; it holds HEAD's entries, and the raise is written over it; or it holds anything else,
 *  and the raise is refused. */
export type WorkingCopy = "as-raised" | "as-head" | "modified";

/** The texts of `entries`, as a multiset: each text and how many entries have it. */
function multisetOf<E>(
  entries: readonly E[],
  textOfEntry: (entry: E) => string,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const text = textOfEntry(entry);
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return counts;
}

/** Whether two multisets hold the same texts, each as many times. */
const sameMultiset = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): boolean =>
  a.size === b.size && [...a].every(([text, count]) => b.get(text) === count);

/** What the working copy's entries are to the raise: the raised entries, in any order, first;
 *  then HEAD's; anything else, or no entries read (`null`: the file is absent, cannot be read or
 *  holds two entries for one key), is modified. `entryText` is an entry's text, everything
 *  compared of it. */
export function workingCopyOf<E>(
  {
    working,
    head,
    raised,
  }: Readonly<{ working: readonly E[] | null; head: readonly E[]; raised: readonly E[] }>,
  entryText: (entry: E) => string,
): WorkingCopy {
  if (working === null) {
    return "modified";
  }
  const copy = multisetOf(working, entryText);
  if (sameMultiset(copy, multisetOf(raised, entryText))) {
    return "as-raised";
  }
  return sameMultiset(copy, multisetOf(head, entryText)) ? "as-head" : "modified";
}
