// Knip's findings as the baseline names them: by file, issue type and name, never by a line, and
// ordered by those three, each compared by code point, so the file is written in the same order on
// every machine. Several reports (Knip's default run and its production run) are merged into one,
// each finding, hint and reported type once.
//
// Ported from phax's scripts/knipBaseline.ts at a5bbcf4: the key (`keyOf`), the order (`byPlace`),
// the merge (`mergeReports`) and the first baseline (`initialBaseline`).
import type { KnipReport } from "../../contracts/knipReport.js";
import { DEBT } from "../baseline/index.js";

/** What names a finding or an entry: there is at most one entry per file, issue type and name. */
interface Key {
  readonly file: string;
  readonly type: string;
  readonly name: string;
}

/** An accepted finding, and why it stays. */
interface Entry extends Key {
  readonly reason: string;
}

type Hint = KnipReport["hints"][number];

/** The code points of `text`, in order. */
const pointsOf = (text: string): readonly number[] =>
  Array.from(text, (character) => character.codePointAt(0) ?? 0);

/** Two strings compared by their code points, not by locale nor by UTF-16 unit. */
function byCodePoint(left: string, right: string): number {
  const [leftPoints, rightPoints] = [pointsOf(left), pointsOf(right)];
  const differs = leftPoints.findIndex((point, index) => point !== rightPoints[index]);
  if (differs === -1) {
    return leftPoints.length - rightPoints.length;
  }
  return (leftPoints[differs] ?? 0) - (rightPoints[differs] ?? -1);
}

/** Which of two lists of parts comes first, part by part. */
function byParts(left: readonly string[], right: readonly string[]): number {
  for (const [index, part] of left.entries()) {
    const order = byCodePoint(part, right[index] ?? "");
    if (order !== 0) {
      return order;
    }
  }
  return 0;
}

/** Each value of `values` once, by its parts, ordered by them. */
function uniqueBy<T>(values: Iterable<T>, partsOf: (value: T) => readonly string[]): readonly T[] {
  const byText = new Map<string, T>();
  for (const value of values) {
    byText.set(partsOf(value).join("\u0000"), value);
  }
  return [...byText.values()].toSorted((a, b) => byParts(partsOf(a), partsOf(b)));
}

/** The reports as one: each finding and each hint once however many reports hold it, and a type
 *  reported when any report reports it, each list ordered. */
export function merged(reports: readonly KnipReport[]): KnipReport {
  return {
    reported: uniqueBy(
      reports.flatMap(({ reported }) => reported),
      (type) => [type],
    ),
    findings: uniqueBy(
      reports.flatMap(({ findings }) => findings),
      ({ file, type, name }) => [file, type, name],
    ),
    hints: uniqueBy<Hint>(
      reports.flatMap(({ hints }) => hints),
      ({ type, identifier }) => [type, identifier],
    ),
  };
}

/** The first baseline: one entry per finding, each once, with the reason `debt`, ordered. */
export const initialEntries = (findings: readonly Key[]): readonly Entry[] =>
  uniqueBy(
    findings.map(({ file, type, name }) => ({ file, type, name, reason: DEBT })),
    ({ file, type, name }) => [file, type, name],
  );
