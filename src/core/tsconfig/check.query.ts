// `holdline tsconfig check`: the resolved configuration against the strictest set of the running
// TypeScript and tsconfig-baseline.json, every failure in one answer. It refuses, in order, what
// config.reader.ts refuses (stdin, the named configuration, the pipe guard, the version), then a
// missing baseline, one it cannot read, one with two entries for a configuration and option, and a
// configuration the baseline does not list, then a base that names no commit and a baseline
// committed there that it cannot read. It writes nothing.
import { Effect } from "effect";
import { baseOf } from "../baseline/index.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import {
  entriesFor,
  isListed,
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
 *  none, the base as the call names it, and the baseline committed there. */
export interface CheckInputs extends ConfigInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
  readonly base: string;
  readonly baselineAtBase: () => Effect.Effect<BaselineAtBase>;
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

/** Reads the baseline committed at the base, which a refusal names as ``<file> at `<ref>` ``. */
function readBase(inputs: CheckInputs): Effect.Effect<BaseRead> {
  return Effect.gen(function* () {
    const resolved = baseOf(inputs.base, yield* inputs.baselineAtBase());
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
    const atBase = yield* readBase(inputs);
    if (!atBase.ok) {
      return refused("check", project, atBase.refusal);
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
        base: atBase.base,
      }),
      writes: [],
    } satisfies Decision;
  });
}
