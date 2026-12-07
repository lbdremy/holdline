// The format `knip-baseline`, at its current stamp 0.1.0: the dead code Knip finds that a project
// accepts, one entry per file, issue type and name, each with why it stays, and no count: Knip
// files one issue per type, file and name. holdline writes it as `knip-baseline.json`, at the root
// of the project; nothing is released yet, so the shape has no frozen stamp.
import { Schema } from "effect";
import type { WrittenDefinition } from "./format.js";

/** The `$comment` holdline writes second in the file, saying what it is. */
const COMMENT =
  "Written by holdline: the dead code Knip finds that this repository accepts, each with its reason. Remove the code and run `holdline knip prune` to remove an entry; only the maintainer adds one, by hand, with its reason.";

/** An accepted finding: its file, its Knip issue type and its name, as holdline's reporter names
 *  them, and why it stays. */
const KnipBaselineEntry = Schema.Struct({
  file: Schema.String,
  type: Schema.String,
  name: Schema.String,
  reason: Schema.String,
});

const KnipBaselineShape = Schema.Struct({ entries: Schema.Array(KnipBaselineEntry) });

/** The definition `holdline.ts` registers. */
export const knipBaseline: WrittenDefinition<"knip-baseline", typeof KnipBaselineShape, never> = {
  name: "knip-baseline",
  stamp: "0.1.0",
  shape: KnipBaselineShape,
  comment: COMMENT,
  frozen: [],
};
