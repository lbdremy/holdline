// `holdline tsconfig split`: a legacy `tsconfig-baseline.json` of the working copy, the file holdline
// 0.2.0 wrote every configuration in, rewritten once into one 0.3.0 file per configuration it lists,
// each named after its configuration, every entry and reason kept. tsconfig.json's file is
// `tsconfig-baseline.json` itself, rewritten; when the legacy file does not list tsconfig.json, it is
// removed. It refuses, writing and removing nothing, a missing file, one it cannot read or that holds
// two entries for a configuration and option, one that already holds tsconfig.json alone, a
// configuration whose file would leave the folder holdline runs in, and a file it would write that
// already exists.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { tsconfigBaselineV010 } from "../../contracts/tsconfigBaseline.js";
import { readBaselineFile } from "./baseline.logic.js";
import type { TsconfigBaseline } from "./baseline.logic.js";
import { baselineFileFor, LEGACY_FILE, unnamedProject } from "./configBaseline.logic.js";

/** What `split` reads of the working copy: a baseline file's text (`null`: no such file), and
 *  whether a file exists. */
export interface SplitInputs {
  readonly baselineText: (file: string) => Effect.Effect<string | null>;
  readonly baselineExists: (file: string) => Effect.Effect<boolean>;
}

/** One configuration of the split: its file and how many entries it holds. */
interface SplitRow {
  readonly config: string;
  readonly file: string;
  readonly entries: number;
}

/** A split decided: the stamp it read, a row per configuration (ordered by configuration), the
 *  files to write (in the order the legacy file lists their configurations), the file to remove
 *  (`null`: none), and the files the commit that lands the split names, `tsconfig-baseline.json`
 *  first, then the others ordered. */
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

/** The configurations of the legacy `baseline`, each once: those it lists, in the order it lists
 *  them, then any an entry names that it does not list, so that no entry is lost. */
const configsOf = ({ configs, entries }: TsconfigBaseline): readonly string[] => [
  ...new Set([...configs, ...entries.map(({ config }) => config)]),
];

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

/** The first file of `targets` other than `tsconfig-baseline.json` that already exists. */
function existingOf(
  targets: readonly string[],
  exists: SplitInputs["baselineExists"],
): Effect.Effect<string | null> {
  return Effect.gen(function* () {
    for (const file of targets) {
      if (file !== LEGACY_FILE && (yield* exists(file))) {
        return file;
      }
    }
    return null;
  });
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
    const { baseline } = read.file;
    const configs = configsOf(baseline);
    const [outside] = configs.flatMap((config) => unnamedProject(config) ?? []);
    if (outside !== undefined) {
      return refusedWith(`${LEGACY_FILE} lists a configuration split cannot write: ${outside}`);
    }
    const owns = configs.map((config) => ownFile(baseline, config));
    const targets = owns.map(({ file }) => file);
    const existing = yield* existingOf(targets, inputs.baselineExists);
    if (existing !== null) {
      return refusedWith(
        `${existing} already exists: split writes it from ${LEGACY_FILE}; remove it, then split`,
      );
    }
    const others = targets.filter((file) => file !== LEGACY_FILE);
    return {
      ok: true,
      split: {
        source: tsconfigBaselineV010.stamp,
        rows: owns
          .map(({ config, file, entries }) => ({ config, file, entries }))
          .toSorted((a, b) => byText(a.config, b.config)),
        writes: owns.map(({ file, text: own }) => ({ file, text: own })),
        removes: targets.includes(LEGACY_FILE) ? null : LEGACY_FILE,
        files: [LEGACY_FILE, ...others.toSorted(byText)],
      },
    } satisfies SplitDecision;
  });
}
