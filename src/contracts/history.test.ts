import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Result, Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { defineFormats } from "./formats.js";
import { holdline } from "./holdline.js";
import { FixtureRenamed, fixtures, upgradeRenamed } from "./testing/fixtureFormats.js";
import {
  CURRENT_RENAMED_FILE,
  FIXTURE_LOCK,
  FROZEN_RENAMED_FILE,
  RELEASED_LOCK,
  fixtureFailures,
  fixtureModules,
} from "./testing/fixtureModules.js";
import {
  checkHistory,
  digestOf,
  frozenModulePath,
  readLock,
  releasedUnlocked,
  repositoryModules,
} from "./testing/history.js";

const ROOT = path.join(import.meta.dirname, "../..");

const NO_SHAPE = (): undefined => undefined;

const EMPTY_LOCK = { formats: {} };

/** The fixtures' sources, with a field added to the text of `fixture-renamed`'s module. */
function editedSource(format: string, stamp: string): string | undefined {
  const source = fixtureModules.sourceOf(format, stamp);
  return format === "fixture-renamed"
    ? source?.replace("path:", "extra: Schema.String, path:")
    : source;
}

/** A field of the shape `oxlint-baseline` released at 0.1.0, as its frozen module's text has it. */
const RELEASED_FIELD = "reason: Schema.String,";

/** The sources `sourceOf` gives, with a field added to the text of `oxlint-baseline`'s module. */
function withFieldAdded(
  sourceOf: (format: string, stamp: string) => string | undefined,
): (format: string, stamp: string) => string | undefined {
  return (format, stamp) => {
    const source = sourceOf(format, stamp);
    return format === "oxlint-baseline"
      ? source?.replace(RELEASED_FIELD, `${RELEASED_FIELD} owner: Schema.String,`)
      : source;
  };
}

/** holdline's written formats, as `<format> <stamp>`. */
const WRITTEN = holdline.formats.flatMap((format) =>
  format.kind === "written" ? [`${format.name} ${format.stamp}`] : [],
);

