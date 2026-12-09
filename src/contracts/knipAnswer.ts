// The format `knip-answer`, at its current stamp 0.1.0: what `holdline knip check`, `prune` and
// `init` answer under `--json`, refusals included. Every failure the run found is listed under its
// own key, so one answer names them all. A finding is named by its file, its Knip issue type and
// its name, with no count. Its shape was released at 0.1.0, its first stamp, and is frozen in
// `frozen/knip-answer/v0.1.0.ts`: a change takes a new stamp.
import type { WrittenDefinition } from "./format.js";
import { KnipAnswerV010 } from "./frozen/knip-answer/v0.1.0.js";

/** A `knip-answer`'s body: every key but `$schema`. */
export type KnipAnswer = typeof KnipAnswerV010.Type;

/** A refusal's reason. */
export type KnipRefusalReasonName = NonNullable<KnipAnswer["refused"]>["reason"];

/** The definition `holdline.ts` registers. */
export const knipAnswer: WrittenDefinition<"knip-answer", typeof KnipAnswerV010, never> = {
  name: "knip-answer",
  stamp: "0.1.0",
  shape: KnipAnswerV010,
  comment: null,
  frozen: [],
};
