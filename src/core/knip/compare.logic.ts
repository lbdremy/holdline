// What the reports find, compared with the entries of the baseline: ported from phax's `compare`
// (scripts/knipBaseline.ts at a5bbcf4), with its one change, that an entry is stale only when its
// issue type is reported, so a type no report covers is never read as dead code removed.
import type { KnipReport } from "../../contracts/knipReport.js";
import { isUnreasoned } from "../baseline/index.js";
import { keyOf } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";

type Finding = KnipReport["findings"][number];

type Place = Pick<Finding, "file" | "type" | "name">;

/** What a comparison lists, each list ordered by file, type and name, by code point. */
interface Comparison {
  /** Findings no entry holds. */
  readonly past: readonly Finding[];
  /** Entries of a reported type no finding matches. */
  readonly stale: readonly KnipEntry[];
  /** Entries whose reason is empty or only whitespace. */
  readonly unreasoned: readonly KnipEntry[];
}

/** The code points of `text`, in order. */
const pointsOf = (text: string): readonly number[] =>
  Array.from(text, (character) => character.codePointAt(0) ?? 0);

/** Two strings compared by code point, not by locale nor by UTF-16 unit. */
function byCodePoint(left: string, right: string): number {
  const [leftPoints, rightPoints] = [pointsOf(left), pointsOf(right)];
  const differs = leftPoints.findIndex((point, index) => point !== rightPoints[index]);
  if (differs === -1) {
    return leftPoints.length - rightPoints.length;
  }
  return (leftPoints[differs] ?? 0) - (rightPoints[differs] ?? -1);
}

/** Two findings or entries in the order of a comparison: by file, type and name. */
export const byPlace = (left: Place, right: Place): number =>
  byCodePoint(left.file, right.file) ||
  byCodePoint(left.type, right.type) ||
  byCodePoint(left.name, right.name);

/** The report's findings held against `entries`. */
export function compare(
  report: Pick<KnipReport, "reported" | "findings">,
  entries: readonly KnipEntry[],
): Comparison {
  const found = new Set(report.findings.map((item) => keyOf(item)));
  const accepted = new Set(entries.map((item) => keyOf(item)));
  const reported = new Set(report.reported);
  return {
    past: report.findings.filter((item) => !accepted.has(keyOf(item))).toSorted(byPlace),
    stale: entries
      .filter((item) => reported.has(item.type) && !found.has(keyOf(item)))
      .toSorted(byPlace),
    unreasoned: entries.filter(({ reason }) => isUnreasoned(reason)).toSorted(byPlace),
  };
}
