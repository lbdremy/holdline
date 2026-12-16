// The shape of the format `tsconfig-baseline` at 0.3.0: the body of one configuration's baseline
// file, the configuration under `config` and the compiler options it keeps looser than the
// strictest, one entry per option, each with why. 0.3.0 holds one configuration where 0.1.0 held
// them all. A released shape is never edited: the history lock pins this module's text, so a change
// takes a new stamp. It imports only `effect`, and the type of the shape it upgrades from, so that
// nothing outside its text can change the shape.
import { Schema } from "effect";
import type { TsconfigBaselineV010 } from "./v0.1.0.js";

/** An accepted exception: an option of the strictest set, and why it stays looser. */
const TsconfigBaselineEntry = Schema.Struct({
  option: Schema.String,
  reason: Schema.String,
});

export const TsconfigBaselineV030 = Schema.Struct({
  /** The configuration's path from the folder holdline runs in, with `/` between folders and no
   *  leading `./`. */
  config: Schema.String,
  entries: Schema.Array(TsconfigBaselineEntry),
});

/** A value read from 0.1.0: the single configuration's, or the 0.1.0 one kept whole, which a reader
 *  tells apart by `config` or `configs`. */
export type TsconfigBaselineUpgradedV030 =
  | typeof TsconfigBaselineV030.Type
  | typeof TsconfigBaselineV010.Type;

/** The one configuration whose 0.1.0 file is its 0.3.0 file. */
const SINGLE = "tsconfig.json";

/** Reads a 0.1.0 baseline: one that lists only tsconfig.json, with every entry naming it, becomes
 *  that configuration's value, every option and reason kept. Any other is kept whole. */
export function upgrade(value: typeof TsconfigBaselineV010.Type): TsconfigBaselineUpgradedV030 {
  const [first, ...others] = value.configs;
  return first === SINGLE && others.length === 0 && value.entries.every((e) => e.config === SINGLE)
    ? { config: SINGLE, entries: value.entries.map(({ option, reason }) => ({ option, reason })) }
    : value;
}
