// The format `tsconfig-answer`, at its current stamp 0.3.0: what `holdline tsconfig check`,
// `prune`, `init` and `raise` answer under `--json`, refusals included, for one configuration. Every
// failure the run found is listed under its own key, so one answer names them all. Its current shape
// is in `frozen/tsconfig-answer/v0.3.0.ts`; the ones released at 0.1.0 and 0.2.0 are frozen in
// `frozen/tsconfig-answer/v0.1.0.ts` and `v0.2.0.ts` and still read, upgraded.
import type { FrozenDefinition, WrittenDefinition } from "./format.js";
import { TsconfigAnswerV010 } from "./frozen/tsconfig-answer/v0.1.0.js";
import { TsconfigAnswerV020, upgrade as upgradeV020 } from "./frozen/tsconfig-answer/v0.2.0.js";
import { TsconfigAnswerV030, upgrade as upgradeV030 } from "./frozen/tsconfig-answer/v0.3.0.js";

/** A `tsconfig-answer`'s body: every key but `$schema`. */
export type TsconfigAnswer = typeof TsconfigAnswerV030.Type;

/** A refusal's reason. */
export type TsconfigRefusalReasonName = NonNullable<TsconfigAnswer["refused"]>["reason"];

/** The shape released at 0.1.0, read into the current one. Its upgrade is the one the 0.2.0 module
 *  exports, which the history lock pins: a 0.2.0 answer is a 0.3.0 one as it is. */
export const tsconfigAnswerV010: FrozenDefinition<typeof TsconfigAnswerV010, TsconfigAnswer> = {
  stamp: "0.1.0",
  shape: TsconfigAnswerV010,
  upgrade: upgradeV020,
};

/** The shape released at 0.2.0, read into the current one. */
export const tsconfigAnswerV020: FrozenDefinition<typeof TsconfigAnswerV020, TsconfigAnswer> = {
  stamp: "0.2.0",
  shape: TsconfigAnswerV020,
  upgrade: upgradeV030,
};

/** The definition `holdline.ts` registers, binding the frozen shapes there. */
export const tsconfigAnswer: Omit<
  WrittenDefinition<"tsconfig-answer", typeof TsconfigAnswerV030, TsconfigAnswer>,
  "frozen"
> = {
  name: "tsconfig-answer",
  stamp: "0.3.0",
  shape: TsconfigAnswerV030,
  comment: null,
};
