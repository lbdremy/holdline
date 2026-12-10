// The fixture formats' modules, as the history lock's check reads holdline's frozen modules: each
// (format, stamp)'s source text and the shape and upgrade it exports. Shared by the lock's tests.
import { readFileSync } from "node:fs";
import path from "node:path";
import { FixtureAdded, upgrade as upgradeAdded } from "./currentAdded.js";
import { FixtureRenamed, upgrade as upgradeRenamed } from "./currentRenamed.js";
import { fixtures } from "./fixtureFormats.js";
import { FixtureAddedV010 } from "./frozenAdded.js";
import { FixtureRenamedV010 } from "./frozenRenamed.js";
import { checkHistory, digestOf } from "./history.js";

type CheckInput = Parameters<typeof checkHistory>[0];

/** The module of `fixture-renamed` at 0.1.0, its first stamp. */
export const FROZEN_RENAMED_FILE = path.join(import.meta.dirname, "frozenRenamed.ts");

/** The module of `fixture-renamed` at 0.3.0, its current stamp. */
export const CURRENT_RENAMED_FILE = path.join(import.meta.dirname, "currentRenamed.ts");

/** The fixtures' module of each (format, stamp): its file and what it exports. */
const MODULES: Readonly<
  Record<string, { readonly file: string; readonly shape: unknown; readonly upgrade?: unknown }>
> = {
  "fixture-renamed 0.1.0": { file: FROZEN_RENAMED_FILE, shape: FixtureRenamedV010 },
  "fixture-added 0.1.0": {
    file: path.join(import.meta.dirname, "frozenAdded.ts"),
    shape: FixtureAddedV010,
  },
  "fixture-renamed 0.3.0": {
    file: CURRENT_RENAMED_FILE,
    shape: FixtureRenamed,
    upgrade: upgradeRenamed,
  },
  "fixture-added 0.3.0": {
    file: path.join(import.meta.dirname, "currentAdded.ts"),
    shape: FixtureAdded,
    upgrade: upgradeAdded,
  },
};

/** The fixtures' modules, as the check reads them. */
export const fixtureModules: Pick<CheckInput, "sourceOf" | "shapeOf" | "upgradeOf"> = {
  sourceOf: (format, stamp) => {
    const module = MODULES[`${format} ${stamp}`];
    return module === undefined ? undefined : readFileSync(module.file, "utf8");
  },
  shapeOf: (format, stamp) => MODULES[`${format} ${stamp}`]?.shape,
  upgradeOf: (format, stamp) => MODULES[`${format} ${stamp}`]?.upgrade,
};

/** The digest of the fixtures' module of `format` at `stamp`. */
function fixtureDigest(format: string, stamp: string): string {
  return digestOf(fixtureModules.sourceOf(format, stamp) ?? "");
}

/** A lock that records both frozen fixture shapes, at 0.1.0. */
export const FIXTURE_LOCK = {
  formats: {
    "fixture-renamed": { "0.1.0": fixtureDigest("fixture-renamed", "0.1.0") },
    "fixture-added": { "0.1.0": fixtureDigest("fixture-added", "0.1.0") },
  },
};

/** A lock that also records both current stamps, 0.3.0, as released. */
export const RELEASED_LOCK = {
  formats: {
    ...FIXTURE_LOCK.formats,
    "fixture-renamed": {
      ...FIXTURE_LOCK.formats["fixture-renamed"],
      "0.3.0": fixtureDigest("fixture-renamed", "0.3.0"),
    },
    "fixture-added": {
      ...FIXTURE_LOCK.formats["fixture-added"],
      "0.3.0": fixtureDigest("fixture-added", "0.3.0"),
    },
  },
};

/** The messages of the failures of `registry` (the fixtures by default) against `lock`, its modules
 *  read as the fixtures' unless `modules` says otherwise, with `opened` the version `package.json`
 *  would name: by default the fixtures' current stamp. */
export function fixtureFailures(
  lock: CheckInput["lock"],
  modules: Partial<typeof fixtureModules> = {},
  { registry = fixtures, opened = "0.3.0" }: Partial<Pick<CheckInput, "registry" | "opened">> = {},
): readonly string[] {
  return checkHistory({ registry, lock, opened, ...fixtureModules, ...modules }).map(
    ({ message }) => message,
  );
}
