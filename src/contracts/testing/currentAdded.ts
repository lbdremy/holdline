// The module of the fixture format `fixture-added` at its current stamp, 0.3.0: the shape of that
// stamp, and the upgrade into it from the shape of the stamp before, 0.1.0, whose entries had no
// `owner`. The format's definition takes both from here. A release freezes this module as it is,
// and the history lock then pins the shape and the upgrade by its source.
import { Schema } from "effect";
import { unknownFact } from "../format.js";
import type { UnknownFact } from "../format.js";
import type { FixtureAddedV010 } from "./frozenAdded.js";

export const FixtureAdded = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({ file: Schema.String, count: Schema.Number, owner: Schema.String }),
  ),
});

/** Reads a 0.1.0 value as 0.3.0: `owner`, which 0.1.0 did not carry, is unknown. */
export function upgrade(older: typeof FixtureAddedV010.Type): {
  readonly entries: readonly {
    readonly file: string;
    readonly count: number;
    readonly owner: UnknownFact;
  }[];
} {
  return { entries: older.entries.map(({ file, count }) => ({ file, count, owner: unknownFact })) };
}
