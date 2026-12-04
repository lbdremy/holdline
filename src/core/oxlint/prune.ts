// `holdline oxlint prune`: the baseline committed at the base, lowered to what the code has, to
// overwrite oxlint-baseline.json whatever it holds. The working copy of the file is never read, so
// what was added to it since the base is erased. It refuses, in order, a report it cannot trust, a
// base that names no commit, a base without the baseline, a baseline it cannot read and one with
// two entries for a file, rule and kind, and reads the comments only after. What is past, without a
// reason or ruleless is `check`'s to report, never its own.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { prune as lower } from "../baseline/index.js";
import { answerWith, BASELINE_FILE, pipeInto, refused } from "./answer.js";
import type { Decision, Refusal } from "./answer.js";
import { entriesOf, sizeOf } from "./check.js";
import { foundIn, readReportAndFiles } from "./read.js";
import type { CodeInputs } from "./read.js";

/** The baseline as the base holds it: its text, none at that commit, or no such commit. */
export type BaselineAtBase =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "missing" }
  | { readonly kind: "unresolved" };

/** What `prune` gathers: the code, the base as the call names it, and the baseline there. */
export interface PruneInputs extends CodeInputs {
  readonly base: string;
  readonly baselineAtBase: () => Effect.Effect<BaselineAtBase>;
}

const WRITE_FIRST = `write it once with \`holdline oxlint init\` (${pipeInto("init")}) and commit it`;

/** Why there is no baseline to start from at `base`. */
function nothingAt(base: string, kind: "missing" | "unresolved"): Refusal {
  return kind === "unresolved"
    ? {
        reason: "base-unresolved",
        message: `the base \`${base}\` names no commit to read ${BASELINE_FILE} from: name one that holds it, or ${WRITE_FIRST}.`,
      }
    : {
        reason: "no-baseline",
        message: `no ${BASELINE_FILE} committed at \`${base}\` to prune from: ${WRITE_FIRST}.`,
      };
}

/** Decides `prune`: the answer, and the lowered baseline's text. */
export function prune(inputs: PruneInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReportAndFiles(inputs, "prune");
    if (!read.ok) {
      return refused("prune", read.refusal);
    }
    const { base } = inputs;
    const committed = yield* inputs.baselineAtBase();
    if (committed.kind !== "text") {
      return refused("prune", nothingAt(base, committed.kind));
    }
    const baseline = entriesOf(committed.text, `${BASELINE_FILE} at \`${base}\``);
    if (!baseline.ok) {
      return refused("prune", baseline.refusal);
    }
    const { found } = yield* foundIn(inputs, read.report, read.files);
    const { entries, lowered, dropped } = lower(found, baseline.entries);
    return {
      answer: answerWith({
        tool: "oxlint",
        command: "prune",
        past: [],
        stale: [],
        unreasoned: [],
        ruleless: [],
        baseline: sizeOf(baseline.entries),
        pruned: { base, lowered, dropped },
      }),
      write: holdline.write("oxlint-baseline", { entries }),
    } satisfies Decision;
  });
}
