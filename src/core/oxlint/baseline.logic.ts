// oxlint-baseline.json's entries as the commands read them, whichever commit holds it: refused when
// its text cannot be read or holds two entries for a file, rule and kind, and the size an answer
// reports of it.
import { holdline } from "../../contracts/holdline.js";
import { DEBT, repeatedKeys } from "../baseline/index.js";
import type { Entry } from "../baseline/index.js";
import type { Refusal } from "./answer.logic.js";
import type { OxlintKind } from "./found.logic.js";

/** The baseline's entries, or why a command cannot start from them. */
export type BaselineRead =
  | { readonly ok: true; readonly entries: readonly Entry<OxlintKind>[] }
  | { readonly ok: false; readonly refusal: Refusal };

/** The refusal of a baseline a command cannot start from. */
export const refuseBaseline = (reason: Refusal["reason"], message: string): BaselineRead => ({
  ok: false,
  refusal: { reason, message },
});

/** Reads a baseline's text, refusing one that cannot be read or that holds two entries for a file,
 *  rule and kind; `named` is how the refusal names it. */
export function entriesOf(text: string, named: string): BaselineRead {
  const read = holdline.parse["oxlint-baseline"](text);
  if (!read.ok) {
    const { kind, message } = read.failure;
    return refuseBaseline("baseline-unreadable", `${named} cannot be read (${kind}): ${message}`);
  }
  const { entries } = read.value;
  const repeated = repeatedKeys(entries);
  if (repeated.length > 0) {
    const keys = repeated.map(({ file, rule, kind }) => `${file} ${rule} ${kind}`).join(", ");
    return refuseBaseline(
      "duplicate-entries",
      `${named} holds more than one entry for ${keys}: keep one entry per file, rule and kind.`,
    );
  }
  return { ok: true, entries };
}

/** What an answer says of the baseline it read: its entries and how many of them carry `debt`. */
export const sizeOf = (
  entries: readonly Entry<OxlintKind>[],
): { readonly entries: number; readonly debt: number } => ({
  entries: entries.length,
  debt: entries.filter(({ reason }) => reason === DEBT).length,
});
