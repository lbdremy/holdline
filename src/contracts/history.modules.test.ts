// The history lock pins a released shape by its frozen module's source, not by a JSON Schema derived
// from it, which leaves out a filter with no JSON Schema form. So once a stamp is locked, what the
// format reads at that stamp must be its frozen module's export itself: its current shape, each
// frozen shape, and the upgrade from the stamp before, which that module exports beside its shape.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Result, Schema } from "effect";
import { describe, expect, test } from "vitest";
import { defineFormats } from "./formats.js";
import { oxlintBaseline } from "./oxlintBaseline.js";
import { FixtureRenamed, fixtures, upgradeRenamed } from "./testing/fixtureFormats.js";
import {
  FIXTURE_LOCK,
  FROZEN_RENAMED_FILE,
  RELEASED_LOCK,
  fixtureFailures,
  fixtureModules,
} from "./testing/fixtureModules.js";
import { FixtureRenamedV010 } from "./testing/frozenRenamed.js";
import { checkHistory, digestOf, readLock, repositoryModules } from "./testing/history.js";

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

describe("the current shape at a locked stamp", () => {
  /** The fixtures' modules, with what `exported` gives as the shape of `fixture-renamed`'s module
   *  at 0.3.0. */
  const exportingAt030 =
    (exported: () => unknown) =>
    (format: string, stamp: string): unknown =>
      format === "fixture-renamed" && stamp === "0.3.0"
        ? exported()
        : fixtureModules.shapeOf(format, stamp);

  /** The failures of the released 0.3.0 shapes, in the cycle that opened 0.4.0. */
  const releasedFailures = (modules: Parameters<typeof fixtureFailures>[1]): readonly string[] =>
    fixtureFailures(RELEASED_LOCK, modules, { opened: "0.4.0" });

  /** Why a shape edited at its locked stamp fails, in the cycle that opened `opened`. */
  const edited = (format: string, stamp: string, opened: string): string =>
    `${format} ${stamp}: the current shape must be the one its frozen module exports; a change takes the opened version's stamp, ${opened}, in src/contracts/frozen/${format}/v${opened}.ts, which exports the upgrade from ${stamp}.`;

  test("passes when it is the one its frozen module exports", () => {
    expect(releasedFailures({})).toStrictEqual([]);
  });

  test("fails when it is not, even written apart field for field, naming the format and the stamp", () => {
    const apart = Schema.Struct({
      entries: Schema.Array(
        Schema.Struct({ file: Schema.String, count: Schema.Number, reason: Schema.String }),
      ),
    });
    expect(releasedFailures({ shapeOf: exportingAt030(() => apart) })).toStrictEqual([
      edited("fixture-renamed", "0.3.0", "0.4.0"),
    ]);
  });

  test("fails in a patch cycle naming the minor to open, the one a format change can take", () => {
    const apart = Schema.Struct({ entries: Schema.Array(Schema.Struct({ file: Schema.String })) });
    const modules = { shapeOf: exportingAt030(() => apart) };
    expect(fixtureFailures(RELEASED_LOCK, modules, { opened: "0.3.1" })).toStrictEqual([
      "fixture-renamed 0.3.0: the current shape must be the one its frozen module exports; a format changes only in a minor or major release; open 0.4.0 with `pnpm release:open 0.4.0`.",
    ]);
  });

  test("fails when it gained a filter that leaves its JSON Schema as it was", () => {
    const Released = Schema.Struct({ file: Schema.String });
    const tightened = Released.check(Schema.makeFilter(({ file }) => file.length > 0));
    // The blind spot the check closes: Effect leaves out a filter with no JSON Schema form.
    expect(Schema.toJsonSchemaDocument(tightened)).toStrictEqual(
      Schema.toJsonSchemaDocument(Released),
    );
    const source = "the source of the module frozen at 0.1.0";
    const registry = defineFormats((kit) => ({
      written: {
        tightened: kit.written({
          name: "tightened",
          stamp: "0.1.0",
          shape: tightened,
          comment: null,
          frozen: [],
        }),
      },
      read: {},
    }));
    const lock = { formats: { tightened: { "0.1.0": digestOf(source) } } };
    const modules = { sourceOf: (): string => source, shapeOf: (): unknown => Released };
    expect(fixtureFailures(lock, modules, { registry, opened: "0.2.0" })).toStrictEqual([
      edited("tightened", "0.1.0", "0.2.0"),
    ]);
  });

  test("fails when the frozen module exports no single schema", () => {
    expect(releasedFailures({ shapeOf: exportingAt030(NO_SHAPE) })).toStrictEqual([
      "fixture-renamed 0.3.0: its frozen module does not export exactly one schema.",
    ]);
  });
});

