import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Result, Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { defineFormats } from "./formats.js";
import { holdline } from "./holdline.js";
import { FixtureRenamed, upgradeRenamed } from "./testing/fixtureFormats.js";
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
  repositoryModules,
} from "./testing/history.js";

const ROOT = path.join(import.meta.dirname, "../..");

const NO_SHAPE = (): undefined => undefined;

/** The fixtures' sources, with a field added to the text of `fixture-renamed`'s module. */
function editedSource(format: string, stamp: string): string | undefined {
  const source = fixtureModules.sourceOf(format, stamp);
  return format === "fixture-renamed"
    ? source?.replace("path:", "extra: Schema.String, path:")
    : source;
}

/** The fixtures' sources, without the modules of the stamp 0.1.0. */
function without010(format: string, stamp: string): string | undefined {
  return stamp === "0.1.0" ? undefined : fixtureModules.sourceOf(format, stamp);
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

/** The version `package.json` names: the opened version. */
const VERSION = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ version: Schema.String })),
)(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

describe("holdline's formats against the committed history.lock.json", () => {
  const committed = Result.getOrThrow(
    readLock(readFileSync(path.join(ROOT, "history.lock.json"), "utf8")),
  );

  test("every released shape is unchanged, and every frozen shape is locked", async () => {
    const modules = await repositoryModules(ROOT, committed, holdline);
    const input = { registry: holdline, lock: committed, opened: VERSION, ...modules };
    expect(checkHistory(input)).toStrictEqual([]);
  });

  test("an edit to the text of one frozen module fails, naming its format and stamp", async () => {
    const modules = await repositoryModules(ROOT, committed, holdline);
    expect(modules.sourceOf("oxlint-baseline", "0.1.0")).toContain(RELEASED_FIELD);
    const sourceOf = withFieldAdded(modules.sourceOf);
    const failures = checkHistory({
      registry: holdline,
      lock: committed,
      opened: VERSION,
      ...modules,
      sourceOf,
    });
    expect(failures.map(({ message }) => message)).toStrictEqual([
      "oxlint-baseline 0.1.0: the frozen shape differs from its locked digest.",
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
    expect(fixtureFailures(FIXTURE_LOCK, { sourceOf: without010 })).toStrictEqual([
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

describe("an unreleased stamp", () => {
  /** The failures of a format `young` at `stamp`, locked nowhere, in the cycle that opened
   *  `opened`. Its module exports its shape, unless `exported` says otherwise. */
  function youngFailures(
    { stamp, opened }: { readonly stamp: string; readonly opened: string },
    exported: "its shape" | "another shape" | "no module" = "its shape",
  ): readonly string[] {
    const shape = Schema.Struct({ file: Schema.String });
    const registry = defineFormats((kit) => ({
      written: {
        young: kit.written({ name: "young", stamp, shape, comment: null, frozen: [] }),
      },
      read: {},
    }));
    return checkHistory({
      registry,
      lock: { formats: {} },
      opened,
      sourceOf: () => (exported === "no module" ? undefined : "the module's source"),
      shapeOf: () => (exported === "its shape" ? shape : Schema.Struct({ file: Schema.String })),
      upgradeOf: NO_SHAPE,
    }).map(({ message }) => message);
  }

  test.each([
    ["ahead of", "0.4.0"],
    ["behind", "0.1.0"],
  ])("fails %s the opened version, naming both", (_where, stamp) => {
    expect(youngFailures({ stamp, opened: "0.2.0" })).toStrictEqual([
      `young ${stamp}: an unreleased stamp is the opened version, 0.2.0.`,
    ]);
  });

  test.each([
    [
      "another shape than its module's export",
      "another shape" as const,
      "young 0.2.0: the current shape must be the one src/contracts/frozen/young/v0.2.0.ts exports.",
    ],
    [
      "no module",
      "no module" as const,
      "young 0.2.0: the current shape must be exported by src/contracts/frozen/young/v0.2.0.ts, which does not exist.",
    ],
  ])("fails with %s, naming the module's path", (_case, exported, message) => {
    expect(youngFailures({ stamp: "0.2.0", opened: "0.2.0" }, exported)).toStrictEqual([message]);
  });

  test("fails as a patch, naming the next minor to open", () => {
    expect(youngFailures({ stamp: "0.2.1", opened: "0.2.1" })).toStrictEqual([
      "young 0.2.1: a format changes only in a minor or major release; open 0.3.0 with `pnpm release:open 0.3.0`.",
    ]);
  });

  test.each(["0.2.0", "1.0.0"])("passes at %s, the opened version", (version) => {
    expect(youngFailures({ stamp: version, opened: version })).toStrictEqual([]);
  });

  test("none exists in a patch cycle whose every stamp is locked", () => {
    expect(fixtureFailures(RELEASED_LOCK, {}, { opened: "0.3.1" })).toStrictEqual([]);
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
    const modules = await repositoryModules(root, lock, { parse: {} });
    expect(modules.sourceOf("released", "0.1.0")).toBe(text);
    expect(modules.shapeOf("released", "0.1.0")).toBe(FixtureRenamed);
    expect(modules.upgradeOf("released", "0.1.0")).toBe(upgradeRenamed);
    expect(modules.sourceOf("released", "0.2.0")).toBeUndefined();
    expect(modules.shapeOf("released", "0.2.0")).toBeUndefined();
    expect(modules.upgradeOf("released", "0.2.0")).toBeUndefined();
  });

  test("give the same of a current stamp the lock does not record", async () => {
    const registry = {
      parse: {
        released: { kind: "written" as const, stamp: "0.1.0", shape: FixtureRenamed, frozen: [] },
      },
    };
    const modules = await repositoryModules(root, { formats: {} }, registry);
    expect(modules.sourceOf("released", "0.1.0")).toBe(text);
    expect(modules.shapeOf("released", "0.1.0")).toBe(FixtureRenamed);
    expect(modules.upgradeOf("released", "0.1.0")).toBe(upgradeRenamed);
  });
});
