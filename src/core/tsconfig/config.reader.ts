// What every tsconfig command reads before the baseline, in the order its refusals take: the
// resolved configuration on stdin, then the configuration `--project` names, then the guard that
// the pipe is that configuration's, then the running TypeScript. Each port is asked only when the
// order reaches it, so nothing is read after a refusal. `--project` as the commands take it lives
// here too: its default, its normal form (configBaseline.logic.ts's, which names its baseline file
// from it), and the pipe a refusal names for it.
import { Effect } from "effect";
import type { TsconfigAnswer } from "../../contracts/tsconfigAnswer.js";
import type { Stdin } from "../baseline/index.js";
import type { Refusal, TsconfigCommand } from "./answer.logic.js";
import { posixPath, unnamedProject } from "./configBaseline.logic.js";
import { emitsDeclarations, isJudged, unprintedValue } from "./effective.logic.js";
import type { Flags } from "./effective.logic.js";
import { readResolved } from "./resolved.logic.js";
import { isNewerThanNewest, NEWEST_SET, parseVersion, setFor } from "./strictest.logic.js";
import type { Row, Version } from "./strictest.logic.js";

/** The baseline `prune` and `raise` still hold for every configuration, at the root of the folder
 *  holdline runs in, until they move to each configuration's own file. */
export const BASELINE_FILE = "tsconfig-baseline.json";

/** The configuration holdline holds when `--project` is not given. */
export const DEFAULT_PROJECT = "tsconfig.json";

/** `--project` as the baseline files name it: a POSIX path from the project's root, `\` read as
 *  `/`, without `.` segments or repeated `/` (`./tsconfig.test.json` is `tsconfig.test.json`). */
export const normalisedProject = (project: string): string => posixPath(project);

/** Why `--project` cannot name a configuration (not a `.json` path under the folder holdline runs
 *  in), or `null` when it can; the command line refuses the flag with it. */
export const projectProblem = (project: string): string | null => unnamedProject(project);

/** How a person pipes the configuration `project` resolves to into `command`. */
export function pipeInto(command: TsconfigCommand, project: string): string {
  const named = project === DEFAULT_PROJECT ? "" : ` --project ${project}`;
  return `pipe \`tsc --showConfig -p ${project}\` into \`holdline tsconfig ${command}${named}\``;
}

/** The configuration `--project` names, as its own text sets it: missing, not JSON with comments,
 *  or its own `compilerOptions` (`extends` is not followed). */
export type NamedConfig =
  | { readonly kind: "missing" }
  | { readonly kind: "unreadable"; readonly message: string }
  | { readonly kind: "read"; readonly options: Readonly<Record<string, unknown>> };

/** The `typescript` package installed where holdline runs: none, its version and the file it was
 *  read from, or why that file cannot be read. */
export type InstalledTypescript =
  | { readonly kind: "none" }
  | { readonly kind: "version"; readonly version: string; readonly file: string }
  | { readonly kind: "unreadable"; readonly file: string; readonly message: string };

/** What a use case decides: the answer, and the files to write, in order (none for `check`), each
 *  a baseline file or a configuration, which the command line writes through their own adapters. */
export interface Decision {
  readonly answer: TsconfigAnswer;
  readonly writes: readonly {
    readonly file: string;
    readonly kind: "baseline" | "config";
    readonly text: string;
  }[];
}

/** What every command gathers before the baseline: the configuration named (normalised), the
 *  version `--typescript` gives (`null`: none), and the ports. */
export interface ConfigInputs {
  readonly project: string;
  readonly typescript: string | null;
  readonly stdin: () => Effect.Effect<Stdin>;
  readonly namedConfig: (project: string) => Effect.Effect<NamedConfig>;
  readonly installedTypescript: () => Effect.Effect<InstalledTypescript>;
}

/** The TypeScript the configuration is held for: its version as given, its numbers, and the
 *  newest set's release when it is newer than holdline's newest (`null` otherwise). */
interface Running {
  readonly version: string;
  readonly at: Version;
  readonly newestSet: string | null;
}

/** The resolved configuration's boolean options, the running TypeScript and the strictest set it
 *  asks of this configuration, or the first refusal met. */
export type ConfigRead =
  | {
      readonly ok: true;
      readonly flags: Flags;
      readonly running: Running;
      readonly set: readonly Row[];
    }
  | { readonly ok: false; readonly refusal: Refusal };

