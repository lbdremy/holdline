// What a baseline holds beyond the one committed at the base: its growth. A new entry, a higher
// count and debt relabelled as an exception are growth; every lowering (an entry removed, a count
// lowered, a reason that became `debt`, one exception reworded as another) is free. The comparison
// is pure and holds for every tool: each projects its entries to a key, a reason and a count.
import { DEBT } from "./entries.logic.js";

/** The way an entry grew: its key is new, its count is higher, or its reason was `debt` and is
 *  not any more. */
type Growth = "new-entry" | "higher-count" | "debt-relabelled";

/** What the comparison reads of an entry of any tool. A tool whose entries carry no count gives 1. */
interface Projection<E> {
  /** The text two entries share when they name the same thing. */
  readonly key: (entry: E) => string;
  readonly reason: (entry: E) => string;
  readonly count: (entry: E) => number;
}

/** One way an entry grew: the entry of the working copy, how, and the count the base held for its
 *  key (0 when the key is new). */
interface Grown<E> {
  readonly entry: E;
  readonly growth: Growth;
  readonly base: number;
}

/** What the comparison reads of an entry of a tool that holds no count. */
interface UncountedProjection<E> {
  readonly key: (entry: E) => string;
  readonly reason: (entry: E) => string;
}

/** The growth of an entry that holds no count: only a new key and relabelled debt. */
type UncountedGrowth = "new-entry" | "debt-relabelled";

/** An entry of the working copy and the way it grew. */
interface UncountedGrown<E> {
  readonly entry: E;
  readonly growth: UncountedGrowth;
}

/** The growth of `now` since `base` for entries that hold no count, in the order of `now`'s
 *  entries: a key the base does not hold is new, and a key whose reason was `debt` and is not any
 *  more is relabelled. */
export function uncountedGrowthSince<E>(
  base: readonly E[],
  now: readonly E[],
  project: UncountedProjection<E>,
): readonly UncountedGrown<E>[] {
  const held = new Map(base.map((entry) => [project.key(entry), entry]));
  return now.flatMap((entry): readonly UncountedGrown<E>[] => {
    const before = held.get(project.key(entry));
    if (before === undefined) {
      return [{ entry, growth: "new-entry" }];
    }
    return project.reason(before) === DEBT && project.reason(entry) !== DEBT
      ? [{ entry, growth: "debt-relabelled" }]
      : [];
  });
}

/** The growth of `now` since `base`, in the order of `now`'s entries. An entry that grew in two
 *  ways is listed once per way, `higher-count` first. A new entry is never also relabelled debt. */
export function growthSince<E>(
  base: readonly E[],
  now: readonly E[],
  project: Projection<E>,
): readonly Grown<E>[] {
  const held = new Map(base.map((entry) => [project.key(entry), project.count(entry)]));
  const relabelled = new Set(
    uncountedGrowthSince(base, now, project)
      .filter(({ growth }) => growth === "debt-relabelled")
      .map(({ entry }) => entry),
  );
  return now.flatMap((entry): readonly Grown<E>[] => {
    const was = held.get(project.key(entry));
    if (was === undefined) {
      return [{ entry, growth: "new-entry", base: 0 }];
    }
    const grown: Grown<E>[] = [];
    if (project.count(entry) > was) {
      grown.push({ entry, growth: "higher-count", base: was });
    }
    if (relabelled.has(entry)) {
      grown.push({ entry, growth: "debt-relabelled", base: was });
    }
    return grown;
  });
}
