// The format `check-answer`, at its current stamp 0.1.0: what `holdline oxlint check`, `prune` and
// `init` answer under `--json`, refusals included. Every failure the run found is listed under its
// own key, so one answer names them all. Its shape was released at 0.1.0, its first stamp, and is
// frozen in `frozen/check-answer/v0.1.0.ts`: a change takes a new stamp.
import type { WrittenDefinition } from "./format.js";
import { CheckAnswerV010 } from "./frozen/check-answer/v0.1.0.js";

/** A `check-answer`'s body: every key but `$schema`. */
export type CheckAnswer = typeof CheckAnswerV010.Type;

/** A refusal's reason. */
export type RefusalReasonName = NonNullable<CheckAnswer["refused"]>["reason"];

/** The definition `holdline.ts` registers. */
export const checkAnswer: WrittenDefinition<"check-answer", typeof CheckAnswerV010, never> = {
  name: "check-answer",
  stamp: "0.1.0",
  shape: CheckAnswerV010,
  comment: null,
  frozen: [],
};
