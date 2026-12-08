// `holdline knip check`: what the reports find against knip-baseline.json, every failure in one
// answer. It refuses, in order, a report it cannot trust, reports none of whose runs gave Knip's
// configuration hints (a hint would pass unseen), a missing baseline, one it cannot read or that
// holds two entries for a file, issue type and name, and an entry whose issue type no report
// reports. A configuration hint does not refuse it: it fails it, whatever the baseline holds. It
// writes nothing.
import { Effect } from "effect";
import { answerWith, pipeInto, refused } from "./answer.logic.js";
import { entriesOf, sizeOf, uncovered } from "./baseline.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { compare } from "./compare.logic.js";
import { readReports } from "./reports.reader.js";
import type { ReportsInputs } from "./reports.reader.js";

/** What `check` gathers: the reports, and the baseline's text, `null` when there is none. */
export interface CheckInputs extends ReportsInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
}

const MISSING = `no ${BASELINE_FILE} to compare with: write it once with \`holdline knip init\` (${pipeInto("init")}).`;

/** Decides `check`: the answer; nothing is ever written. */
export function check(inputs: CheckInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReports(inputs, "check");
    if (!read.ok) {
      return refused("check", read.refusal);
    }
    const text = yield* inputs.baselineText();
    if (text === null) {
      return refused("check", { reason: "no-baseline", message: MISSING });
    }
    const baseline = entriesOf(text, BASELINE_FILE);
    if (!baseline.ok) {
      return refused("check", baseline.refusal);
    }
    const { entries } = baseline;
    const gap = uncovered(entries, read.report.reported, BASELINE_FILE);
    if (gap !== null) {
      return refused("check", gap);
    }
    const { past, stale, unreasoned } = compare(read.report, entries);
    return {
      answer: answerWith({
        tool: "knip",
        command: "check",
        past,
        stale,
        unreasoned: unreasoned.map(({ file, type, name }) => ({ file, type, name })),
        hints: read.report.hints,
        baseline: sizeOf(entries),
      }),
      write: null,
    } satisfies Decision;
  });
}
