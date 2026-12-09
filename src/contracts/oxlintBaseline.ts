// The format `oxlint-baseline`, at its current stamp 0.1.0: the Oxlint findings and disable
// directives a project accepts, one entry per file, rule and kind, each with how many the code may
// have and why. holdline writes it as `oxlint-baseline.json`, at the root of the project. Its shape
// was released at 0.1.0, its first stamp, and is frozen in `frozen/oxlint-baseline/v0.1.0.ts`: a
// change takes a new stamp.
import type { WrittenDefinition } from "./format.js";
import { OxlintBaselineV010 } from "./frozen/oxlint-baseline/v0.1.0.js";

/** The `$comment` holdline writes second in the file, saying what it is. */
const COMMENT =
  "Written by holdline: the Oxlint findings and disable directives this repository accepts, each with its reason. Fix the code and run `holdline oxlint prune` to remove an entry; only the maintainer adds one, by hand, with its reason.";

/** The definition `holdline.ts` registers. */
export const oxlintBaseline: WrittenDefinition<
  "oxlint-baseline",
  typeof OxlintBaselineV010,
  never
> = {
  name: "oxlint-baseline",
  stamp: "0.1.0",
  shape: OxlintBaselineV010,
  comment: COMMENT,
  frozen: [],
};
