// A tsconfig baseline file as the commands read it: refused when its text cannot be read or holds
// two entries for a configuration and option, and told apart as one configuration's or a legacy
// one listing several (configBaseline.logic.ts reads a configuration through it); then, for the
// checked configuration, whether it is listed, its entries, the ones no longer needed, the ones
// without a reason, and the size an answer reports. An entry is keyed by configuration and option
// and has no count, so its comparison is its own, not the shared counted one.
import { holdline } from "../../contracts/holdline.js";
import type {
  TsconfigBaselineFile,
  TsconfigBaselineUpgraded,
} from "../../contracts/tsconfigBaseline.js";
import { DEBT, isUnreasoned } from "../baseline/index.js";
import type { Refusal } from "./answer.logic.js";
import type { Looser } from "./effective.logic.js";
import type { Row } from "./strictest.logic.js";

/** An accepted exception: a configuration, an option and why it stays looser. */
export interface TsconfigEntry {
  readonly config: string;
  readonly option: string;
  readonly reason: string;
}

/** A baseline as read: the configurations listed, and the entries, ordered. */
export interface TsconfigBaseline {
  readonly configs: readonly string[];
  readonly entries: readonly TsconfigEntry[];
}

/** The baseline, or why a command cannot start from it. */
type BaselineRead =
  | { readonly ok: true; readonly baseline: TsconfigBaseline }
  | { readonly ok: false; readonly refusal: Refusal };

/** Which of two entries comes first: by configuration, then option, as plain strings. */
function byKey(a: TsconfigEntry, b: TsconfigEntry): number {
  if (a.config !== b.config) {
    return a.config < b.config ? -1 : 1;
  }
  if (a.option !== b.option) {
    return a.option < b.option ? -1 : 1;
  }
  return 0;
}

/** `entries` ordered by configuration, then option. */
const orderedEntries = (entries: readonly TsconfigEntry[]): readonly TsconfigEntry[] =>
  entries.toSorted(byKey);

/** The configurations and options more than one entry names, each once, ordered. */
function repeated(entries: readonly TsconfigEntry[]): readonly TsconfigEntry[] {
  const met = new Set<string>();
  const twice = new Map<string, TsconfigEntry>();
  for (const item of entries) {
    const key = `${item.config}\u0000${item.option}`;
    if (met.has(key)) {
      twice.set(key, item);
    }
    met.add(key);
  }
  return orderedEntries([...twice.values()]);
}

/** A baseline file as read: one configuration's (at 0.3.0, or a 0.1.0 file listing only
 *  tsconfig.json), or a 0.1.0 file kept whole, a legacy one; each with its model. */
export type BaselineFile =
  | { readonly kind: "own"; readonly config: string; readonly baseline: TsconfigBaseline }
  | { readonly kind: "legacy"; readonly baseline: TsconfigBaseline };

/** A value read, as a file: one configuration's lists that configuration and gives its name to
 *  every entry; a 0.1.0 one kept whole is the model already. */
function fileOf(value: TsconfigBaselineFile | TsconfigBaselineUpgraded): BaselineFile {
  if ("configs" in value) {
    return { kind: "legacy", baseline: value };
  }
  const { config, entries } = value;
  return {
    kind: "own",
    config,
    baseline: {
      configs: [config],
      entries: entries.map(({ option, reason }) => ({ config, option, reason })),
    },
  };
}

/** Reads a baseline file's text, refusing one that cannot be read or that holds two entries for a
 *  configuration and option; `named` is how the refusal names it. */
export function readBaselineFile(
  text: string,
  named: string,
):
  | { readonly ok: true; readonly file: BaselineFile }
  | { readonly ok: false; readonly refusal: Refusal } {
  const read = holdline.parse["tsconfig-baseline"](text);
  if (!read.ok) {
    const { failure } = read;
    const at = failure.kind === "invalid" && failure.path !== "" ? ` at ${failure.path}` : "";
    return {
      ok: false,
      refusal: {
        reason: "baseline-unreadable",
        message: `${named} cannot be read (${failure.kind}${at}): ${failure.message}`,
      },
    };
  }
  const file = fileOf(read.value);
  const { configs, entries } = file.baseline;
  const twice = repeated(entries);
  if (twice.length > 0) {
    const keys = twice.map(({ config, option }) => `${config} ${option}`).join(", ");
    return {
      ok: false,
      refusal: {
        reason: "duplicate-entries",
        message: `${named} holds more than one entry for ${keys}: keep one entry per configuration and option.`,
      },
    };
  }
  const baseline = { configs, entries: orderedEntries(entries) };
  return { ok: true, file: { ...file, baseline } };
}

/** Reads a baseline's text as the model, refusing what `readBaselineFile` refuses. */
export function readBaseline(text: string, named: string): BaselineRead {
  const read = readBaselineFile(text, named);
  return read.ok ? { ok: true, baseline: read.file.baseline } : read;
}

