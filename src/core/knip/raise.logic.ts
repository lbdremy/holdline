// What `raise` makes of HEAD's entries and the reports: every finding no entry holds is added, with
// one reason; no entry is dropped or relabelled; and the entries no finding matches are kept and
// named.
import type { KnipReport } from "../../contracts/knipReport.js";
import type { KnipEntry } from "./baseline.logic.js";
import { compare } from "./compare.logic.js";
import { byPlace } from "./findings.logic.js";

/** A raised baseline: its entries and what changed, each list ordered by code point. */
interface Raised {
  /** Every entry given and the added ones. */
  readonly entries: readonly KnipEntry[];
  /** The findings no entry held, as entries. */
  readonly added: readonly KnipEntry[];
  /** Entries kept though no finding matches them. */
  readonly gone: readonly KnipEntry[];
}

/** Raises `entries` to the findings of `merged`, each added entry with `reason`. */
export function raised(
  entries: readonly KnipEntry[],
  merged: Pick<KnipReport, "reported" | "findings">,
  reason: string,
): Raised {
  const { past, stale } = compare(merged, entries);
  const added = past.map(({ file, type, name }) => ({ file, type, name, reason }));
  return { entries: [...entries, ...added].toSorted(byPlace), added, gone: stale };
}
