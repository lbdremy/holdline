// The effective value of each option of the strictest set in a resolved configuration (spec §4):
// the value it sets; for a member of the `strict` family it does not set, `strict`'s effective
// value; for any other option, the running TypeScript's default. No forced value is special-cased.
// An option is looser when its effective value is not its strictest.
import { defaultOf, NEWEST, setFor, STRICTEST_SET } from "./strictest.logic.js";
import type { Row, Version } from "./strictest.logic.js";

/** The boolean options a configuration sets, by name. */
export type Flags = ReadonlyMap<string, boolean>;

/** An option looser than the strictest: its effective value (`null`: not set and no boolean
 *  default) and its strictest. */
export interface Looser {
  readonly option: string;
  readonly value: boolean | null;
  readonly strictest: boolean;
}

/** Whether a configuration emits declarations: its `declaration` or `composite` is true. */
export const emitsDeclarations = (flags: Flags): boolean =>
  flags.get("declaration") === true || flags.get("composite") === true;

/** The effective value of `row`'s option in `flags`, at TypeScript `version`. */
function effectiveValue(
  row: Pick<Row, "option" | "family">,
  flags: Flags,
  version: Version,
): boolean | null {
  const set = flags.get(row.option);
  if (set !== undefined) {
    return set;
  }
  return row.family
    ? (flags.get("strict") ?? defaultOf("strict", version))
    : defaultOf(row.option, version);
}

/** The options of the strictest set of `version` that are looser in `flags`, in the set's order. */
export function looserOptions(flags: Flags, version: Version): readonly Looser[] {
  return setFor(version, emitsDeclarations(flags)).flatMap((row) => {
    const value = effectiveValue(row, flags, version);
    return value === row.strictest ? [] : [{ option: row.option, value, strictest: row.strictest }];
  });
}

/** What a resolved configuration holds for `option` when it does not print it, as the pipe guard
 *  compares it: the effective value, with the newest set's defaults, for an option of the set or
 *  `strict`, and `false` for any other. The guard runs before the version is known, and only a pipe
 *  of another file leaves out an option the named file sets. */
export function unprintedValue(option: string, flags: Flags): boolean | null {
  if (option === "strict") {
    return defaultOf(option, NEWEST);
  }
  const row = STRICTEST_SET.find((candidate) => candidate.option === option);
  return row === undefined ? false : effectiveValue(row, flags, NEWEST);
}
