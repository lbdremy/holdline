// knip-baseline.json's entries as the commands read them: refused when the text cannot be read or
// holds two entries for a file, issue type and name; the size an answer reports of them; and the
// guard that refuses an entry whose issue type no report reports. An entry is keyed by file, issue
// type and name and has no count, so its comparison is the knip module's own (compare.logic.ts).
import { holdline } from "../../contracts/holdline.js";
import { DEBT } from "../baseline/index.js";
import type { Refusal } from "./answer.logic.js";

/** An accepted finding: its file, its issue type, its name, and why it stays. */
export interface KnipEntry {
  readonly file: string;
  readonly type: string;
  readonly name: string;
  readonly reason: string;
}

/** The baseline's entries, or why a command cannot start from them. */
type BaselineRead =
  | { readonly ok: true; readonly entries: readonly KnipEntry[] }
  | { readonly ok: false; readonly refusal: Refusal };

/** The refusal of a baseline a command cannot start from. */
const refuseBaseline = (reason: Refusal["reason"], message: string): BaselineRead => ({
  ok: false,
  refusal: { reason, message },
});

/** `entry` under the path `to`: its file, and its name too when the name is the file's own path (a
 *  `files` entry names the file it reports). */
export const movedTo = (entry: KnipEntry, to: string): KnipEntry => ({
  ...entry,
  file: to,
  name: entry.name === entry.file ? to : entry.name,
});

/** What names an entry or a finding, as one text. */
export const keyOf = ({
  file,
  type,
  name,
}: {
  readonly file: string;
  readonly type: string;
  readonly name: string;
}): string => `${file}\u0000${type}\u0000${name}`;

/** The entries that repeat an earlier one's file, type and name, each key once. */
function repeated(entries: readonly KnipEntry[]): readonly KnipEntry[] {
  const met = new Set<string>();
  const twice = new Map<string, KnipEntry>();
  for (const item of entries) {
    const key = keyOf(item);
    if (met.has(key)) {
      twice.set(key, item);
    }
    met.add(key);
  }
  return [...twice.values()];
}

/** Reads a baseline's text, refusing one that cannot be read or that holds two entries for a file,
 *  issue type and name; `named` is how the refusal names it. */
export function entriesOf(text: string, named: string): BaselineRead {
  const read = holdline.parse["knip-baseline"](text);
  if (!read.ok) {
    const { failure } = read;
    const at = failure.kind === "invalid" && failure.path !== "" ? ` at ${failure.path}` : "";
    return refuseBaseline(
      "baseline-unreadable",
      `${named} cannot be read (${failure.kind}${at}): ${failure.message}`,
    );
  }
  const { entries } = read.value;
  const twice = repeated(entries);
  if (twice.length > 0) {
    const keys = twice.map(({ file, type, name }) => `${file} ${type} ${name}`).join(", ");
    return refuseBaseline(
      "duplicate-entries",
      `${named} holds more than one entry for ${keys}: keep one entry per file, issue type and name.`,
    );
  }
  return { ok: true, entries };
}

/** What an answer says of the baseline it read: its entries and how many of them carry `debt`. */
export const sizeOf = (
  entries: readonly KnipEntry[],
): { readonly entries: number; readonly debt: number } => ({
  entries: entries.length,
  debt: entries.filter(({ reason }) => reason === DEBT).length,
});

/** Two strings in plain order. */
const byText = (left: string, right: string): number => {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
};

/** The refusal of entries whose issue type no report reports: their findings cannot be told from
 *  dead code removed. `null` when every entry's type is reported. */
export function uncovered(
  entries: readonly KnipEntry[],
  reported: readonly string[],
  named: string,
): Refusal | null {
  const known = new Set(reported);
  const counts = new Map<string, number>();
  for (const { type } of entries) {
    if (!known.has(type)) {
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
  }
  if (counts.size === 0) {
    return null;
  }
  const sentences = [...counts.entries()]
    .toSorted(([left], [right]) => byText(left, right))
    .map(
      ([type, count]) =>
        `${named} holds ${String(count)} ${type} ${count === 1 ? "entry" : "entries"}, and no report given reports ${type}.`,
    );
  return {
    reason: "uncovered-type",
    message: `${sentences.join(" ")} Give the default run's report too.`,
  };
}
