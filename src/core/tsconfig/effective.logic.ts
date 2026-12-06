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

/** An option `init` writes into the configuration, at its strictest value. */
export interface Addition {
  readonly option: string;
  readonly value: boolean;
}

/** What `init` does for a resolved configuration: the options it adds, in the set's order, and the
 *  options the configuration sets looser, which the baseline accepts as `debt`. */
export interface InitPlan {
  readonly added: readonly Addition[];
  readonly accepted: readonly string[];
}

/** Whether the configuration sets `row`'s option: itself, or for a member of the `strict` family,
 *  `strict`. */
const isSet = (row: Row, flags: Flags): boolean =>
  flags.has(row.option) || (row.family && flags.has("strict"));

/** The options `init` adds and accepts (spec §5.18, §5.19) for `flags` at TypeScript `version`.
 *  Every option of the set looser and not set is added at its strictest, `strict: true` standing in
 *  for the family's members when the configuration sets no `strict`, at the first member's place.
 *  Every option it sets looser is accepted, a family member counting as set when `strict` is. */
export function initPlan(flags: Flags, version: Version): InitPlan {
  const looser = setFor(version, emitsDeclarations(flags)).filter(
    (row) => effectiveValue(row, flags, version) !== row.strictest,
  );
  const added: Addition[] = [];
  let strictAdded = false;
  for (const row of looser.filter((item) => !isSet(item, flags))) {
    if (!row.family) {
      added.push({ option: row.option, value: row.strictest });
    } else if (!strictAdded) {
      added.push({ option: "strict", value: true });
      strictAdded = true;
    }
  }
  return {
    added,
    accepted: looser.filter((row) => isSet(row, flags)).map(({ option }) => option),
  };
}

/** The options outside the strictest set that holdline judges a configuration by: `strict`, which
 *  the family's members follow, and the two that make it emit declarations. */
const JUDGED_BESIDE_SET: ReadonlySet<string> = new Set(["strict", "declaration", "composite"]);

/** Whether holdline judges a configuration by `option`: an option of the strictest set, `strict`,
 *  `declaration` or `composite`. The pipe guard compares only these: `tsc --showConfig` leaves out
 *  options that format its output (`pretty`, `noErrorTruncation`) and prints some others computed
 *  from the ones set, so another option the file sets says nothing of which file was piped. */
export const isJudged = (option: string): boolean =>
  JUDGED_BESIDE_SET.has(option) || STRICTEST_SET.some((row) => row.option === option);

/** What a resolved configuration holds for `option` when it does not print it, as the pipe guard
 *  compares it: the effective value, with the newest set's defaults, for an option of the set or
 *  `strict`, and `false` for any other (`declaration`, `composite`). The guard runs before the
 *  version is known, and only a pipe of another file leaves out an option the named file sets. */
export function unprintedValue(option: string, flags: Flags): boolean | null {
  if (option === "strict") {
    return defaultOf(option, NEWEST);
  }
  const row = STRICTEST_SET.find((candidate) => candidate.option === option);
  return row === undefined ? false : effectiveValue(row, flags, NEWEST);
}
