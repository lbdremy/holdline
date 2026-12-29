// What every command that answers a stamped answer shares: the output contracts of `check-answer`
// (the Oxlint commands), `tsconfig-answer` (the tsconfig commands) and `knip-answer` (the Knip
// commands), the stamped document an answer is printed as, and its exit, derived from `ok` and
// `refused` alone, which every answer carries: 2 when the run was refused, otherwise 1 when it is
// not `ok`, otherwise 0. Only the three `check` commands, `oxlint init` and `oxlint raise` can
// answer 1; they declare `verdicts`, and the other commands declare `refusedOnly`.
import { Schema } from "effect";
import { checkAnswer } from "../contracts/checkAnswer.js";
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { holdline } from "../contracts/holdline.js";
import { knipAnswer } from "../contracts/knipAnswer.js";
import type { KnipAnswer } from "../contracts/knipAnswer.js";
import { tsconfigAnswer } from "../contracts/tsconfigAnswer.js";
import type { TsconfigAnswer } from "../contracts/tsconfigAnswer.js";

/** The answer as the Oxlint commands print it: a `check-answer`, `$schema` first. */
export const Answer = Schema.Struct({ $schema: Schema.String, ...checkAnswer.shape.fields });

/** `answer` as printed, its `$schema` the current `check-answer`'s. */
export const stamped = (answer: CheckAnswer): typeof Answer.Type => ({
  $schema: holdline.parse["check-answer"].url,
  ...answer,
});

/** The answer as the tsconfig commands print it: a `tsconfig-answer`, `$schema` first. */
export const TsconfigAnswerOutput = Schema.Struct({
  $schema: Schema.String,
  ...tsconfigAnswer.shape.fields,
});

/** `answer` as printed, its `$schema` the current `tsconfig-answer`'s. */
export const stampedTsconfig = (answer: TsconfigAnswer): typeof TsconfigAnswerOutput.Type => ({
  $schema: holdline.parse["tsconfig-answer"].url,
  ...answer,
});

/** The answer as the Knip commands print it: a `knip-answer`, `$schema` first. */
export const KnipAnswerOutput = Schema.Struct({
  $schema: Schema.String,
  ...knipAnswer.shape.fields,
});

/** `answer` as printed, its `$schema` the current `knip-answer`'s. */
export const stampedKnip = (answer: KnipAnswer): typeof KnipAnswerOutput.Type => ({
  $schema: holdline.parse["knip-answer"].url,
  ...answer,
});

/** What the exit is read from: whether the run passed, and its refusal when it was refused. */
interface Verdicted {
  readonly ok: boolean;
  readonly refused?: unknown;
}

function exitOf({ ok, refused }: Verdicted): 0 | 1 | 2 {
  if (refused !== undefined) {
    return 2;
  }
  return ok ? 0 : 1;
}

/** The verdicts the command library picks the exit with, for a command that can answer 1 or 2. */
export const verdicts = {
  1: (answer: Verdicted): boolean => exitOf(answer) === 1,
  2: (answer: Verdicted): boolean => exitOf(answer) === 2,
};

/** The verdicts of a command that can only succeed or be refused, so never declares 1. */
export const refusedOnly = {
  2: verdicts[2],
};
