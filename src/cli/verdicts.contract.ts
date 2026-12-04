// What every command that answers a `check-answer` shares: its output contract, the stamped
// document an answer is printed as, and its exit, derived from the answer alone: 2 when the run was
// refused, otherwise 1 when it is not `ok`, otherwise 0.
import { Schema } from "effect";
import { checkAnswer } from "../contracts/checkAnswer.js";
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { holdline } from "../contracts/holdline.js";

/** The answer as the commands print it: a `check-answer`, `$schema` first. */
export const Answer = Schema.Struct({ $schema: Schema.String, ...checkAnswer.shape.fields });

/** `answer` as printed, its `$schema` the current `check-answer`'s. */
export const stamped = (answer: CheckAnswer): typeof Answer.Type => ({
  $schema: holdline.parse["check-answer"].url,
  ...answer,
});

function exitOf({ ok, refused }: CheckAnswer): 0 | 1 | 2 {
  if (refused !== undefined) {
    return 2;
  }
  return ok ? 0 : 1;
}

/** The verdicts the command library picks the exit with. */
export const verdicts = {
  1: (answer: CheckAnswer): boolean => exitOf(answer) === 1,
  2: (answer: CheckAnswer): boolean => exitOf(answer) === 2,
};
