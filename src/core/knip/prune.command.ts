// `holdline knip prune`: the baseline committed at the base, capped by the one committed at HEAD,
// without the entries no finding matches, to overwrite knip-baseline.json whatever it holds. The
// working copy is never read, so what was added to it since is erased. It refuses, in order, a
// report it cannot trust, reports none of whose runs gave Knip's configuration hints, a
// configuration hint, a base that names no commit, a base without the baseline, one it cannot read
// or that holds two entries for a file, issue type and name, the same for HEAD's, and an entry
// whose issue type no report reports. What is past or without a reason is
// `check`'s to report, never its own.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { answerWith, pipeInto, refused } from "./answer.logic.js";
import type { Refusal } from "./answer.logic.js";
import { entriesOf, keyOf, sizeOf, uncovered } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { pruned } from "./prune.logic.js";
import { readReports } from "./reports.reader.js";
import type { ReportsInputs } from "./reports.reader.js";

/** What `prune` gathers: the reports, the base as the call names it, the baseline there, and the
 *  baseline at HEAD, which caps the result. */
export interface PruneInputs extends ReportsInputs {
  readonly base: string;
  readonly baselineAtBase: () => Effect.Effect<BaselineAtBase>;
  readonly baselineAtHead: () => Effect.Effect<BaselineAtBase>;
}

/** The commit whose baseline caps what `prune` writes, whatever the base. */
const HEAD = "HEAD";

const HINTED =
  "Knip gave a configuration hint, so it is not reading the project as configured; holdline prunes no baseline from it.";

const WRITE_FIRST = `write it once with \`holdline knip init\` (${pipeInto("init")}) and commit it`;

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

/** Why there is no baseline at HEAD to cap the result with. */
const nothingAtHead = (base: string): Refusal => ({
  reason: "no-baseline",
  message: `no ${BASELINE_FILE} committed at \`${HEAD}\`, which caps what \`prune\` writes: ${WRITE_FIRST} at \`${HEAD}\` first, then prune from \`${base}\`.`,
});

/** The refusal of an entry the base and HEAD both hold whose issue type no report reports. */
function uncoveredAmong(
  baseEntries: readonly KnipEntry[],
  headEntries: readonly KnipEntry[],
  reported: readonly string[],
): Refusal | null {
  const held = new Set(headEntries.map((item) => keyOf(item)));
  return uncovered(
    baseEntries.filter((item) => held.has(keyOf(item))),
    reported,
    BASELINE_FILE,
  );
}

/** Decides `prune`: the answer, and the pruned baseline's text. */
export function prune(inputs: PruneInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReports(inputs, "prune");
    if (!read.ok) {
      return refused("prune", read.refusal);
    }
    const { report } = read;
    if (report.hints.length > 0) {
      return refused("prune", { reason: "config-hints", message: HINTED }, report.hints);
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
    const gap = uncoveredAmong(baseline.entries, ceiling.entries, report.reported);
    if (gap !== null) {
      return refused("prune", gap);
    }
    const { entries, dropped } = pruned(baseline.entries, ceiling.entries, report);
    return {
      answer: answerWith({
        tool: "knip",
        command: "prune",
        past: [],
        stale: [],
        unreasoned: [],
        hints: [],
        baseline: sizeOf(baseline.entries),
        pruned: { base, dropped },
      }),
      write: holdline.write("knip-baseline", { entries }),
    } satisfies Decision;
  });
}
