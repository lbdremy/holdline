// The format `oxlint-baseline`, at its current stamp 0.1.0: the Oxlint findings and disable
// directives a project accepts, one entry per file, rule and kind, each with how many the code may
// have and why. holdline writes it as `oxlint-baseline.json`, at the root of the project; nothing
// is released yet, so the shape has no frozen stamp.
import { Schema } from "effect";
import type { WrittenDefinition } from "./format.js";

/** The `$comment` holdline writes second in the file, saying what it is. */
const COMMENT =
  "Written by holdline: the Oxlint findings and disable directives this repository accepts, each with its reason. Fix the code and run `holdline oxlint prune` to remove an entry; only the maintainer adds one, by hand, with its reason.";

/** What an entry counts: a diagnostic of the report, or a directive turning a rule off for a line
 *  or from where it stands. */
const OxlintKind = Schema.Literals(["diagnostic", "line", "file"]);

const OxlintBaselineEntry = Schema.Struct({
  file: Schema.String,
  rule: Schema.String,
  kind: OxlintKind,
  count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  reason: Schema.String,
});

const OxlintBaselineShape = Schema.Struct({ entries: Schema.Array(OxlintBaselineEntry) });

/** The definition `holdline.ts` registers. */
export const oxlintBaseline: WrittenDefinition<
  "oxlint-baseline",
  typeof OxlintBaselineShape,
  never
> = {
  name: "oxlint-baseline",
  stamp: "0.1.0",
  shape: OxlintBaselineShape,
  comment: COMMENT,
  frozen: [],
};
