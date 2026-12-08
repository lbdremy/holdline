// What `prune` writes: the base's entries that HEAD also holds, with the base's reasons, without
// the stale ones. It never adds an entry: what HEAD holds and the base does not is not here, and a
// finding no entry holds is `check`'s to report.
import type { KnipReport } from "../../contracts/knipReport.js";
import { keyOf } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";
import { compare } from "./compare.logic.js";
import { byPlace } from "./findings.logic.js";

/** The entries to write, and the stale ones dropped, each ordered by code point. */
interface Pruned {
  readonly entries: readonly KnipEntry[];
  readonly dropped: readonly KnipEntry[];
}

/** The base's entries HEAD also holds (by file, type and name) that a finding of a reported type
 *  still matches, and the stale ones, which are dropped. */
export function pruned(
  baseEntries: readonly KnipEntry[],
  headEntries: readonly KnipEntry[],
  merged: Pick<KnipReport, "reported" | "findings">,
): Pruned {
  const held = new Set(headEntries.map((item) => keyOf(item)));
  const capped = baseEntries.filter((item) => held.has(keyOf(item)));
  const dropped = compare(merged, capped).stale;
  const gone = new Set(dropped.map((item) => keyOf(item)));
  return {
    entries: capped.filter((item) => !gone.has(keyOf(item))).toSorted(byPlace),
    dropped,
  };
}
