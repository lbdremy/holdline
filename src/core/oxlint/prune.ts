// `holdline oxlint prune`: the baseline committed at the base, lowered to what the code has and
// capped by the one committed at HEAD, to overwrite oxlint-baseline.json whatever it holds. Each
// entry's count is the least of the base's, HEAD's (0 when HEAD has no such entry) and the code's,
// so a base other than HEAD can only lower the file further, never restore what HEAD no longer
// accepts. The working copy of the file is never read, so what was added to it since is erased. It
// refuses, in order, a report it cannot trust, a base that names no commit, a base without the
// baseline, a baseline it cannot read and one with two entries for a file, rule and kind, the same
// for HEAD's, and reads the comments only after. What is past, without a reason or ruleless is
// `check`'s to report, never its own.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { cappedBy, prune as lower } from "../baseline/index.js";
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

/** What `prune` gathers: the code, the base as the call names it, the baseline there, and the
 *  baseline at HEAD, which caps the result. */
export interface PruneInputs extends CodeInputs {
  readonly base: string;
  readonly baselineAtBase: () => Effect.Effect<BaselineAtBase>;
  readonly baselineAtHead: () => Effect.Effect<BaselineAtBase>;
}

/** The commit whose baseline caps what `prune` writes, whatever the base. */
const HEAD = "HEAD";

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

/** Why there is no baseline at HEAD to cap the result with, the base holding one: without it, the
 *  base's file could come back whole, so `prune` refuses as it does without one at the base. */
const nothingAtHead = (base: string): Refusal => ({
  reason: "no-baseline",
  message: `no ${BASELINE_FILE} committed at \`${HEAD}\`, which caps what \`prune\` writes: commit one at \`${HEAD}\` first, then prune from \`${base}\`.`,
});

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
    const atHead = yield* inputs.baselineAtHead();
    if (atHead.kind !== "text") {
      return refused("prune", nothingAtHead(base));
    }
    const ceiling = entriesOf(atHead.text, `${BASELINE_FILE} at \`${HEAD}\``);
    if (!ceiling.ok) {
      return refused("prune", ceiling.refusal);
    }
    const { found } = yield* foundIn(inputs, read.report, read.files);
    const { entries, lowered, dropped } = lower(cappedBy(found, ceiling.entries), baseline.entries);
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
