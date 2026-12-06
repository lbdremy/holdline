// `holdline tsconfig check`: the resolved configuration against the strictest set of the running
// TypeScript and tsconfig-baseline.json, every failure in one answer. It refuses, in order, what
// config.reader.ts refuses (stdin, the named configuration, the pipe guard, the version), then a
// missing baseline, one it cannot read, one with two entries for a configuration and option, and a
// configuration the baseline does not list. It writes nothing.
import { Effect } from "effect";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import {
  entriesFor,
  isListed,
  readBaseline,
  sizeOf,
  staleEntries,
  unaccepted,
  unreasonedEntries,
} from "./baseline.logic.js";
import { BASELINE_FILE, pipeInto, readConfig } from "./config.reader.js";
import type { ConfigInputs, Decision } from "./config.reader.js";
import { looserOptions } from "./effective.logic.js";

/** What `check` gathers: what every command reads, and the baseline's text, `null` when there is
 *  none. */
export interface CheckInputs extends ConfigInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
}

/** Why `check` has nothing to compare `project` with: run `init` for it first. */
const initFirst = (reason: Refusal["reason"], why: string, project: string): Refusal => ({
  reason,
  message: `${why}: list it once with \`holdline tsconfig init\` (${pipeInto("init", project)}).`,
});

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
      }),
      writes: [],
    } satisfies Decision;
  });
}