/** How a value of the pipe guard is written: `unset` for no boolean. */
const shown = (value: boolean | null): string => (value === null ? "unset" : String(value));

/** The refusal of a named configuration that is not there or not JSON with comments. */
function namedRefusal(named: NamedConfig, project: string): Refusal | undefined {
  if (named.kind === "missing") {
    return {
      reason: "config-missing",
      message: `${project} does not exist here: name a configuration of this project with \`--project <path>\`.`,
    };
  }
  if (named.kind === "unreadable") {
    return {
      reason: "config-unreadable",
      message: `${project} is not JSON with comments (${named.message}): fix it, or name another configuration with \`--project <path>\`.`,
    };
  }
  return undefined;
}

/** The refusal of a pipe of another configuration: an option holdline judges (an option of the
 *  set, `strict`, `declaration` or `composite`) that `options` sets itself to a boolean and the
 *  resolved configuration holds otherwise, the first in the file's order. Any other option is
 *  never compared. */
function pipeRefusal(
  options: Readonly<Record<string, unknown>>,
  flags: Flags,
  project: string,
): Refusal | undefined {
  for (const [option, value] of Object.entries(options)) {
    if (typeof value === "boolean" && isJudged(option)) {
      const piped = flags.get(option) ?? unprintedValue(option, flags);
      if (piped !== value) {
        return {
          reason: "pipe-mismatch",
          message: `${project} sets ${option}: ${String(value)}; the piped configuration has ${option}: ${shown(piped)}. Pipe \`tsc --showConfig -p ${project}\`.`,
        };
      }
    }
  }
  return undefined;
}

const NAME_IT = "name the TypeScript that printed the configuration with `--typescript <version>`";

/** The running TypeScript, or why there is none. */
type RunningRead =
  | { readonly ok: true; readonly running: Running }
  | { readonly ok: false; readonly refusal: Refusal };

/** The running TypeScript of `version`, or the refusal of a version that is not `X.Y.Z`. */
function runningOf(version: string, from: string): RunningRead {
  const at = parseVersion(version);
  if (at === undefined) {
    return {
      ok: false,
      refusal: {
        reason: "typescript-unreadable",
        message: `${from} gives the version "${version}", not X.Y.Z: ${NAME_IT}.`,
      },
    };
  }
  return {
    ok: true,
    running: { version, at, newestSet: isNewerThanNewest(at) ? NEWEST_SET : null },
  };
}

/** The running TypeScript: `--typescript`'s, else the installed package's; or why neither. */
function runningTypescript(inputs: ConfigInputs): Effect.Effect<RunningRead> {
  if (inputs.typescript !== null) {
    return Effect.succeed(runningOf(inputs.typescript, "`--typescript`"));
  }
  return Effect.map(inputs.installedTypescript(), (installed): RunningRead => {
    if (installed.kind === "version") {
      return runningOf(installed.version, installed.file);
    }
    return {
      ok: false,
      refusal:
        installed.kind === "none"
          ? {
              reason: "typescript-unknown",
              message: `no \`typescript\` package is installed here or in a folder above: ${NAME_IT}.`,
            }
          : {
              reason: "typescript-unreadable",
              message: `${installed.file} cannot be read (${installed.message}): ${NAME_IT}.`,
            },
    };
  });
}

/** Reads, in order, the resolved configuration, the named configuration, the pipe guard and the
 *  running TypeScript, for `command`. */
export function readConfig(
  inputs: ConfigInputs,
  command: TsconfigCommand,
): Effect.Effect<ConfigRead> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const stdin = yield* inputs.stdin();
    const piped = stdin.kind === "terminal" ? null : stdin.text;
    const resolved = readResolved(piped, pipeInto(command, project));
    if (!resolved.ok) {
      return { ok: false as const, refusal: resolved.refusal };
    }
    const named = yield* inputs.namedConfig(project);
    const refusal =
      named.kind === "read"
        ? pipeRefusal(named.options, resolved.flags, project)
        : namedRefusal(named, project);
    if (refusal !== undefined) {
      return { ok: false as const, refusal };
    }
    const typescript = yield* runningTypescript(inputs);
    if (!typescript.ok) {
      return { ok: false as const, refusal: typescript.refusal };
    }
    const { flags } = resolved;
    const { running } = typescript;
    return { ok: true as const, flags, running, set: setFor(running.at, emitsDeclarations(flags)) };
  });
}
