// The shape of the format `tsconfig-baseline` released at 0.1.0, its first stamp: the body of
// `tsconfig-baseline.json`, the configurations holdline holds and the compiler options each keeps
// looser than the strictest, one entry per configuration and option, each with why. A released
// shape is never edited: the history lock pins this module's text, so a change takes a new stamp.
// It imports only `effect`, so that nothing outside its text can change the shape. 0.1.0 is the
// format's first stamp, so the module holds no upgrade.
import { Schema } from "effect";

/** An accepted exception: a configuration, by its path from the project's root, an option of the
 *  strictest set, and why it stays looser. */
const TsconfigBaselineEntry = Schema.Struct({
  config: Schema.String,
  option: Schema.String,
  reason: Schema.String,
});

export const TsconfigBaselineV010 = Schema.Struct({
  /** The configurations `holdline tsconfig init` ran for. */
  configs: Schema.Array(Schema.String),
  entries: Schema.Array(TsconfigBaselineEntry),
});