/** Whether `config` is listed: `holdline tsconfig init` ran for it. */
export const isListed = (baseline: TsconfigBaseline, config: string): boolean =>
  baseline.configs.includes(config);

/** The entries of `config`, ordered by option. */
export const entriesFor = (baseline: TsconfigBaseline, config: string): readonly TsconfigEntry[] =>
  baseline.entries.filter((item) => item.config === config);

/** The looser options no entry accepts. */
export function unaccepted(
  looser: readonly Looser[],
  entries: readonly TsconfigEntry[],
): readonly Looser[] {
  const accepted = new Set(entries.map(({ option }) => option));
  return looser.filter(({ option }) => !accepted.has(option));
}

/** The entries no longer needed: their option is not in `set`, or is not looser. */
export function staleEntries(
  entries: readonly TsconfigEntry[],
  looser: readonly Looser[],
  set: readonly Row[],
): readonly { readonly option: string; readonly reason: string }[] {
  const asked = new Set(set.map(({ option }) => option));
  const needed = new Set(looser.map(({ option }) => option));
  return entries
    .filter(({ option }) => !asked.has(option) || !needed.has(option))
    .map(({ option, reason }) => ({ option, reason }));
}

/** The entries whose reason is empty or only whitespace. */
export const unreasonedEntries = (
  entries: readonly TsconfigEntry[],
): readonly { readonly option: string }[] =>
  entries.filter(({ reason }) => isUnreasoned(reason)).map(({ option }) => ({ option }));

/** What an answer says of a configuration's entries: how many, and how many carry `debt`. */
export const sizeOf = (
  entries: readonly TsconfigEntry[],
): { readonly entries: number; readonly debt: number } => ({
  entries: entries.length,
  debt: entries.filter(({ reason }) => reason === DEBT).length,
});

/** The baseline of a project that has none yet: no configuration, no entry. */
export const NO_BASELINE: TsconfigBaseline = { configs: [], entries: [] };

/** Which of two configurations comes first, as plain strings. */
const byConfig = (a: string, b: string): number => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

/** The configurations `now` lists that `base` does not, in the order `now` writes them. */
export const newConfigs = (base: TsconfigBaseline, now: TsconfigBaseline): readonly string[] =>
  now.configs.filter((config) => !base.configs.includes(config));

/** `configs` ordered as they are written, each once. */
const orderedConfigs = (configs: readonly string[]): readonly string[] =>
  [...new Set(configs)].toSorted(byConfig);

/** One `debt` entry of `config` for each of `options`, ordered by option (spec §5.21). */
export const debtEntries = (config: string, options: readonly string[]): readonly TsconfigEntry[] =>
  orderedEntries(options.map((option): TsconfigEntry => ({ config, option, reason: DEBT })));

/** `baseline` with one entry of `config` and `reason` for each of `options`, every entry and the
 *  `configs` list kept as they are, the entries ordered as they are written. */
export function raisedBaseline(
  baseline: TsconfigBaseline,
  {
    config,
    options,
    reason,
  }: Readonly<{ config: string; options: readonly string[]; reason: string }>,
): TsconfigBaseline {
  const added = options.map((option): TsconfigEntry => ({ config, option, reason }));
  return { configs: baseline.configs, entries: orderedEntries([...baseline.entries, ...added]) };
}

/** What `prune` writes, and what it dropped of the checked configuration. */
export interface Pruned {
  readonly baseline: TsconfigBaseline;
  readonly dropped: readonly { readonly option: string; readonly reason: string }[];
}

/** The key an entry is held under: its configuration and option. */
const keyOf = ({ config, option }: TsconfigEntry): string => `${config}\u0000${option}`;

/** `base` held to `ceiling` (the baseline at HEAD): the configurations both list, ordered as they
 *  are written and each once, and the entries both hold for a configuration and option, with
 *  `base`'s reasons, less the `stale` options of `config`. Nothing is added; `dropped` is
 *  `config`'s entries of `base` that do not remain. */
export function prunedBaseline(
  base: TsconfigBaseline,
  ceiling: TsconfigBaseline,
  {
    config,
    stale,
  }: { readonly config: string; readonly stale: readonly { readonly option: string }[] },
): Pruned {
  const capped = new Set(ceiling.entries.map((item) => keyOf(item)));
  const unneeded = new Set(stale.map(({ option }) => option));
  const entries = base.entries.filter(
    (item) => capped.has(keyOf(item)) && !(item.config === config && unneeded.has(item.option)),
  );
  const remaining = new Set(entries.map((item) => keyOf(item)));
  return {
    baseline: {
      configs: orderedConfigs(base.configs.filter((name) => ceiling.configs.includes(name))),
      entries,
    },
    dropped: entriesFor(base, config)
      .filter((item) => !remaining.has(keyOf(item)))
      .map(({ option, reason }) => ({ option, reason })),
  };
}
