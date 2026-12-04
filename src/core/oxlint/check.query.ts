// `holdline oxlint check`: what the code has against oxlint-baseline.json, every failure in one
// answer. It refuses, in order, a report it cannot trust, a missing baseline, one it cannot read and
// one with two entries for a file, rule and kind, and reads the comments only after. It writes
// nothing.
import { Effect } from "effect";
import { compare } from "../baseline/index.js";
import { answerWith, pipeInto, refused } from "./answer.logic.js";
import { entriesOf, refuseBaseline, sizeOf } from "./baseline.logic.js";
import type { BaselineRead } from "./baseline.logic.js";
import { BASELINE_FILE } from "./baseline.reader.js";
import type { Decision } from "./baseline.reader.js";
import { foundIn, readReportAndFiles } from "./code.reader.js";
import type { CodeInputs } from "./code.reader.js";

/** What `check` gathers: the code, and the baseline's text, `null` when there is none. */
export interface CheckInputs extends CodeInputs {
  readonly baselineText: () => Effect.Effect<string | null>;
}

function readEntries(text: string | null): BaselineRead {
  return text === null
    ? refuseBaseline(
        "no-baseline",
        `no ${BASELINE_FILE} to compare with: write it once with \`holdline oxlint init\` (${pipeInto("init")}).`,
      )
    : entriesOf(text, BASELINE_FILE);
}

/** Decides `check`: the answer; nothing is ever written. */
export function check(inputs: CheckInputs): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const read = yield* readReportAndFiles(inputs, "check");
    if (!read.ok) {
      return refused("check", read.refusal);
    }
    const baseline = readEntries(yield* inputs.baselineText());
    if (!baseline.ok) {
      return refused("check", baseline.refusal);
    }
    const { entries } = baseline;
    const { found, ruleless } = yield* foundIn(inputs, read.report, read.files);
    return {
      answer: answerWith({
        tool: "oxlint",
        command: "check",
        ...compare(found, entries),
        ruleless,
        baseline: sizeOf(entries),
      }),
      write: null,
    } satisfies Decision;
  });
}
