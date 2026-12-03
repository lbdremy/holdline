import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Result, Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { defineFormats } from "./formats.js";
import { holdline } from "./holdline.js";
import { fixtures } from "./testing/fixtureFormats.js";
import { FixtureRenamedV010 } from "./testing/frozenRenamed.js";
import {
  checkHistory,
  digestOf,
  frozenModulePath,
  readLock,
  recordsNoStamp,
  repositoryModules,
} from "./testing/history.js";

const ROOT = path.join(import.meta.dirname, "../..");

const FROZEN_RENAMED = path.join(import.meta.dirname, "testing/frozenRenamed.ts");

const FROZEN_FILES: Readonly<Record<string, string>> = {
  "fixture-renamed 0.1.0": FROZEN_RENAMED,
  "fixture-added 0.1.0": path.join(import.meta.dirname, "testing/frozenAdded.ts"),
};

/** The source of the fixtures' frozen module of a (format, stamp). */
function fixtureSource(format: string, stamp: string): string | undefined {
  const file = FROZEN_FILES[`${format} ${stamp}`];
  return file === undefined ? undefined : readFileSync(file, "utf8");
}

/** The digest of the fixtures' frozen module of `format` at 0.1.0. */
function fixtureDigest(format: string): string {
  return digestOf(fixtureSource(format, "0.1.0") ?? "");
}

const NO_SHAPE = (): undefined => undefined;

/** A lock that records both frozen fixture shapes. */
const FIXTURE_LOCK = {
  formats: {
    "fixture-renamed": { "0.1.0": fixtureDigest("fixture-renamed") },
    "fixture-added": { "0.1.0": fixtureDigest("fixture-added") },
  },
};

const EMPTY_LOCK = { formats: {} };

/** The messages of the fixtures' failures against `lock`. */
function fixtureFailures(
  lock: Parameters<typeof checkHistory>[0]["lock"],
  sourceOf = fixtureSource,
): readonly string[] {
  return checkHistory({ registry: fixtures, lock, sourceOf, shapeOf: NO_SHAPE }).map(
    ({ message }) => message,
  );
}

/** The fixtures' sources, with a field added to the text of `fixture-renamed`'s module. */
function editedSource(format: string, stamp: string): string | undefined {
  const source = fixtureSource(format, stamp);
  return format === "fixture-renamed"
    ? source?.replace("path:", "extra: Schema.String, path:")
    : source;
}

/** The written formats of `registry` that must still be stamped 0.1.0 and are not. */
function stampedAheadOfRelease(
  registry: Pick<typeof holdline, "formats">,
  lock: Parameters<typeof recordsNoStamp>[0],
): readonly string[] {
  if (!recordsNoStamp(lock)) {
    return [];
  }
  return registry.formats.flatMap((format) =>
    format.kind === "written" && format.stamp !== "0.1.0" ? [format.name] : [],
  );
}

describe("holdline's formats against the committed history.lock.json", () => {
  const committed = Result.getOrThrow(
    readLock(readFileSync(path.join(ROOT, "history.lock.json"), "utf8")),
  );

  test("every released shape is unchanged, and every frozen shape is locked", async () => {
    const modules = await repositoryModules(ROOT, committed);
    expect(checkHistory({ registry: holdline, lock: committed, ...modules })).toStrictEqual([]);
  });

  test("stamps every written format at 0.1.0 while the lock records no stamp", () => {
    expect(stampedAheadOfRelease(holdline, committed)).toStrictEqual([]);
  });

  test("the 0.1.0 rule holds exactly while no stamp is recorded", () => {
    expect(stampedAheadOfRelease(fixtures, EMPTY_LOCK)).toStrictEqual([
      "fixture-renamed",
      "fixture-added",
    ]);
    expect(stampedAheadOfRelease(fixtures, { formats: { any: {} } })).toHaveLength(2);
    expect(stampedAheadOfRelease(fixtures, FIXTURE_LOCK)).toStrictEqual([]);
  });
});

describe("a released shape cannot be edited", () => {
  test("a lock that records both frozen shapes with their digests passes", () => {
    expect(fixtureFailures(FIXTURE_LOCK)).toStrictEqual([]);
  });

  test("an edited locked shape fails, naming its format and stamp", () => {
    expect(fixtureFailures(FIXTURE_LOCK, editedSource)).toStrictEqual([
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
    expect(fixtureFailures(FIXTURE_LOCK, NO_SHAPE)).toStrictEqual([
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

describe("the current shape at a locked stamp", () => {
  const SOURCE = "the frozen module's source";
  const lock = {
    formats: {
      ...FIXTURE_LOCK.formats,
      "fixture-renamed": {
        ...FIXTURE_LOCK.formats["fixture-renamed"],
        "0.3.0": digestOf(SOURCE),
      },
    },
  };

  const sourceOf = (format: string, stamp: string): string | undefined =>
    stamp === "0.3.0" ? SOURCE : fixtureSource(format, stamp);

  /** The failures when `shapeOf` gives the shape of the module frozen at 0.3.0. */
  const against = (shapeOf: () => unknown): readonly string[] =>
    checkHistory({ registry: fixtures, lock, sourceOf, shapeOf }).map(({ message }) => message);

  test("passes when it is the shape frozen at that stamp, written apart", () => {
    const same = Schema.Struct({
      entries: Schema.Array(
        Schema.Struct({ file: Schema.String, count: Schema.Number, reason: Schema.String }),
      ),
    });
    expect(against(() => same)).toStrictEqual([]);
  });

  test("fails when it changed since, naming the format and the stamp", () => {
    expect(against(() => FixtureRenamedV010)).toStrictEqual([
      "fixture-renamed 0.3.0: the current shape differs from the one frozen at this stamp; a change takes a new stamp.",
    ]);
  });

  test("fails when the frozen module exports no single schema", () => {
    expect(against(NO_SHAPE)).toStrictEqual([
      "fixture-renamed 0.3.0: its frozen module does not export exactly one schema.",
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
  const source = readFileSync(FROZEN_RENAMED, "utf8");

  test("is the same for the same text, and differs when one character does", () => {
    expect(digestOf(readFileSync(FROZEN_RENAMED, "utf8"))).toBe(digestOf(source));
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
  const text = `export { FixtureRenamedV010 } from ${JSON.stringify(FROZEN_RENAMED)};\n`;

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

  test("give the source and the shape of a locked stamp, and nothing where no module is", async () => {
    const lock = {
      formats: { released: { "0.1.0": digestOf(text), "0.2.0": digestOf(text) } },
    };
    const modules = await repositoryModules(root, lock);
    expect(modules.sourceOf("released", "0.1.0")).toBe(text);
    expect(modules.shapeOf("released", "0.1.0")).toBe(FixtureRenamedV010);
    expect(modules.sourceOf("released", "0.2.0")).toBeUndefined();
    expect(modules.shapeOf("released", "0.2.0")).toBeUndefined();
  });
});
