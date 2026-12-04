// `holdline oxlint init`: the first baseline, written once. It refuses a report it cannot trust and
// an existing baseline, and otherwise writes one entry per file, rule and kind the code has today,
// with its count and the reason `debt`, or the directives' own reasons when they give one (phax's
// behaviour). A directive that names no rule is counted under none: the baseline is written without
// it, and the run fails naming its file and line.
import { Effect } from "effect";
import { holdline } from "../../contracts/holdline.js";
import { DEBT, initialEntries } from "../baseline/index.js";
import { answerWith, refused } from "./answer.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { foundIn, readReportAndFiles } from "./code.reader.js";
import type { CodeInputs } from "./code.reader.js";

/** What `init` gathers: the code, and whether the baseline exists. */
export interface InitInputs extends CodeInputs {
  readonly baselineExists: () => Effect.Effect<boolean>;
}

const EXISTS = `${BASELINE_FILE} exists; \`init\` writes it once. Run \`holdline oxlint prune\` to lower it.`;

/** Decides `init`: the answer, and the baseline's text when it is written. */
export function init(inputs: InitInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReportAndFiles(inputs, "init");
    if (!read.ok) {
      return refused("init", read.refusal);
    }
    if (yield* inputs.baselineExists()) {
      return refused("init", { reason: "baseline-exists", message: EXISTS });
    }
    const { found, ruleless } = yield* foundIn(inputs, read.report, read.files);
    const entries = initialEntries(found);
    return {
      answer: answerWith({
        tool: "oxlint",
        command: "init",
        past: [],
        stale: [],
        unreasoned: [],
        ruleless,
        written: {
          file: BASELINE_FILE,
          entries: entries.length,
          debt: entries.filter(({ reason }) => reason === DEBT).length,
        },
      }),
      write: holdline.write("oxlint-baseline", { entries }),
    } satisfies Decision;
  });
}
