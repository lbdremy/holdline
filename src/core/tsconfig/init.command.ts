// `holdline tsconfig init`: lists a configuration in tsconfig-baseline.json, once, and adds to the
// configuration the options it lacks at their strictest. It refuses, in order, what config.reader.ts
// refuses (stdin, the named configuration, the pipe guard, the version), then a baseline it cannot
// read or that holds two entries for a configuration and option, then a configuration the baseline
// already lists. The configuration's text is edited by a port, so that the core never sees the
// library that keeps its comments. It writes the configuration first (when something is added),
// then the baseline.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import {
  entriesFor,
  isListed,
  NO_BASELINE,
  readBaseline,
  sizeOf,
  withConfig,
} from "./baseline.logic.js";
import type { TsconfigBaseline } from "./baseline.logic.js";
import { BASELINE_FILE, readConfig } from "./config.reader.js";
import type { ConfigInputs, Decision } from "./config.reader.js";
import { initPlan } from "./effective.logic.js";
import type { Addition } from "./effective.logic.js";

/** What `init` gathers: what every command reads, the baseline's text (`null`: none), the named
 *  configuration's text, and the edit that adds options to a configuration's text. */
export interface InitInputs extends ConfigInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
  readonly configText: () => Effect.Effect<string>;
  readonly addOptions: (text: string, additions: readonly Addition[]) => string;
}

const listedMessage = (project: string): string =>
  `${BASELINE_FILE} already holds ${project}; \`init\` runs once per configuration. Run \`holdline tsconfig prune\` to lower it.`;

/** The baseline `init` starts from: the one there is, none yet, or the refusal of one that cannot
 *  be read or that already lists `project`. */
function startingBaseline(
  text: string | null,
  project: string,
):
  | { readonly ok: true; readonly baseline: TsconfigBaseline }
  | { readonly ok: false; readonly refusal: Refusal } {
  const read =
    text === null
      ? { ok: true as const, baseline: NO_BASELINE }
      : readBaseline(text, BASELINE_FILE);
  if (read.ok && isListed(read.baseline, project)) {
    return { ok: false, refusal: { reason: "already-listed", message: listedMessage(project) } };
  }
  return read;
}

/** Decides `init`: the answer, and the files to write, the configuration's before the baseline. */
export function init(inputs: InitInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const read = yield* readConfig(inputs, "init");
    if (!read.ok) {
      return refused("init", project, read.refusal);
    }
    const starting = startingBaseline(yield* inputs.baselineText(), project);
    if (!starting.ok) {
      return refused("init", project, starting.refusal);
    }
    const { running } = read;
    const { added, accepted } = initPlan(read.flags, running.at);
    const baseline = withConfig(starting.baseline, project, accepted);
    const configWrites =
      added.length === 0
        ? []
        : [{ file: project, text: inputs.addOptions(yield* inputs.configText(), added) }];
    const written = {
      file: BASELINE_FILE,
      added: added.map(({ option }) => option),
      accepted,
      ...sizeOf(entriesFor(baseline, project)),
    };
    return {
      answer: answerWith({
        tool: "tsconfig",
        command: "init",
        config: project,
        typescript: running.version,
        ...(running.newestSet === null ? {} : { newestSet: running.newestSet }),
        looser: [],
        stale: [],
        unreasoned: [],
        written,
      }),
      writes: [
        ...configWrites,
        { file: BASELINE_FILE, text: holdline.write("tsconfig-baseline", baseline) },
      ],
    } satisfies Decision;
  });
}
