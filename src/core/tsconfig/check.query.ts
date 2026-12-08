// `holdline tsconfig check`: the resolved configuration against the strictest set of the running
// TypeScript and tsconfig-baseline.json, every failure in one answer. It refuses, in order, what
// config.reader.ts refuses (stdin, the named configuration, the pipe guard, the version), then a
// missing baseline, one it cannot read, one with two entries for a configuration and option, and a
// configuration the baseline does not list, then a base that names no commit and a baseline
// committed there that it cannot read. It lists what the whole baseline file grew since that base,
// whichever configuration is checked, a file missing there being an empty baseline. Without git
// and without a base named, it compares with none and says why. It writes nothing.
import { Effect } from "effect";
import type { TsconfigAnswer } from "../../contracts/tsconfigAnswer.js";
import { baseOf, uncountedGrowthSince } from "../baseline/index.js";
import type { BaselineAtBase, CheckBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import {
  entriesFor,
  isListed,
  newConfigs,
  NO_BASELINE,
  readBaseline,
  sizeOf,
  staleEntries,
  unaccepted,
  unreasonedEntries,
} from "./baseline.logic.js";
import type { TsconfigBaseline } from "./baseline.logic.js";
import { BASELINE_FILE, pipeInto, readConfig } from "./config.reader.js";
import type { ConfigInputs, Decision } from "./config.reader.js";
import { looserOptions } from "./effective.logic.js";

/** What `check` gathers: what every command reads, the baseline's text, `null` when there is
 *  none, the base as the call names it (or none, and why), and the baseline committed at a ref. */
export interface CheckInputs extends ConfigInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
  readonly base: CheckBase;
  readonly baselineAtBase: (ref: string) => Effect.Effect<BaselineAtBase>;
}

/** The base `check` compares with: its ref and commit and the baseline committed there (an empty
 *  one when the file is missing at that commit), or why `check` cannot start from it. */
type BaseRead =
  | {
      readonly ok: true;
      readonly base: { readonly ref: string; readonly commit: string };
      readonly baseline: TsconfigBaseline;
    }
  | { readonly ok: false; readonly refusal: Refusal };

/** Why `check` has nothing to compare `project` with: run `init` for it first. */
const initFirst = (reason: Refusal["reason"], why: string, project: string): Refusal => ({
  reason,
  message: `${why}: list it once with \`holdline tsconfig init\` (${pipeInto("init", project)}).`,
});

/** Reads the baseline committed at the base `ref`, which a refusal names as ``<file> at `<ref>` ``. */
function readBase(inputs: CheckInputs, ref: string): Effect.Effect<BaseRead> {
  return Effect.gen(function* () {
    const resolved = baseOf(ref, yield* inputs.baselineAtBase(ref));
    if (!resolved.ok) {
      return resolved;
    }
    const { base, text } = resolved;
    if (text === null) {
      return { ok: true, base, baseline: NO_BASELINE };
    }
    const read = readBaseline(text, `${BASELINE_FILE} at \`${base.ref}\``);
    return read.ok ? { ok: true, base, baseline: read.baseline } : read;
  });
}

/** What grew in the whole working file since the base's, ordered by configuration, then option. */
const grownSince = (
  base: TsconfigBaseline,
  now: TsconfigBaseline,
): NonNullable<TsconfigAnswer["grown"]> =>
  uncountedGrowthSince(base.entries, now.entries, {
    key: ({ config, option }) => `${config}\u0000${option}`,
    reason: ({ reason }) => reason,
  }).map(({ entry, growth }) => ({ config: entry.config, option: entry.option, growth }));

/** What the answer says of the base: the base and what the whole file grew since it, or why there
 *  is none. */
type Since =
  | {
      readonly ok: true;
      readonly keys: Pick<TsconfigAnswer, "base" | "grownConfigs" | "grown" | "noBase">;
    }
  | { readonly ok: false; readonly refusal: Refusal };

/** What the whole working `baseline` grew since the base the call names, or why `check` compares
 *  with none. */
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

/** Decides `check`: the answer; nothing is ever written. */
export function check(inputs: CheckInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const read = yield* readConfig(inputs, "check");
    if (!read.ok) {
      return refused("check", project, read.refusal);
    }
    const text = yield* inputs.baselineText();
    if (text === null) {
      const why = `no ${BASELINE_FILE} to compare ${project} with`;
      return refused("check", project, initFirst("no-baseline", why, project));
    }
    const baseline = readBaseline(text, BASELINE_FILE);
    if (!baseline.ok) {
      return refused("check", project, baseline.refusal);
    }
    if (!isListed(baseline.baseline, project)) {
      const why = `${BASELINE_FILE} does not list ${project}`;
      return refused("check", project, initFirst("not-listed", why, project));
    }
    const since = yield* sinceBase(inputs, baseline.baseline);
    if (!since.ok) {
      return refused("check", project, since.refusal);
    }
    const { flags, running, set } = read;
    const entries = entriesFor(baseline.baseline, project);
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
