// The format `knip-answer`, at its current stamp 0.2.0: what `holdline knip check`, `prune`, `init`
// and `raise` answer under `--json`, refusals included. Every failure the run found is listed under
// its own key, so one answer names them all. A finding is named by its file, its Knip issue type and
// its name, with no count. Its current shape is in `frozen/knip-answer/v0.2.0.ts`; the one released
// at 0.1.0 is frozen in `frozen/knip-answer/v0.1.0.ts` and still read, upgraded.
import type { FrozenDefinition, WrittenDefinition } from "./format.js";
import { KnipAnswerV010 } from "./frozen/knip-answer/v0.1.0.js";
import { KnipAnswerV020, upgrade } from "./frozen/knip-answer/v0.2.0.js";

/** A `knip-answer`'s body: every key but `$schema`. */
export type KnipAnswer = typeof KnipAnswerV020.Type;

/** A refusal's reason. */
export type KnipRefusalReasonName = NonNullable<KnipAnswer["refused"]>["reason"];

/** The shape released at 0.1.0, read into the current one. */
export const knipAnswerV010: FrozenDefinition<typeof KnipAnswerV010, KnipAnswer> = {
  stamp: "0.1.0",
  shape: KnipAnswerV010,
  upgrade,
};

/** The definition `holdline.ts` registers, binding the frozen shapes there. */
export const knipAnswer: Omit<
  WrittenDefinition<"knip-answer", typeof KnipAnswerV020, KnipAnswer>,
  "frozen"
> = {
  name: "knip-answer",
  stamp: "0.2.0",
  shape: KnipAnswerV020,
  comment: null,
};
