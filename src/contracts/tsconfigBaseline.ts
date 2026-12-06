// The format `tsconfig-baseline`, at its current stamp 0.1.0: the configurations holdline holds,
// and the compiler options each keeps looser than the strictest, one entry per configuration and
// option, each with why. holdline writes it as `tsconfig-baseline.json`, at the root of the
// project; nothing is released yet, so the shape has no frozen stamp.
import { Schema } from "effect";
import type { WrittenDefinition } from "./format.js";

/** The `$comment` holdline writes second in the file, saying what it is. */
const COMMENT =
  "Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.";

/** An accepted exception: a configuration, by its path from the project's root, an option of the
 *  strictest set, and why it stays looser. */
const TsconfigBaselineEntry = Schema.Struct({
  config: Schema.String,
  option: Schema.String,
  reason: Schema.String,
});

const TsconfigBaselineShape = Schema.Struct({
  /** The configurations `holdline tsconfig init` ran for. */
  configs: Schema.Array(Schema.String),
  entries: Schema.Array(TsconfigBaselineEntry),
});

/** The definition `holdline.ts` registers. */
export const tsconfigBaseline: WrittenDefinition<
  "tsconfig-baseline",
  typeof TsconfigBaselineShape,
  never
> = {
  name: "tsconfig-baseline",
  stamp: "0.1.0",
  shape: TsconfigBaselineShape,
  comment: COMMENT,
  frozen: [],
};
