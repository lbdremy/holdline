// The module of the fixture format `fixture-renamed` at its current stamp, 0.3.0: the shape of that
// stamp, and the upgrade into it from the shape of the stamp before, 0.1.0, which named the file
// `path`. The format's definition takes both from here. A release freezes this module as it is, and
// the history lock then pins the shape and the upgrade by its source.
import { Schema } from "effect";
import type { FixtureRenamedV010 } from "./frozenRenamed.js";

export const FixtureRenamed = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({ file: Schema.String, count: Schema.Number, reason: Schema.String }),
  ),
});

/** Reads a 0.1.0 value as 0.3.0: renames `path` to `file`, so every fact is known. */
export function upgrade(older: typeof FixtureRenamedV010.Type): typeof FixtureRenamed.Type {
  return {
    entries: older.entries.map(({ path, count, reason }) => ({ file: path, count, reason })),
  };
}
