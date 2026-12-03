// The fixture formats every rule of the stamped formats is proved on, while holdline has no format
// of its own: two written formats at 0.3.0, each with a frozen 0.1.0 shape (one renamed a field, one
// added a fact), and a read format. They never reach the door. Each written format takes its shapes
// and its upgrade from the modules of its stamps, as holdline's formats do from their frozen modules.
import { Schema } from "effect";
import { defineFormats } from "../formats.js";
import { FixtureAdded, upgrade as upgradeAdded } from "./currentAdded.js";
import { FixtureRenamed, upgrade as upgradeRenamed } from "./currentRenamed.js";
import { FixtureAddedV010 } from "./frozenAdded.js";
import { FixtureRenamedV010 } from "./frozenRenamed.js";

export { FixtureAdded } from "./currentAdded.js";
export { FixtureRenamed, upgrade as upgradeRenamed } from "./currentRenamed.js";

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
      frozen: [kit.frozen({ stamp: "0.1.0", shape: FixtureRenamedV010, upgrade: upgradeRenamed })],
    }),
    "fixture-added": kit.written({
      name: "fixture-added",
      stamp: "0.3.0",
      shape: FixtureAdded,
      comment: null,
      frozen: [kit.frozen({ stamp: "0.1.0", shape: FixtureAddedV010, upgrade: upgradeAdded })],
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
