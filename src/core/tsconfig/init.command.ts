// `holdline tsconfig init`: holds a configuration in its own baseline file (`tsconfig.test.json` in
// `tsconfig.test-baseline.json`), once, and adds to the configuration the options it lacks at their
// strictest. It refuses, in order, what config.reader.ts refuses (stdin, the named configuration,
// the pipe guard, the version), then a working copy whose `tsconfig-baseline.json` is a legacy
// baseline listing several configurations, then an own file it cannot read, that holds two entries
// for an option or that names another configuration (or, the own file missing, a
// `tsconfig-baseline.json` it cannot read), then a configuration its own file already holds, naming
// the prune that lowers it. The configuration's text is edited by a port, so that the core never sees the library that
// keeps its comments. It writes the configuration first (when something is added), then its own
// baseline file at 0.3.0, and no other file.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { debtEntries, sizeOf } from "./baseline.logic.js";
import {
  baselineFileFor,
  isLegacy,
  LEGACY_FILE,
  LEGACY_REFUSAL,
  readStartingBaseline,
} from "./configBaseline.logic.js";
import { pipeInto, readConfig } from "./config.reader.js";
import type { ConfigInputs, Decision } from "./config.reader.js";
import { initPlan } from "./effective.logic.js";
import type { Addition } from "./effective.logic.js";

/** What `init` gathers: what every command reads, the working copy's text of a baseline file
 *  (`null`: none), the named configuration's text, and the edit that adds options to a
 *  configuration's text. */
export interface InitInputs extends ConfigInputs {
  readonly baselineText: (file: string) => Effect.Effect<string | null>;
  readonly configText: () => Effect.Effect<string>;
  readonly addOptions: (text: string, additions: readonly Addition[]) => string;
}

/** The refusal of a configuration its own file already holds, naming the prune that lowers it
 *  with the configuration piped (`--project` for any but tsconfig.json). */
const heldMessage = (file: string, project: string): string =>
  `${file} already holds ${project}; \`init\` runs once per configuration. Run \`holdline tsconfig prune\` to lower it (${pipeInto("prune", project)}).`;

/** Why `init` cannot start for the configuration from the working copy, or `undefined` when its
 *  own file is to be written: tsconfig-baseline.json is read first, then the own file when it is
 *  another. */
function startingRefusal(inputs: InitInputs): Effect.Effect<Refusal | undefined> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const file = baselineFileFor(project);
    const root = yield* inputs.baselineText(LEGACY_FILE);
    if (isLegacy(root)) {
      return LEGACY_REFUSAL;
    }
    const own = file === LEGACY_FILE ? root : yield* inputs.baselineText(file);
    const read = readStartingBaseline(project, { own, root });
    if (read.kind === "refused") {
      return read.refusal;
    }
    return read.kind === "held"
      ? { reason: "already-listed", message: heldMessage(file, project) }
      : undefined;
  });
}

/** The configuration's own file holding one `debt` entry for each of `accepted`, ordered by
 *  option, at 0.3.0, and the size the answer gives it. */
function ownWrite(
  project: string,
  accepted: readonly string[],
): {
  readonly file: string;
  readonly size: ReturnType<typeof sizeOf>;
  readonly write: Decision["writes"][number];
} {
  const file = baselineFileFor(project);
  const entries = debtEntries(project, accepted);
  const text = holdline.write("tsconfig-baseline", {
    config: project,
    entries: entries.map(({ option, reason }) => ({ option, reason })),
  });
  return { file, size: sizeOf(entries), write: { file, kind: "baseline", text } };
}

/** Decides `init`: the answer, and the files to write, the configuration's before its baseline. */
export function init(inputs: InitInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project } = inputs;
    const read = yield* readConfig(inputs, "init");
    if (!read.ok) {
      return refused("init", project, read.refusal);
    }
    const refusal = yield* startingRefusal(inputs);
    if (refusal !== undefined) {
      return refused("init", project, refusal);
    }
    const { running } = read;
    const { added, accepted } = initPlan(read.flags, running.at);
    const baselineWrite = ownWrite(project, accepted);
    const configWrites: Decision["writes"] =
      added.length === 0
        ? []
        : [
            {
              file: project,
              kind: "config",
              text: inputs.addOptions(yield* inputs.configText(), added),
            },
          ];
    const written = {
      file: baselineWrite.file,
      added: added.map(({ option }) => option),
      accepted,
      ...baselineWrite.size,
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
      writes: [...configWrites, baselineWrite.write],
    } satisfies Decision;
  });
}
