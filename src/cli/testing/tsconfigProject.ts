// What the process tests of the tsconfig commands share: a fixture project in a temporary folder
// (its configurations, a stand-in for the installed `typescript` package, a baseline) and the bytes
// it holds, a snapshot of every file of it and what changed since, a configuration at its
// strictest, a resolved configuration as `tsc --showConfig` prints it or as tsc 7.0.2 printed it, a
// baseline as holdline writes it, and the answer a `--json` run printed. tsconfigCalls.ts runs the
// commands in such a project.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fixtureRepository, hashOf } from "../../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../../adapters/testing/fixtureRepository.js";
import { holdline } from "../../contracts/holdline.js";
import type { RecordedName } from "../../contracts/testing/tsconfigProjects.js";
import type { TsconfigAnswer } from "../../contracts/tsconfigAnswer.js";
import { writeTsconfigBaselineV010 } from "../../contracts/testing/tsconfigBaselineV010.js";
import { baselineFileFor } from "../../core/tsconfig/configBaseline.logic.js";
import { STRICTEST_SET } from "../../core/tsconfig/strictest.logic.js";
import { runHoldline } from "./runHoldline.js";
import type { Ran } from "./runHoldline.js";

/** The baseline the tsconfig commands hold. */
const BASELINE = "tsconfig-baseline.json";

const RECORDED = path.join(import.meta.dirname, "../../contracts/testing/tsconfigResolved/7.0.2");

/** `strict: true` and every other option of the set at its strictest, emitting declarations. */
export const STRICTEST: Readonly<Record<string, boolean>> = {
  strict: true,
  ...Object.fromEntries(
    STRICTEST_SET.filter(({ family }) => !family).map(({ option, strictest }) => [
      option,
      strictest,
    ]),
  ),
  declaration: true,
};

/** What tsc 7.0.2 printed for the recorded project `name`. */
export const recordedResolved = (name: RecordedName): string =>
  readFileSync(path.join(RECORDED, `${name}.json`), "utf8");

/** The bytes of `files` in the project (its tsconfig.json and tsconfig-baseline.json unless
 *  named), `(none)` for one that is not there. */
export const heldBytes = (
  project: Pick<FixtureRepository, "dir">,
  files: readonly string[] = ["tsconfig.json", BASELINE],
): readonly string[] =>
  files.map((file) => {
    const at = path.join(project.dir, file);
    return existsSync(at) ? readFileSync(at, "utf8") : "(none)";
  });

/** Every file of the project, `.git` left out, by its POSIX path from the project's root, each
 *  with its bytes (read as latin1, one character a byte): a snapshot to compare after a run, with
 *  `changedFiles`. */
export function filesOf(project: Pick<FixtureRepository, "dir">): ReadonlyMap<string, string> {
  const files = new Map<string, string>();
  const visit = (folder: string): void => {
    for (const found of readdirSync(path.join(project.dir, folder), { withFileTypes: true })) {
      const at = folder === "" ? found.name : `${folder}/${found.name}`;
      if (found.isDirectory()) {
        if (at !== ".git") {
          visit(at);
        }
      } else {
        files.set(at, readFileSync(path.join(project.dir, at), "latin1"));
      }
    }
  };
  visit("");
  return files;
}

/** The files added, removed or changed from the snapshot `before` to `after`, sorted. */
export function changedFiles(
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
): readonly string[] {
  const paths = new Set([...before.keys(), ...after.keys()]);
  const changed = [...paths].filter(
    (file) => !before.has(file) || !after.has(file) || before.get(file) !== after.get(file),
  );
  changed.sort();
  return changed;
}

/** The keys of the JSON object `text` holds, in order; none for any other JSON. */
export function keysOf(text: string): readonly string[] {
  const value: unknown = JSON.parse(text);
  return typeof value === "object" && value !== null ? Object.keys(value) : [];
}

type Baseline = Parameters<typeof writeTsconfigBaselineV010>[0];

/** A baseline entry. */
export type Entry = Baseline["entries"][number];

/** A project: its files, the version of its installed `typescript` (`null`: none installed), and
 *  its baseline's text (`null`: none). */
interface ProjectFiles {
  readonly files: Readonly<Record<string, string>>;
  readonly typescript: string | null;
  readonly baseline: string | null;
}

/** A fixture project: the repository, and holdline run in it. */
export interface TsconfigProject extends FixtureRepository {
  /** Runs `holdline tsconfig <args>` in the project, `input` on its stdin, the call as given: it
   *  adds no flag and changes nothing in the project. */
  readonly holdline: (args: readonly string[], input: string, terminal?: boolean) => Ran;
  /** Commits the whole project, then runs `holdline tsconfig check <args> --base HEAD`: the working
   *  copy checked against a fresh commit of itself, so that nothing can have grown since. */
  readonly checkCommitted: (args: readonly string[], input: string, terminal?: boolean) => Ran;
}

