// What an Oxlint command answers: one `check-answer` body for every outcome, a refusal included,
// and the baseline text to write, when there is one.
import type { CheckAnswer, RefusalReasonName } from "../../contracts/checkAnswer.js";

/** The file the Oxlint commands hold, in the directory Oxlint ran in. */
export const BASELINE_FILE = "oxlint-baseline.json";

/** The Oxlint command a run answers for. */
export type OxlintCommand = CheckAnswer["command"];

/** Why a run gives no verdict on the code: its reason, and the sentence a person reads. */
export interface Refusal {
  readonly reason: RefusalReasonName;
  readonly message: string;
}

/** What a use case decides: the answer, and the baseline's text to write (`null`: write nothing). */
export interface Decision {
  readonly answer: CheckAnswer;
  readonly write: string | null;
}

/** The answer of a run, `ok` derived here and nowhere else: not refused, and nothing past, stale,
 *  without a reason or ruleless. */
export function answerWith(body: Omit<CheckAnswer, "ok">): CheckAnswer {
  const { tool, command, ...rest } = body;
  const ok =
    body.refused === undefined &&
    [body.past, body.stale, body.unreasoned, body.ruleless].every((list) => list.length === 0);
  return { tool, command, ok, ...rest };
}

/** The decision of a refused run: the refusal, no failure listed, nothing written. */
export function refused(command: OxlintCommand, refusal: Refusal): Decision {
  return {
    answer: answerWith({
      tool: "oxlint",
      command,
      refused: refusal,
      past: [],
      stale: [],
      unreasoned: [],
      ruleless: [],
    }),
    write: null,
  };
}

/** How a person pipes Oxlint's report into `command`. */
export const pipeInto = (command: OxlintCommand): string =>
  `pipe \`oxlint -f json .\` into \`holdline oxlint ${command}\``;

/** `count` and its noun, in the singular or the plural. */
export const counted = (count: number, singular: string, plural: string): string =>
  `${count} ${count === 1 ? singular : plural}`;
