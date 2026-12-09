// The shape of the format `oxlint-baseline` released at 0.1.0, its first stamp: the body of
// `oxlint-baseline.json`, the Oxlint findings and disable directives a project accepts, one entry
// per file, rule and kind, each with how many the code may have and why. A released shape is never
// edited: the history lock pins this module's text, so a change takes a new stamp. It imports only
// `effect`, so that nothing outside its text can change the shape. 0.1.0 is the format's first
// stamp, so the module holds no upgrade.
import { Schema } from "effect";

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

export const OxlintBaselineV010 = Schema.Struct({ entries: Schema.Array(OxlintBaselineEntry) });
