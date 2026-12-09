// The format `tsconfig-baseline`, at its current stamp 0.1.0: the configurations holdline holds,
// and the compiler options each keeps looser than the strictest, one entry per configuration and
// option, each with why. holdline writes it as `tsconfig-baseline.json`, at the root of the
// project. Its shape was released at 0.1.0, its first stamp, and is frozen in
// `frozen/tsconfig-baseline/v0.1.0.ts`: a change takes a new stamp.
import type { WrittenDefinition } from "./format.js";
import { TsconfigBaselineV010 } from "./frozen/tsconfig-baseline/v0.1.0.js";

/** The `$comment` holdline writes second in the file, saying what it is. */
const COMMENT =
  "Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.";

/** The definition `holdline.ts` registers. */
export const tsconfigBaseline: WrittenDefinition<
  "tsconfig-baseline",
  typeof TsconfigBaselineV010,
  never
> = {
  name: "tsconfig-baseline",
  stamp: "0.1.0",
  shape: TsconfigBaselineV010,
  comment: COMMENT,
  frozen: [],
};
