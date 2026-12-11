// The format `tsconfig-answer`, at its current stamp 0.2.0: what `holdline tsconfig check`,
// `prune`, `init` and `raise` answer under `--json`, refusals included, for one configuration. Every
// failure the run found is listed under its own key, so one answer names them all. Its current shape
// is in `frozen/tsconfig-answer/v0.2.0.ts`; the one released at 0.1.0 is frozen in
// `frozen/tsconfig-answer/v0.1.0.ts` and still read, upgraded.
import type { FrozenDefinition, WrittenDefinition } from "./format.js";
import { TsconfigAnswerV010 } from "./frozen/tsconfig-answer/v0.1.0.js";
import { TsconfigAnswerV020, upgrade } from "./frozen/tsconfig-answer/v0.2.0.js";

/** A `tsconfig-answer`'s body: every key but `$schema`. */
export type TsconfigAnswer = typeof TsconfigAnswerV020.Type;

/** A refusal's reason. */
export type TsconfigRefusalReasonName = NonNullable<TsconfigAnswer["refused"]>["reason"];

/** The shape released at 0.1.0, read into the current one. */
export const tsconfigAnswerV010: FrozenDefinition<typeof TsconfigAnswerV010, TsconfigAnswer> = {
  stamp: "0.1.0",
  shape: TsconfigAnswerV010,
  upgrade,
};

/** The definition `holdline.ts` registers, binding the frozen shapes there. */
export const tsconfigAnswer: Omit<
  WrittenDefinition<"tsconfig-answer", typeof TsconfigAnswerV020, TsconfigAnswer>,
  "frozen"
> = {
  name: "tsconfig-answer",
  stamp: "0.2.0",
  shape: TsconfigAnswerV020,
  comment: null,
};
