// `holdline tsconfig check`: the resolved configuration against the strictest set of the running
// TypeScript and its own baseline file (`tsconfig.test.json` against `tsconfig.test-baseline.json`),
// every failure in one answer. It refuses, in order, what config.reader.ts refuses (stdin, the named
// configuration, the pipe guard, the version), then a working copy whose `tsconfig-baseline.json`
// lists several configurations, then a configuration no file holds, an own file it cannot read, that holds two entries for an option or that names another configuration, then a
// base that names no commit and a file committed there that it cannot read or that names another
// configuration. It lists what the configuration's file grew since that base, a configuration the
// base does not hold being newly listed; another configuration's file never enters the comparison.
// A legacy `tsconfig-baseline.json` at the base is read as the configuration's slice. Without git and without a base named, it compares with none and says
// why. It writes nothing.
import { Effect } from "effect";
import type { TsconfigAnswer } from "../../contracts/tsconfigAnswer.js";
import { baseOf, uncountedGrowthSince } from "../baseline/index.js";
import type { BaselineAtBase, CheckBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import {
  entriesFor,
  newConfigs,
  NO_BASELINE,
  sizeOf,
  staleEntries,
  unaccepted,
  unreasonedEntries,
} from "./baseline.logic.js";
import type { TsconfigBaseline } from "./baseline.logic.js";
import {
  baselineFileFor,
  isLegacy,
  LEGACY_FILE,
  LEGACY_REFUSAL,
  readBaseBaseline,
  readStartingBaseline,
} from "./configBaseline.logic.js";
import { pipeInto, readConfig } from "./config.reader.js";
import type { ConfigInputs, Decision } from "./config.reader.js";
import { looserOptions } from "./effective.logic.js";

/** What `check` gathers: what every command reads, the working copy's text of a baseline file
 *  (`null`: none), the base as the call names it (or none, and why), and a baseline file committed
 *  at a ref. */
export interface CheckInputs extends ConfigInputs {
  readonly baselineText: (file: string) => Effect.Effect<string | null>;
  readonly base: CheckBase;
  readonly baselineAtBase: (ref: string, file: string) => Effect.Effect<BaselineAtBase>;
}

/** The base `check` compares with: its ref and commit and the configuration's baseline there (an
 *  empty one when the base does not hold it), or why `check` cannot start from it. */
type BaseRead =
  | {
      readonly ok: true;
      readonly base: { readonly ref: string; readonly commit: string };
      readonly baseline: TsconfigBaseline;
    }
  | { readonly ok: false; readonly refusal: Refusal };

/** The configuration as the working copy holds it: the root `tsconfig-baseline.json` is read
 *  first, a legacy one being refused whatever the configuration's own file holds. */
function readWorking(inputs: CheckInputs): Effect.Effect<ReturnType<typeof readStartingBaseline>> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const file = baselineFileFor(project);
    const root = yield* inputs.baselineText(LEGACY_FILE);
    if (isLegacy(root)) {
      return { kind: "refused", refusal: LEGACY_REFUSAL };
    }
    const own = file === LEGACY_FILE ? root : yield* inputs.baselineText(file);
    return readStartingBaseline(project, { own, root });
  });
}

/** The text a commit holds, `null` when it holds none or was not asked. */
const textOf = (committed: BaselineAtBase | null): string | null =>
  committed?.kind === "text" ? committed.text : null;

/** Reads `project`'s baseline committed at the base `ref`, which a refusal names as
 *  ``<file> at `<ref>` ``: its own file, and the root `tsconfig-baseline.json` at the same commit
 *  when the own file is missing there. */
function readBase(inputs: CheckInputs, ref: string): Effect.Effect<BaseRead> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const file = baselineFileFor(project);
    const resolved = baseOf(ref, yield* inputs.baselineAtBase(ref, file));
    if (!resolved.ok) {
      return resolved;
    }
    const { base, text: own } = resolved;
    const atRoot =
      file === LEGACY_FILE || own !== null ? null : yield* inputs.baselineAtBase(ref, LEGACY_FILE);
    const root = file === LEGACY_FILE ? own : textOf(atRoot);
    const read = readBaseBaseline(project, { own, root }, ref);
    if (read.kind === "refused") {
      return { ok: false, refusal: read.refusal };
    }
    return { ok: true, base, baseline: read.kind === "held" ? read.baseline : NO_BASELINE };
  });
}

/** What the configuration's file grew since the base's, ordered by option. */
const grownSince = (
  base: TsconfigBaseline,
  now: TsconfigBaseline,
): NonNullable<TsconfigAnswer["grown"]> =>
  uncountedGrowthSince(base.entries, now.entries, {
    key: ({ config, option }) => `${config}\u0000${option}`,
    reason: ({ reason }) => reason,
  }).map(({ entry, growth }) => ({ config: entry.config, option: entry.option, growth }));

/** What the answer says of the base: the base and what the configuration grew since it, or why
 *  there is none. */
type Since =
  | {
      readonly ok: true;
      readonly keys: Pick<TsconfigAnswer, "base" | "grownConfigs" | "grown" | "noBase">;
    }
  | { readonly ok: false; readonly refusal: Refusal };

/** What the configuration's working `baseline` grew since the base the call names, or why `check`
 *  compares with none. */
function sinceBase(inputs: CheckInputs, baseline: TsconfigBaseline): Effect.Effect<Since> {
  const { base } = inputs;
  if (typeof base !== "string") {
    return Effect.succeed({ ok: true, keys: { noBase: base.none } });
  }
  return Effect.map(readBase(inputs, base), (read): Since =>
    read.ok
      ? {
          ok: true,
          keys: {
            base: read.base,
            grownConfigs: newConfigs(read.baseline, baseline),
            grown: grownSince(read.baseline, baseline),
          },
        }
      : read,
  );
}

/** Why `check` has nothing to compare `project` with: run `init` for it first. */
const notHeld = (project: string): Refusal => ({
  reason: "no-baseline",
  message: `no ${baselineFileFor(project)} to compare ${project} with: list it once with \`holdline tsconfig init\` (${pipeInto("init", project)}).`,
});

/** Decides `check`: the answer; nothing is ever written. */
export function check(inputs: CheckInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const read = yield* readConfig(inputs, "check");
    if (!read.ok) {
      return refused("check", project, read.refusal);
    }
    const held = yield* readWorking(inputs);
    if (held.kind === "refused") {
      return refused("check", project, held.refusal);
    }
    if (held.kind === "not-held") {
      return refused("check", project, notHeld(project));
    }
    const since = yield* sinceBase(inputs, held.baseline);
    if (!since.ok) {
      return refused("check", project, since.refusal);
    }
    const { flags, running, set } = read;
    const entries = entriesFor(held.baseline, project);
    const looser = looserOptions(flags, running.at);
    return {
      answer: answerWith({
        tool: "tsconfig",
        command: "check",
        config: project,
        typescript: running.version,
        ...(running.newestSet === null ? {} : { newestSet: running.newestSet }),
        looser: unaccepted(looser, entries),
        stale: staleEntries(entries, looser, set),
        unreasoned: unreasonedEntries(entries),
        baseline: sizeOf(entries),
        ...since.keys,
      }),
      writes: [],
    } satisfies Decision;
  });
}
