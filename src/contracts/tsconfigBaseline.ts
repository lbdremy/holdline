// The format `tsconfig-baseline`, at its current stamp 0.3.0: one configuration, named under
// `config`, and the compiler options it keeps looser than the strictest, one entry per option, each
// with why. Its current shape is in `frozen/tsconfig-baseline/v0.3.0.ts`. The one released at 0.1.0,
// every configuration in one file, is frozen in `frozen/tsconfig-baseline/v0.1.0.ts` and still read,
// upgraded: a file listing only tsconfig.json as that configuration's, any other whole. No command
// writes a 0.1.0 file.
import type { FrozenDefinition, WrittenDefinition } from "./format.js";
import { TsconfigBaselineV010 } from "./frozen/tsconfig-baseline/v0.1.0.js";
import { TsconfigBaselineV030, upgrade } from "./frozen/tsconfig-baseline/v0.3.0.js";
import type { TsconfigBaselineUpgradedV030 } from "./frozen/tsconfig-baseline/v0.3.0.js";

/** A 0.3.0 `tsconfig-baseline`'s body: every key but `$schema` and `$comment`. */
export type TsconfigBaselineFile = typeof TsconfigBaselineV030.Type;

/** What a 0.1.0 `tsconfig-baseline` is read into: its single configuration's body, or the 0.1.0
 *  body kept whole. */
export type TsconfigBaselineUpgraded = TsconfigBaselineUpgradedV030;

/** The command that splits a 0.1.0 `tsconfig-baseline` listing anything but tsconfig.json, which
 *  every tsconfig command refuses: the core's refusals and the commands' helps give it. 0.3.0 is the
 *  last release with it, so the version is exact and never follows `package.json`. It is written here
 *  because both may import the contracts, while a command may not import the core's logic. */
export const SPLIT_COMMAND = "npx @lbdremy/holdline@0.3.0 tsconfig split";

/** The `$comment` holdline writes second in the file, saying what it is. */
const COMMENT =
  "Written by holdline: the compiler options this configuration keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.";

/** The shape released at 0.1.0, read into the current one. */
export const tsconfigBaselineV010: FrozenDefinition<
  typeof TsconfigBaselineV010,
  TsconfigBaselineUpgraded
> = {
  stamp: "0.1.0",
  shape: TsconfigBaselineV010,
  upgrade,
};

/** The definition `holdline.ts` registers, binding the frozen shape there. */
export const tsconfigBaseline: Omit<
  WrittenDefinition<"tsconfig-baseline", typeof TsconfigBaselineV030, TsconfigBaselineUpgraded>,
  "frozen"
> = {
  name: "tsconfig-baseline",
  stamp: "0.3.0",
  shape: TsconfigBaselineV030,
  comment: COMMENT,
};