describe("a frozen shape and its upgrade come from the frozen modules", () => {
  /** The fixture registry, with `fixture-renamed`'s frozen 0.1.0 entry taking its shape and its
   *  upgrade from the modules, or one of them from the definition. */
  const renamedWith = (
    frozen: "the modules" | "a copied shape" | "an upgrade of its own",
  ): Parameters<typeof checkHistory>[0]["registry"] =>
    defineFormats((kit) => ({
      written: {
        "fixture-renamed": kit.written({
          name: "fixture-renamed",
          stamp: "0.3.0",
          shape: FixtureRenamed,
          comment: null,
          frozen: [
            kit.frozen({
              stamp: "0.1.0",
              shape:
                frozen === "a copied shape"
                  ? Schema.Struct({ entries: FixtureRenamedV010.fields.entries })
                  : FixtureRenamedV010,
              upgrade:
                frozen === "an upgrade of its own"
                  ? (older): typeof FixtureRenamed.Type => upgradeRenamed(older)
                  : upgradeRenamed,
            }),
          ],
        }),
        "fixture-added": fixtures.parse["fixture-added"],
      },
      read: {},
    }));

  test("a frozen shape other than its module's export fails, naming the format and the stamp", () => {
    expect(
      fixtureFailures(FIXTURE_LOCK, {}, { registry: renamedWith("a copied shape") }),
    ).toStrictEqual([
      "fixture-renamed 0.1.0: the frozen shape must be the one its frozen module exports.",
    ]);
  });

  test("an upgrade written in the definition fails once the stamp it reads into is locked", () => {
    const registry = renamedWith("an upgrade of its own");
    expect(fixtureFailures(FIXTURE_LOCK, {}, { registry })).toStrictEqual([]);
    expect(fixtureFailures(RELEASED_LOCK, {}, { registry })).toStrictEqual([
      "fixture-renamed 0.1.0: its upgrade must be the one the frozen module of 0.3.0 exports.",
    ]);
  });

  test("the upgrade the module of the next stamp exports passes", () => {
    const registry = renamedWith("the modules");
    expect(fixtureFailures(RELEASED_LOCK, {}, { registry })).toStrictEqual([]);
  });
});

describe("a change to a released format", () => {
  const committed = Result.getOrThrow(
    readLock(readFileSync(path.join(ROOT, "history.lock.json"), "utf8")),
  );
  const lock = { formats: { "oxlint-baseline": { ...committed.formats["oxlint-baseline"] } } };
  const Released = oxlintBaseline.shape;
  const Extended = Schema.Struct({ ...Released.fields, owner: Schema.String });
  const upgrade = (older: typeof Released.Type): typeof Extended.Type => ({ ...older, owner: "" });

  /** What the module the change adds at 0.2.0 exports, else what the released one does. */
  const at020 = (stamp: string, added: unknown, released: unknown): unknown =>
    stamp === "0.2.0" ? added : released;

  /** The source of a released module. No module of 0.2.0 is on disk: any text stands for its
   *  source, which no digest pins yet. */
  const sourceWith020 = (source: string | undefined): string => source ?? "the module of 0.2.0";

  test("made in place fails, naming the stamp, the module and the upgrade it takes", async () => {
    const registry = defineFormats((kit) => ({
      written: { "oxlint-baseline": kit.written({ ...oxlintBaseline, shape: Extended }) },
      read: {},
    }));
    const modules = await repositoryModules(ROOT, lock, registry);
    const failures = checkHistory({ registry, lock, opened: "0.2.0", ...modules });
    expect(failures.map(({ message }) => message)).toStrictEqual([
      "oxlint-baseline 0.1.0: the current shape must be the one its frozen module exports; a change takes the opened version's stamp, 0.2.0, in src/contracts/frozen/oxlint-baseline/v0.2.0.ts, which exports the upgrade from 0.1.0.",
    ]);
  });

  test("taken under the opened version passes, its new stamp not locked", async () => {
    const registry = defineFormats((kit) => ({
      written: {
        "oxlint-baseline": kit.written({
          ...oxlintBaseline,
          stamp: "0.2.0",
          shape: Extended,
          frozen: [kit.frozen({ stamp: "0.1.0", shape: Released, upgrade })],
        }),
      },
      read: {},
    }));
    const released = await repositoryModules(ROOT, lock, registry);
    const failures = checkHistory({
      registry,
      lock,
      opened: "0.2.0",
      sourceOf: (format, stamp) => sourceWith020(released.sourceOf(format, stamp)),
      shapeOf: (format, stamp) => at020(stamp, Extended, released.shapeOf(format, stamp)),
      upgradeOf: (format, stamp) => at020(stamp, upgrade, released.upgradeOf(format, stamp)),
    });
    expect(failures).toStrictEqual([]);
  });
});
