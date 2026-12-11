// The format `check-answer`, at its current stamp 0.2.0: what `holdline oxlint check`, `prune`,
// `init` and `raise` answer under `--json`, refusals included. Every failure the run found is listed
// under its own key, so one answer names them all. Its current shape is in
// `frozen/check-answer/v0.2.0.ts`; the one released at 0.1.0 is frozen in
// `frozen/check-answer/v0.1.0.ts` and still read, upgraded.
import type { FrozenDefinition, WrittenDefinition } from "./format.js";
import { CheckAnswerV010 } from "./frozen/check-answer/v0.1.0.js";
import { CheckAnswerV020, upgrade } from "./frozen/check-answer/v0.2.0.js";

/** A `check-answer`'s body: every key but `$schema`. */
export type CheckAnswer = typeof CheckAnswerV020.Type;

/** A refusal's reason. */
export type RefusalReasonName = NonNullable<CheckAnswer["refused"]>["reason"];

/** The shape released at 0.1.0, read into the current one. */
export const checkAnswerV010: FrozenDefinition<typeof CheckAnswerV010, CheckAnswer> = {
  stamp: "0.1.0",
  shape: CheckAnswerV010,
  upgrade,
};

/** The definition `holdline.ts` registers, binding the frozen shapes there. */
export const checkAnswer: Omit<
  WrittenDefinition<"check-answer", typeof CheckAnswerV020, CheckAnswer>,
  "frozen"
> = {
  name: "check-answer",
  stamp: "0.2.0",
  shape: CheckAnswerV020,
  comment: null,
};
