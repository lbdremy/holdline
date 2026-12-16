// `holdline tsconfig prune`: the baseline committed at the base, held to the one committed at HEAD
// and lowered by the checked configuration's entries that are no longer needed, to overwrite
// tsconfig-baseline.json whatever it holds. Every other entry stays with the base's reason, nothing
// is added, and a base other than HEAD can only lower the file further, never restore what HEAD no
// longer accepts. The working copy of the file is never read, so what was added to it since is
// erased. It refuses, in order, what config.reader.ts refuses (stdin, the named configuration, the
// pipe guard, the version), a base that names no commit, a base without the baseline, a baseline
// it cannot read, the same for HEAD's, then a configuration the base or HEAD does not list.
import { Effect } from "effect";
import { writeTsconfigBaselineV010 } from "../../contracts/tsconfigBaseline.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import {
  entriesFor,
  isListed,
  prunedBaseline,
  readBaseline,
  sizeOf,
  staleEntries,
} from "./baseline.logic.js";
import type { TsconfigBaseline } from "./baseline.logic.js";
import { BASELINE_FILE, pipeInto, readConfig } from "./config.reader.js";
import type { ConfigInputs, Decision } from "./config.reader.js";
import { looserOptions } from "./effective.logic.js";

/** What `prune` gathers: what every command reads, the base as the call names it, the baseline
 *  there, and the baseline at HEAD, which caps the result. */
export interface PruneInputs extends ConfigInputs {
  readonly base: string;
  readonly baselineAtBase: () => Effect.Effect<BaselineAtBase>;
  readonly baselineAtHead: () => Effect.Effect<BaselineAtBase>;
}

/** The commit whose baseline caps what `prune` writes, whatever the base. */
const HEAD = "HEAD";

const writeFirst = (project: string): string =>
  `write it once with \`holdline tsconfig init\` (${pipeInto("init", project)}) and commit it`;

/** Why there is no baseline to start from at `base`. */
function nothingAt(base: string, kind: "missing" | "unresolved", project: string): Refusal {
  return kind === "unresolved"
    ? {
        reason: "base-unresolved",
        message: `the base \`${base}\` names no commit to read ${BASELINE_FILE} from: name one that holds it, or ${writeFirst(project)}.`,
      }
    : {
        reason: "no-baseline",
        message: `no ${BASELINE_FILE} committed at \`${base}\` to prune from: ${writeFirst(project)}.`,
      };
}

/** Why there is no baseline at HEAD to cap the result with, the base holding one. */
const nothingAtHead = (base: string): Refusal => ({
  reason: "no-baseline",
  message: `no ${BASELINE_FILE} committed at \`${HEAD}\`, which caps what \`prune\` writes: commit one at \`${HEAD}\` first, then prune from \`${base}\`.`,
});

/** The baseline a commit holds, or why it cannot be used. */
type Committed =
  | { readonly ok: true; readonly baseline: TsconfigBaseline }
  | { readonly ok: false; readonly refusal: Refusal };

function readCommitted(
  committed: BaselineAtBase,
  at: string,
  none: (kind: "missing" | "unresolved") => Refusal,
): Committed {
  if (committed.kind !== "text") {
    return { ok: false, refusal: none(committed.kind) };
  }
  return readBaseline(committed.text, `${BASELINE_FILE} at \`${at}\``);
}

/** The refusal of a baseline at `at` that does not list `project`. */
const unlisted = (at: string, project: string): Refusal => ({
  reason: "not-listed",
  message: `${BASELINE_FILE} at \`${at}\` does not list ${project}: list it once with \`holdline tsconfig init\` (${pipeInto("init", project)}) and commit it.`,
});

/** Decides `prune`: the answer, and the lowered baseline's text. */
export function prune(inputs: PruneInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const { project, base } = inputs;
    const read = yield* readConfig(inputs, "prune");
    if (!read.ok) {
      return refused("prune", project, read.refusal);
    }
    const atBase = readCommitted(yield* inputs.baselineAtBase(), base, (kind) =>
      nothingAt(base, kind, project),
    );
    if (!atBase.ok) {
      return refused("prune", project, atBase.refusal);
    }
    const atHead = readCommitted(yield* inputs.baselineAtHead(), HEAD, () => nothingAtHead(base));
    if (!atHead.ok) {
      return refused("prune", project, atHead.refusal);
    }
    if (!isListed(atBase.baseline, project)) {
      return refused("prune", project, unlisted(base, project));
    }
    if (!isListed(atHead.baseline, project)) {
      return refused("prune", project, unlisted(HEAD, project));
    }
    const { flags, running, set } = read;
    const own = entriesFor(atBase.baseline, project);
    const stale = staleEntries(own, looserOptions(flags, running.at), set);
    const { baseline, dropped } = prunedBaseline(atBase.baseline, atHead.baseline, {
      config: project,
      stale,
    });
    return {
      answer: answerWith({
        tool: "tsconfig",
        command: "prune",
        config: project,
        typescript: running.version,
        ...(running.newestSet === null ? {} : { newestSet: running.newestSet }),
        looser: [],
        stale: [],
        unreasoned: [],
        baseline: sizeOf(own),
        pruned: { base, dropped },
      }),
      writes: [
        { file: BASELINE_FILE, kind: "baseline", text: writeTsconfigBaselineV010(baseline) },
      ],
    } satisfies Decision;
  });
}
