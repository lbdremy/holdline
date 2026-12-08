// `holdline knip init`: the first baseline, written once. It refuses, in order, a report it cannot
// trust, reports none of whose runs gave Knip's configuration hints, a configuration hint in any
// report (Knip is then not reading the project as configured, so its findings are not the
// project's), and an existing baseline; otherwise it writes one entry per finding of the reports
// merged, each with the reason `debt`.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { answerWith, refused } from "./answer.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { initialEntries } from "./findings.logic.js";
import { readReports } from "./reports.reader.js";
import type { ReportsInputs } from "./reports.reader.js";

/** What `init` gathers: the reports, and whether the baseline exists. */
export interface InitInputs extends ReportsInputs {
  readonly baselineExists: () => Effect.Effect<boolean>;
}

const HINTED =
  "Knip gave a configuration hint, so it is not reading the project as configured; holdline writes no baseline from it.";

const EXISTS = `${BASELINE_FILE} exists; \`init\` writes it once. Run \`holdline knip prune\` to lower it.`;

/** Decides `init`: the answer, and the baseline's text when it is written. */
export function init(inputs: InitInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReports(inputs, "init");
    if (!read.ok) {
      return refused("init", read.refusal);
    }
    const { findings, hints } = read.report;
    if (hints.length > 0) {
      return refused("init", { reason: "config-hints", message: HINTED }, hints);
    }
    if (yield* inputs.baselineExists()) {
      return refused("init", { reason: "baseline-exists", message: EXISTS });
    }
    const entries = initialEntries(findings);
    return {
      answer: answerWith({
        tool: "knip",
        command: "init",
        past: [],
        stale: [],
        unreasoned: [],
        hints: [],
        written: { file: BASELINE_FILE, entries: entries.length, debt: entries.length },
      }),
      write: holdline.write("knip-baseline", { entries }),
    } satisfies Decision;
  });
}
