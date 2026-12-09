// The format `knip-baseline`, at its current stamp 0.1.0: the dead code Knip finds that a project
// accepts, one entry per file, issue type and name, each with why it stays, and no count: Knip
// files one issue per type, file and name. holdline writes it as `knip-baseline.json`, at the root
// of the project. Its shape was released at 0.1.0, its first stamp, and is frozen in
// `frozen/knip-baseline/v0.1.0.ts`: a change takes a new stamp.
import type { WrittenDefinition } from "./format.js";
import { KnipBaselineV010 } from "./frozen/knip-baseline/v0.1.0.js";

/** The `$comment` holdline writes second in the file, saying what it is. */
const COMMENT =
  "Written by holdline: the dead code Knip finds that this repository accepts, each with its reason. Remove the code and run `holdline knip prune` to remove an entry; only the maintainer adds one, by hand, with its reason.";

/** The definition `holdline.ts` registers. */
export const knipBaseline: WrittenDefinition<"knip-baseline", typeof KnipBaselineV010, never> = {
  name: "knip-baseline",
  stamp: "0.1.0",
  shape: KnipBaselineV010,
  comment: COMMENT,
  frozen: [],
};
