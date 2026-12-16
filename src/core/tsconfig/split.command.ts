// `holdline tsconfig split`: a legacy `tsconfig-baseline.json` of the working copy, the file holdline
// 0.2.0 wrote every configuration in, rewritten once into one 0.3.0 file per configuration it lists,
// each named after its configuration, every entry and reason kept. A configuration is named as the
// baseline files name it (`./tsconfig.test.json` is `tsconfig.test.json`), so that two spellings of
// one are one configuration. tsconfig.json's file is `tsconfig-baseline.json` itself, rewritten;
// when the legacy file does not list tsconfig.json, it is removed. It refuses, writing and removing
// nothing, a missing file, one it cannot read or that holds two entries for a configuration and
// option (however each spells it), one that already holds tsconfig.json alone, a configuration
// whose file would leave the folder holdline runs in, two configurations whose files are one where
// case is ignored, a file it would write in a folder that does not exist, and a file it would write
// that already exists. It writes `tsconfig-baseline.json` last, so that a write that fails leaves
// the legacy file whole.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { tsconfigBaselineV010 } from "../../contracts/tsconfigBaseline.js";
import { readBaselineFile, repeated, repeatedMessage } from "./baseline.logic.js";
import type { TsconfigBaseline } from "./baseline.logic.js";
import { baselineFileFor, LEGACY_FILE, posixPath, unnamedProject } from "./configBaseline.logic.js";

/** What `split` reads of the working copy: a baseline file's text (`null`: no such file), whether a
 *  file exists, and whether a folder exists, as a folder. */
export interface SplitInputs {
  readonly baselineText: (file: string) => Effect.Effect<string | null>;
  readonly baselineExists: (file: string) => Effect.Effect<boolean>;
  readonly folderExists: (folder: string) => Effect.Effect<boolean>;
}

/** One configuration of the split: its file and how many entries it holds. */
interface SplitRow {
  readonly config: string;
  readonly file: string;
  readonly entries: number;
}

/** A split decided: the stamp it read, a row per configuration (ordered by configuration), the
 *  files to write (in the order the legacy file lists their configurations, but
 *  `tsconfig-baseline.json` last, so that a write that fails leaves the legacy file whole), the file
 *  to remove after them (`null`: none), and the files the commit that lands the split names,
 *  `tsconfig-baseline.json` first, then the others ordered. */
export interface Split {
  readonly source: string;
  readonly rows: readonly SplitRow[];
  readonly writes: readonly { readonly file: string; readonly text: string }[];
  readonly removes: string | null;
  readonly files: readonly string[];
}

/** The split, or the sentence that refuses it. */
type SplitDecision =
  | { readonly ok: true; readonly split: Split }
  | { readonly ok: false; readonly message: string };

const refusedWith = (message: string): SplitDecision => ({ ok: false, message });

/** Which of two strings comes first, as plain strings. */
const byText = (a: string, b: string): number => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

/** The legacy `baseline` with each configuration named as the baseline files name it (`posixPath`:
 *  `./tsconfig.test.json` is `tsconfig.test.json`), in its list and in its entries. */
const normalised = ({ configs, entries }: TsconfigBaseline): TsconfigBaseline => ({
  configs: configs.map((config) => posixPath(config)),
  entries: entries.map(({ config, option, reason }) => ({
    config: posixPath(config),
    option,
    reason,
  })),
});

/** The configurations of the normalised legacy `baseline`, each once: those it lists, in the order
 *  it lists them, then any an entry names that it does not list, so that no entry is lost. */
const configsOf = ({ configs, entries }: TsconfigBaseline): readonly string[] => [
  ...new Set([...configs, ...entries.map(({ config }) => config)]),
];

/** The sentence that refuses two of `owns` whose files are one file where case is ignored, as on
 *  macOS and Windows, naming both configurations; `null` when each has a file of its own. */
function sharedFileOf(
  owns: readonly { readonly config: string; readonly file: string }[],
): string | null {
  const met = new Map<string, string>();
  for (const { config, file } of owns) {
    const key = file.toLowerCase();
    const first = met.get(key);
    if (first !== undefined) {
      return `${LEGACY_FILE} lists ${first} and ${config}, which split would write to one file, ${file}: merge them into one configuration in ${LEGACY_FILE}, then split`;
    }
    met.set(key, config);
  }
  return null;
}

/** The write of `config`'s own file at 0.3.0, holding its entries of `baseline`, ordered by
 *  option. */
