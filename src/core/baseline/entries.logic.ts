// A baseline's entries, whatever the tool: each named by a file, a rule and a kind, the kind a string
// each tool chooses. The code's occurrences are counted per file, rule and kind, never by line, and
// the first baseline is one entry per count above 0.

/** What an entry is named by: there is at most one entry per file, rule and kind. */
export interface Key<K extends string> {
  readonly file: string;
  readonly rule: string;
  readonly kind: K;
}

/** One place the code has what an entry accepts. `reason` is the one the code gives beside it (a
 *  directive's text after ` -- `), empty when it gives none. */
export interface Occurrence<K extends string> extends Key<K> {
  readonly reason: string;
}

/** How many occurrences the code has of a file, a rule and a kind, and the reasons they give, each
 *  once, in the order met. */
export interface Found<K extends string> extends Key<K> {
  readonly count: number;
  readonly reasons: readonly string[];
}

/** An accepted exception: how many the code may have, and why they stay. */
export interface Entry<K extends string> extends Key<K> {
  readonly count: number;
  readonly reason: string;
}

/** The reason of an exception accepted as debt, to be paid by a clean-up. */
export const DEBT = "debt";

/** Whether a reason says nothing: empty or only whitespace. An entry with such a reason fails. */
export const isUnreasoned = (reason: string): boolean => reason.trim() === "";

/** The text two keys share when they name the same file, rule and kind. */
export const textOf = (key: Key<string>): string => `${key.file}\u0000${key.rule}\u0000${key.kind}`;

/** Which of two keys comes first: by file, then rule, then kind, each compared as plain strings,
 *  so that the order is the same on every machine. */
function byKey(a: Key<string>, b: Key<string>): number {
  for (const field of ["file", "rule", "kind"] as const) {
    if (a[field] !== b[field]) {
      return a[field] < b[field] ? -1 : 1;
    }
  }
  return 0;
}

/** `items` ordered by file, rule and kind. */
export function ordered<T extends Key<string>>(items: readonly T[]): readonly T[] {
  return items.toSorted(byKey);
}

/** The files, rules and kinds more than one entry names, each once, ordered. */
export function repeatedKeys<K extends string>(entries: readonly Key<K>[]): readonly Key<K>[] {
  const met = new Set<string>();
  const repeated = new Map<string, Key<K>>();
  for (const { file, rule, kind } of entries) {
    const text = textOf({ file, rule, kind });
    if (met.has(text)) {
      repeated.set(text, { file, rule, kind });
    }
    met.add(text);
  }
  return ordered([...repeated.values()]);
}

/** The counts of `occurrences`, one per file, rule and kind, ordered. */
export function foundCounts<K extends string>(
  occurrences: readonly Occurrence<K>[],
): readonly Found<K>[] {
  const counted = new Map<string, { key: Key<K>; count: number; reasons: Set<string> }>();
  for (const { file, rule, kind, reason } of occurrences) {
    const text = textOf({ file, rule, kind });
    const met = counted.get(text) ?? { key: { file, rule, kind }, count: 0, reasons: new Set() };
    met.count += 1;
    if (reason !== "") {
      met.reasons.add(reason);
    }
    counted.set(text, met);
  }
  return ordered(
    [...counted.values()].map(({ key: { file, rule, kind }, count, reasons }) => ({
      file,
      rule,
      kind,
      count,
      reasons: [...reasons],
    })),
  );
}

/** The reason a first entry takes for what the code has: the reasons the code gives beside it,
 *  joined by `; `, or `debt` when it gives none. */
export const initialReason = ({ reasons }: Pick<Found<string>, "reasons">): string =>
  reasons.length > 0 ? reasons.join("; ") : DEBT;

/** The first baseline: one entry per count above 0, with that count and its initial reason. */
export function initialEntries<K extends string>(found: readonly Found<K>[]): readonly Entry<K>[] {
  return ordered(
    found
      .filter(({ count }) => count > 0)
      .map(({ file, rule, kind, count, reasons }) => ({
        file,
        rule,
        kind,
        count,
        reason: initialReason({ reasons }),
      })),
  );
}