/** A fixture project in a temporary folder holding `project`'s files. */
export function tsconfigProject(project: ProjectFiles): TsconfigProject {
  const repository = fixtureRepository();
  repository.write(project.files);
  if (project.typescript !== null) {
    repository.write({
      "node_modules/typescript/package.json": JSON.stringify({
        name: "typescript",
        version: project.typescript,
      }),
    });
  }
  if (project.baseline !== null) {
    repository.write({ [BASELINE]: project.baseline });
  }
  const holdlineIn = (args: readonly string[], input: string, terminal = false): Ran =>
    runHoldline(["tsconfig", ...args], { cwd: repository.dir, input, terminal });
  return {
    ...repository,
    holdline: holdlineIn,
    checkCommitted: (args, input, terminal = false): Ran => {
      repository.commit();
      return holdlineIn(["check", ...args, "--base", "HEAD"], input, terminal);
    },
  };
}

/** The 0.1.0 baseline holdline 0.2.0 writes for `configs` and `entries`: a legacy one, or a single
 *  one when it lists only tsconfig.json. */
export const baselineOf = (configs: readonly string[], entries: readonly Entry[] = []): string =>
  writeTsconfigBaselineV010({ configs, entries });

/** The 0.3.0 baseline file of the configuration `config`, holding `entries` (their `config`
 *  dropped), as holdline writes it. */
export const ownBaselineOf = (config: string, entries: readonly Entry[] = []): string =>
  holdline.write("tsconfig-baseline", {
    config,
    entries: entries.map(({ option, reason }) => ({ option, reason })),
  });

/** The text of a passing `check --base HEAD` of `tsconfig.json` in `project`: for `version`, with
 *  `size` as `N exception(s), N debt`, ending with HEAD and its short commit. */
export const passedLine = (
  project: Pick<FixtureRepository, "dir">,
  version: string,
  size: string,
): string =>
  `✓ tsconfig.json: at the strictest for TypeScript ${version} (${size}), nothing grown since HEAD (${hashOf(project.dir).slice(0, 7)})\n`;

/** The last line of a failing `check --base HEAD` in `project` that grew nothing since HEAD. */
export const nothingGrownSinceHead = (project: Pick<FixtureRepository, "dir">): string =>
  `✓ nothing grown since HEAD (${hashOf(project.dir).slice(0, 7)})`;

/** An entry of `tsconfig.json` for `option`, of reason `debt` unless given. */
export const entry = (option: string, reason = "debt", config = "tsconfig.json"): Entry => ({
  config,
  option,
  reason,
});

/** A resolved configuration as `tsc --showConfig` prints it, with these `compilerOptions`. */
export const resolvedOf = (compilerOptions: Readonly<Record<string, unknown>>): string =>
  `${JSON.stringify({ compilerOptions, files: ["./src/index.ts"] }, null, 4)}\n`;

/** The configuration `tsconfig.json` as written, with these `compilerOptions`. */
const configOf = (compilerOptions: Readonly<Record<string, unknown>>): string =>
  `${JSON.stringify({ compilerOptions, include: ["src"] }, null, 2)}\n`;

/** A project whose tsconfig.json sets `options`, with TypeScript 7.0.2 installed and a baseline
 *  listing tsconfig.json with no entry, unless `setup` names another version or baseline (`null`:
 *  none). */
export function projectWith(
  options: Readonly<Record<string, boolean>>,
  setup: { readonly typescript?: string | null; readonly baseline?: string | null } = {},
): TsconfigProject {
  const { typescript = "7.0.2", baseline = baselineOf(["tsconfig.json"]) } = setup;
  return tsconfigProject({
    files: { "tsconfig.json": configOf(options), "src/index.ts": "export const one = 1;\n" },
    typescript,
    baseline,
  });
}

/** A configuration of a split project: the options its file sets, which `resolvedOf` also pipes
 *  for it (the project's default unless given), and the entries of its own baseline file (none:
 *  no such file). */
interface SplitConfig {
  readonly options?: Readonly<Record<string, boolean>>;
  readonly entries?: readonly Entry[] | null;
}

/** A file of a project: its path and its text. */
type File = readonly [string, string];

/** A project holding each configuration of `configs` by its path, a subfolder's included, with
 *  its own baseline file beside it (named after it) when it has entries, each setting `options`
 *  unless it says otherwise, TypeScript 7.0.2 installed, and no tsconfig-baseline.json but
 *  tsconfig.json's own. */
export function splitProject(
  configs: Readonly<Record<string, SplitConfig>>,
  options: Readonly<Record<string, boolean>> = STRICTEST,
): TsconfigProject {
  const listed = Object.entries(configs);
  const files = listed.map(([config, set]): File => [config, configOf(set.options ?? options)]);
  const baselines = listed.flatMap(([config, { entries = null }]): File[] =>
    entries === null ? [] : [[baselineFileFor(config), ownBaselineOf(config, entries)]],
  );
  return tsconfigProject({
    files: {
      ...Object.fromEntries([...files, ...baselines]),
      "src/index.ts": "export const one = 1;\n",
    },
    typescript: "7.0.2",
    baseline: null,
  });
}

/** The body of the tsconfig-answer `text` holds; a text that is none fails the test. */
export function answerOf(text: string): TsconfigAnswer {
  const read = holdline.parse["tsconfig-answer"](text);
  if (!read.ok) {
    throw new Error(`not a tsconfig-answer: ${read.failure.message}`);
  }
  return read.value;
}