function ownFile(
  baseline: TsconfigBaseline,
  config: string,
): {
  readonly config: string;
  readonly file: string;
  readonly text: string;
  readonly entries: number;
} {
  const entries = baseline.entries
    .filter((item) => item.config === config)
    .map(({ option, reason }) => ({ option, reason }))
    .toSorted((a, b) => byText(a.option, b.option));
  return {
    config,
    file: baselineFileFor(config),
    text: holdline.write("tsconfig-baseline", { config, entries }),
    entries: entries.length,
  };
}

/** A configuration's own file, as `ownFile` writes it. */
type Own = ReturnType<typeof ownFile>;

/** The own files of the legacy `legacy`, one per configuration once each is named as the baseline
 *  files name it, or the sentence that refuses them: two entries for a configuration and option
 *  however each spells it, a configuration whose file would leave the folder holdline runs in, or
 *  two configurations whose files are one. */
function ownsOf(
  legacy: TsconfigBaseline,
):
  | { readonly ok: true; readonly owns: readonly Own[] }
  | { readonly ok: false; readonly message: string } {
  const baseline = normalised(legacy);
  const twice = repeated(baseline.entries);
  if (twice.length > 0) {
    return { ok: false, message: repeatedMessage(LEGACY_FILE, twice) };
  }
  const configs = configsOf(baseline);
  const [outside] = configs.flatMap((config) => unnamedProject(config) ?? []);
  if (outside !== undefined) {
    return {
      ok: false,
      message: `${LEGACY_FILE} lists a configuration split cannot write: ${outside}`,
    };
  }
  const owns = configs.map((config) => ownFile(baseline, config));
  const shared = sharedFileOf(owns);
  return shared === null ? { ok: true, owns } : { ok: false, message: shared };
}

/** The sentence that refuses writing `owns` in the working copy, or `null` when each can be
 *  written: first a file whose folder does not exist (a file at the root is in the folder holdline
 *  runs in, which exists), then a file other than `tsconfig-baseline.json` that already exists. */
function unwritableOf(
  owns: readonly Own[],
  inputs: Pick<SplitInputs, "baselineExists" | "folderExists">,
): Effect.Effect<string | null> {
  return Effect.gen(function* () {
    for (const { config, file } of owns) {
      const slash = file.lastIndexOf("/");
      const folder = file.slice(0, slash);
      if (slash !== -1 && !(yield* inputs.folderExists(folder))) {
        return `${LEGACY_FILE} lists ${config}, whose folder ${folder} does not exist: restore the folder, or remove ${config} and its entries from ${LEGACY_FILE}, then split`;
      }
    }
    for (const { file } of owns) {
      if (file !== LEGACY_FILE && (yield* inputs.baselineExists(file))) {
        return `${file} already exists: split writes it from ${LEGACY_FILE}; remove it, then split`;
      }
    }
    return null;
  });
}

/** The split that writes `owns`. */
function splitOf(owns: readonly Own[]): Split {
  const targets = owns.map(({ file }) => file);
  const others = targets.filter((file) => file !== LEGACY_FILE);
  return {
    source: tsconfigBaselineV010.stamp,
    rows: owns
      .map(({ config, file, entries }) => ({ config, file, entries }))
      .toSorted((a, b) => byText(a.config, b.config)),
    writes: [
      ...owns.filter(({ file }) => file !== LEGACY_FILE),
      ...owns.filter(({ file }) => file === LEGACY_FILE),
    ].map(({ file, text }) => ({ file, text })),
    removes: targets.includes(LEGACY_FILE) ? null : LEGACY_FILE,
    files: [LEGACY_FILE, ...others.toSorted(byText)],
  };
}

/** Decides `split` of the working copy's `tsconfig-baseline.json`. */
export function split(inputs: SplitInputs): Effect.Effect<SplitDecision> {
  return Effect.gen(function* () {
    const text = yield* inputs.baselineText(LEGACY_FILE);
    if (text === null) {
      return refusedWith(`no ${LEGACY_FILE} to split: there is nothing to split`);
    }
    const read = readBaselineFile(text, LEGACY_FILE);
    if (!read.ok) {
      return refusedWith(read.refusal.message);
    }
    if (read.file.kind === "own") {
      return refusedWith(
        `${LEGACY_FILE} holds only ${read.file.config}: there is nothing to split`,
      );
    }
    const owned = ownsOf(read.file.baseline);
    if (!owned.ok) {
      return refusedWith(owned.message);
    }
    const unwritable = yield* unwritableOf(owned.owns, inputs);
    return unwritable === null
      ? ({ ok: true, split: splitOf(owned.owns) } satisfies SplitDecision)
      : refusedWith(unwritable);
  });
}