/** The version `package.json` names: the holdline last released, or the one a release commit sets. */
const VERSION = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ version: Schema.String })),
)(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

describe("holdline's formats against the committed history.lock.json", () => {
  const committed = Result.getOrThrow(
    readLock(readFileSync(path.join(ROOT, "history.lock.json"), "utf8")),
  );

  test("every released shape is unchanged, and every frozen shape is locked", async () => {
    const modules = await repositoryModules(ROOT, committed);
    expect(checkHistory({ registry: holdline, lock: committed, ...modules })).toStrictEqual([]);
  });

  test("an edit to the text of one frozen module fails, naming its format and stamp", async () => {
    const modules = await repositoryModules(ROOT, committed);
    expect(modules.sourceOf("oxlint-baseline", "0.1.0")).toContain(RELEASED_FIELD);
    const sourceOf = withFieldAdded(modules.sourceOf);
    const failures = checkHistory({ registry: holdline, lock: committed, ...modules, sourceOf });
    expect(failures.map(({ message }) => message)).toStrictEqual([
      "oxlint-baseline 0.1.0: the frozen shape differs from its locked digest.",
    ]);
  });

  test("locks the current stamp of every written format released at or below package.json's version", () => {
    expect(releasedUnlocked(holdline, committed, VERSION)).toStrictEqual([]);
  });

  test("holds a released stamp to the lock and leaves a stamp not released yet free", () => {
    expect(WRITTEN).toHaveLength(7);
    // The gap this lock closes: 0.1.0 released with nothing locked.
    expect(releasedUnlocked(holdline, EMPTY_LOCK, "0.1.0")).toStrictEqual(WRITTEN);
    expect(releasedUnlocked(holdline, EMPTY_LOCK, "0.0.0")).toStrictEqual([]);
    expect(releasedUnlocked(fixtures, FIXTURE_LOCK, "0.2.0")).toStrictEqual([]);
    expect(releasedUnlocked(fixtures, FIXTURE_LOCK, "0.3.0")).toStrictEqual([
      "fixture-renamed 0.3.0",
      "fixture-added 0.3.0",
    ]);
    expect(releasedUnlocked(fixtures, RELEASED_LOCK, "0.3.0")).toStrictEqual([
      "fixture-added 0.3.0",
    ]);
  });
});

describe("a released shape cannot be edited", () => {
  test("a lock that records both frozen shapes with their digests passes", () => {
    expect(fixtureFailures(FIXTURE_LOCK)).toStrictEqual([]);
  });

  test("an edited locked shape fails, naming its format and stamp", () => {
    expect(fixtureFailures(FIXTURE_LOCK, { sourceOf: editedSource })).toStrictEqual([
      "fixture-renamed 0.1.0: the frozen shape differs from its locked digest.",
    ]);
  });

  test("a frozen shape missing from the lock fails, naming it", () => {
    const lock = { formats: { "fixture-added": FIXTURE_LOCK.formats["fixture-added"] } };
    expect(fixtureFailures(lock)).toStrictEqual([
      "fixture-renamed 0.1.0: the frozen shape is missing from the lock.",
    ]);
  });

  test("a locked shape whose module is gone fails", () => {
    expect(fixtureFailures(FIXTURE_LOCK, { sourceOf: NO_SHAPE })).toStrictEqual([
      "fixture-renamed 0.1.0: the lock records it, but its frozen module is missing.",
      "fixture-added 0.1.0: the lock records it, but its frozen module is missing.",
    ]);
  });

  test.each([
    [
      "a format the registry no longer has",
      { "fixture-gone": { "0.1.0": digestOf("") } },
      "fixture-gone 0.1.0: the lock records it, but there is no such written format.",
    ],
    [
      "a read format",
      { "fixture-report": { "0.1.0": digestOf("") } },
      "fixture-report 0.1.0: the lock records it, but there is no such written format.",
    ],
    [
      "a stamp its format no longer reads",
      {
        "fixture-renamed": {
          ...FIXTURE_LOCK.formats["fixture-renamed"],
          "0.2.0": digestOf(""),
        },
      },
      "fixture-renamed 0.2.0: the lock records it, but the format no longer reads that stamp.",
    ],
  ])("fails on %s", (_case, formats, message) => {
    expect(fixtureFailures({ formats: { ...FIXTURE_LOCK.formats, ...formats } })).toStrictEqual([
      message,
    ]);
  });
});

describe("before the first release, shapes change in place", () => {
  /** A registry of one written format at 0.1.0, with no frozen shape. */
  const unreleased = (keys: readonly string[]): Parameters<typeof checkHistory>[0] => ({
    registry: defineFormats((kit) => ({
      written: {
        young: kit.written({
          name: "young",
          stamp: "0.1.0",
          shape: Schema.Struct(Object.fromEntries(keys.map((key) => [key, Schema.String]))),
          comment: null,
          frozen: [],
        }),
      },
      read: {},
    })),
    lock: EMPTY_LOCK,
    sourceOf: NO_SHAPE,
    shapeOf: NO_SHAPE,
    upgradeOf: NO_SHAPE,
  });

  test.each([
    ["before", ["file"]],
    ["after", ["file", "reason"]],
  ])("an empty lock passes %s a shape changes in place", (_when, keys) => {
    expect(checkHistory(unreleased(keys))).toStrictEqual([]);
  });

  test("a frozen shape fails against an empty lock: it exists only after a release", () => {
    expect(fixtureFailures(EMPTY_LOCK)).toStrictEqual([
      "fixture-renamed 0.1.0: the frozen shape is missing from the lock.",
      "fixture-added 0.1.0: the frozen shape is missing from the lock.",
    ]);
  });
});

describe("the digest of a frozen module", () => {
  const source = readFileSync(FROZEN_RENAMED_FILE, "utf8");

  test("is the same for the same text, and differs when one character does", () => {
    expect(digestOf(readFileSync(FROZEN_RENAMED_FILE, "utf8"))).toBe(digestOf(source));
    expect(digestOf(source.replace("path", "pith"))).not.toBe(digestOf(source));
    expect(digestOf(`${source} `)).not.toBe(digestOf(source));
  });

  test("is sha256- and the digest in base64", () => {
    expect(digestOf("")).toBe("sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=");
  });
});

describe("the lock's decoder", () => {
  test.each([
    ["text that is not JSON", "{oops", /JSON/u],
    ["no formats", "{}", /formats/u],
    ["an unknown key", '{ "formats": {}, "more": 1 }', /more/u],
    ["a digest of another form", '{ "formats": { "a": { "0.1.0": "abc" } } }', /a.+0\.1\.0/su],
  ])("refuses %s, saying where", (_case, text, where) => {
    const refusal = Result.getOrThrow(Result.flip(readLock(text)));
    expect(refusal).toMatch(where);
  });
});

describe("the frozen modules of the repository", () => {
  const root = mkdtempSync(path.join(tmpdir(), "holdline-history-"));
  const module = path.join(root, frozenModulePath("released", "0.1.0"));
  const text = `export { FixtureRenamed, upgrade } from ${JSON.stringify(CURRENT_RENAMED_FILE)};\n`;

  beforeAll(() => {
    mkdirSync(path.dirname(module), { recursive: true });
    writeFileSync(module, text);
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  test("are found by the convention, 0.1.0 apart from 0.10.0", () => {
    expect(frozenModulePath("oxlint-baseline", "0.1.0")).toBe(
      "src/contracts/frozen/oxlint-baseline/v0.1.0.ts",
    );
    expect(frozenModulePath("oxlint-baseline", "0.10.0")).not.toBe(
      frozenModulePath("oxlint-baseline", "0.1.0"),
    );
  });

  test("give the source, the shape and the upgrade of a locked stamp, and nothing where no module is", async () => {
    const lock = {
      formats: { released: { "0.1.0": digestOf(text), "0.2.0": digestOf(text) } },
    };
    const modules = await repositoryModules(root, lock);
    expect(modules.sourceOf("released", "0.1.0")).toBe(text);
    expect(modules.shapeOf("released", "0.1.0")).toBe(FixtureRenamed);
    expect(modules.upgradeOf("released", "0.1.0")).toBe(upgradeRenamed);
    expect(modules.sourceOf("released", "0.2.0")).toBeUndefined();
    expect(modules.shapeOf("released", "0.2.0")).toBeUndefined();
    expect(modules.upgradeOf("released", "0.2.0")).toBeUndefined();
  });
});
