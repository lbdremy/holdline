// The format `tsconfig-answer`, at its current stamp 0.1.0: what `holdline tsconfig check`, `prune`
// and `init` answer under `--json`, refusals included, for one configuration. Every failure the run
// found is listed under its own key, so one answer names them all. Its shape was released at 0.1.0,
// its first stamp, and is frozen in `frozen/tsconfig-answer/v0.1.0.ts`: a change takes a new stamp.
import type { WrittenDefinition } from "./format.js";
import { TsconfigAnswerV010 } from "./frozen/tsconfig-answer/v0.1.0.js";

/** A `tsconfig-answer`'s body: every key but `$schema`. */
export type TsconfigAnswer = typeof TsconfigAnswerV010.Type;

/** A refusal's reason. */
export type TsconfigRefusalReasonName = NonNullable<TsconfigAnswer["refused"]>["reason"];

/** The definition `holdline.ts` registers. */
export const tsconfigAnswer: WrittenDefinition<
  "tsconfig-answer",
  typeof TsconfigAnswerV010,
  never
> = {
  name: "tsconfig-answer",
  stamp: "0.1.0",
  shape: TsconfigAnswerV010,
  comment: null,
  frozen: [],
};
