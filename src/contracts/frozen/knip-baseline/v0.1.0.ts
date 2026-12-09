// The shape of the format `knip-baseline` released at 0.1.0, its first stamp: the body of
// `knip-baseline.json`, the dead code Knip finds that a project accepts, one entry per file, issue
// type and name, each with why it stays, and no count: Knip files one issue per type, file and
// name. A released shape is never edited: the history lock pins this module's text, so a change
// takes a new stamp. It imports only `effect`, so that nothing outside its text can change the
// shape. 0.1.0 is the format's first stamp, so the module holds no upgrade.
import { Schema } from "effect";

/** An accepted finding: its file, its Knip issue type and its name, as holdline's reporter names
 *  them, and why it stays. */
const KnipBaselineEntry = Schema.Struct({
  file: Schema.String,
  type: Schema.String,
  name: Schema.String,
  reason: Schema.String,
});

export const KnipBaselineV010 = Schema.Struct({ entries: Schema.Array(KnipBaselineEntry) });
