// What a Knip command answers: one `knip-answer` body for every outcome, a refusal included.
import type { KnipAnswer, KnipRefusalReasonName } from "../../contracts/knipAnswer.js";
import type { Refusal as SharedRefusal } from "../baseline/index.js";

/** The Knip command a run answers for. */
export type KnipCommand = KnipAnswer["command"];

/** Why a run gives no verdict on the code: its reason, and the sentence a person reads. */
export type Refusal = SharedRefusal<KnipRefusalReasonName>;

/** The invocation of holdline's reporter every refusal of a report names. */
export const REPORTER = "knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter";

/** The answer of a run, `ok` derived here and nowhere else: not refused, and nothing past, stale,
 *  without a reason, hinted or grown since the base. */
export function answerWith(body: Omit<KnipAnswer, "ok">): KnipAnswer {
  const { tool, command, ...rest } = body;
  const ok =
    body.refused === undefined &&
    [body.past, body.stale, body.unreasoned, body.hints, body.grown ?? []].every(
      (list) => list.length === 0,
    );
  return { tool, command, ok, ...rest };
}

/** The decision of a refused run: the refusal, no failure listed but the hints it was refused
 *  for, nothing written. */
export function refused(
  command: KnipCommand,
  refusal: Refusal,
  hints: KnipAnswer["hints"] = [],
): { readonly answer: KnipAnswer; readonly write: null } {
  return {
    answer: answerWith({
      tool: "knip",
      command,
      refused: refusal,
      past: [],
      stale: [],
      unreasoned: [],
      hints,
    }),
    write: null,
  };
}

/** How a person pipes holdline's reporter into `command`. */
export const pipeInto = (command: KnipCommand): string =>
  `pipe \`${REPORTER}\` into \`holdline knip ${command}\``;
