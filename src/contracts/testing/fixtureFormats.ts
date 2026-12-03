// The fixture formats every rule of the stamped formats is proved on, while holdline has no format
// of its own: two written formats at 0.3.0, each with a frozen 0.1.0 shape (one renamed a field, one
// added a fact), and a read format. They never reach the door.
import { Schema } from "effect";
import { defineFormats } from "../formats.js";
import { unknownFact } from "../format.js";
import { FixtureAddedV010 } from "./frozenAdded.js";
import { FixtureRenamedV010 } from "./frozenRenamed.js";

export const FixtureRenamed = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({ file: Schema.String, count: Schema.Number, reason: Schema.String }),
  ),
});

export const FixtureAdded = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({ file: Schema.String, count: Schema.Number, owner: Schema.String }),
  ),
});

const FixtureReport = Schema.Struct({
  files: Schema.Array(Schema.Struct({ path: Schema.String, diagnostics: Schema.Number })),
});

export const FIXTURE_COMMENT =
  "Written by the fixtures: a baseline's comment, which any text may replace.";

export const fixtures = defineFormats((kit) => ({
  written: {
    "fixture-renamed": kit.written({
      name: "fixture-renamed",
      stamp: "0.3.0",
      shape: FixtureRenamed,
      comment: FIXTURE_COMMENT,
      frozen: [
        kit.frozen({
          stamp: "0.1.0",
          shape: FixtureRenamedV010,
          upgrade: (older) => ({
            entries: older.entries.map(({ path, count, reason }) => ({
              file: path,
              count,
              reason,
            })),
          }),
        }),
      ],
    }),
    "fixture-added": kit.written({
      name: "fixture-added",
      stamp: "0.3.0",
      shape: FixtureAdded,
      comment: null,
      frozen: [
        kit.frozen({
          stamp: "0.1.0",
          shape: FixtureAddedV010,
          upgrade: (older) => ({
            entries: older.entries.map(({ file, count }) => ({ file, count, owner: unknownFact })),
          }),
        }),
      ],
    }),
  },
  read: {
    "fixture-report": kit.read({
      name: "fixture-report",
      shape: FixtureReport,
      accepts: "Fixture tool 1.0 to 1.2",
    }),
  },
}));
