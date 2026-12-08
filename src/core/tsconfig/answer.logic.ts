// What a tsconfig command answers: one `tsconfig-answer` body for every outcome, a refusal included.
import type { TsconfigAnswer, TsconfigRefusalReasonName } from "../../contracts/tsconfigAnswer.js";
import type { Refusal as SharedRefusal } from "../baseline/index.js";

/** The tsconfig command a run answers for. */
export type TsconfigCommand = TsconfigAnswer["command"];

/** Why a run gives no verdict on the configuration: its reason, and the sentence a person reads. */
export type Refusal = SharedRefusal<TsconfigRefusalReasonName>;

/** The answer of a run, `ok` derived here and nowhere else: not refused, and nothing looser, stale
 *  or without a reason. */
export function answerWith(body: Omit<TsconfigAnswer, "ok">): TsconfigAnswer {
  const { tool, command, ...rest } = body;
  const ok =
    body.refused === undefined &&
    [body.looser, body.stale, body.unreasoned, body.grownConfigs ?? [], body.grown ?? []].every(
      (list) => list.length === 0,
    );
  return { tool, command, ok, ...rest };
}

/** The decision of a refused run for the configuration `config`: the refusal, no failure listed,
 *  nothing written. */
export function refused(
  command: TsconfigCommand,
  config: string,
  refusal: Refusal,
): { readonly answer: TsconfigAnswer; readonly writes: readonly never[] } {
  return {
    answer: answerWith({
      tool: "tsconfig",
      command,
      refused: refusal,
      config,
      looser: [],
      stale: [],
      unreasoned: [],
    }),
    writes: [],
  };
}
