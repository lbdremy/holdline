// What an Oxlint command answers: one `check-answer` body for every outcome, a refusal included.
import type { CheckAnswer, RefusalReasonName } from "../../contracts/checkAnswer.js";
import type { Refusal as SharedRefusal } from "../baseline/index.js";

/** The Oxlint command a run answers for. */
export type OxlintCommand = CheckAnswer["command"];

/** Why a run gives no verdict on the code: its reason, and the sentence a person reads. */
export type Refusal = SharedRefusal<RefusalReasonName>;

/** The answer of a run, `ok` derived here and nowhere else: not refused, and nothing past, stale,
 *  without a reason, ruleless or grown since the base. */
export function answerWith(body: Omit<CheckAnswer, "ok">): CheckAnswer {
  const { tool, command, ...rest } = body;
  const ok =
    body.refused === undefined &&
    [body.past, body.stale, body.unreasoned, body.ruleless, body.grown ?? []].every(
      (list) => list.length === 0,
    );
  return { tool, command, ok, ...rest };
}

/** The decision of a refused run: the refusal, no failure listed, nothing written. */
export function refused(
  command: OxlintCommand,
  refusal: Refusal,
): { readonly answer: CheckAnswer; readonly write: null } {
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
