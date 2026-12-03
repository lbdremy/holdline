// The frozen 0.1.0 shape of the fixture format `fixture-renamed`: its entries named the file
// `path`, which 0.3.0 renamed `file`. A frozen shape is never edited: the history lock pins its
// module's source.
import { Schema } from "effect";

export const FixtureRenamedV010 = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({ path: Schema.String, count: Schema.Number, reason: Schema.String }),
  ),
});
