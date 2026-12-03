// The history lock pins a released shape by its frozen module's source, not by a JSON Schema derived
// from it, which leaves out a filter with no JSON Schema form. So once a stamp is locked, what the
// format reads at that stamp must be its frozen module's export itself: its current shape, each
// frozen shape, and the upgrade from the stamp before, which that module exports beside its shape.
import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import { defineFormats } from "./formats.js";
import { FixtureRenamed, fixtures, upgradeRenamed } from "./testing/fixtureFormats.js";
import {
  FIXTURE_LOCK,
  RELEASED_LOCK,
  fixtureFailures,
  fixtureModules,
} from "./testing/fixtureModules.js";
import { FixtureRenamedV010 } from "./testing/frozenRenamed.js";
import { digestOf } from "./testing/history.js";

const NO_SHAPE = (): undefined => undefined;

describe("the current shape at a locked stamp", () => {
  /** The fixtures' modules, with what `exported` gives as the shape of the module at 0.3.0. */
  const exportingAt030 =
    (exported: () => unknown) =>
    (format: string, stamp: string): unknown =>
      stamp === "0.3.0" ? exported() : fixtureModules.shapeOf(format, stamp);

  test("passes when it is the one its frozen module exports", () => {
    expect(fixtureFailures(RELEASED_LOCK)).toStrictEqual([]);
  });

  test("fails when it is not, even written apart field for field, naming the format and the stamp", () => {
    const apart = Schema.Struct({
      entries: Schema.Array(
        Schema.Struct({ file: Schema.String, count: Schema.Number, reason: Schema.String }),
      ),
    });
    expect(fixtureFailures(RELEASED_LOCK, { shapeOf: exportingAt030(() => apart) })).toStrictEqual([
      "fixture-renamed 0.3.0: the current shape must be the one its frozen module exports; a change takes a new stamp.",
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
    expect(fixtureFailures(lock, modules, registry)).toStrictEqual([
      "tightened 0.1.0: the current shape must be the one its frozen module exports; a change takes a new stamp.",
    ]);
  });

  test("fails when the frozen module exports no single schema", () => {
    expect(fixtureFailures(RELEASED_LOCK, { shapeOf: exportingAt030(NO_SHAPE) })).toStrictEqual([
      "fixture-renamed 0.3.0: its frozen module does not export exactly one schema.",
    ]);
  });
});

describe("a frozen shape and its upgrade come from the frozen modules", () => {
  /** The fixture registry, with `fixture-renamed`'s frozen 0.1.0 entry taking its shape and its
   *  upgrade from the modules, or one of them from the definition. */
  const renamedWith = (
    frozen: "the modules" | "a copied shape" | "an upgrade of its own",
  ): Parameters<typeof fixtureFailures>[2] =>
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
    expect(fixtureFailures(FIXTURE_LOCK, {}, renamedWith("a copied shape"))).toStrictEqual([
      "fixture-renamed 0.1.0: the frozen shape must be the one its frozen module exports.",
    ]);
  });

  test("an upgrade written in the definition fails once the stamp it reads into is locked", () => {
    const registry = renamedWith("an upgrade of its own");
    expect(fixtureFailures(FIXTURE_LOCK, {}, registry)).toStrictEqual([]);
    expect(fixtureFailures(RELEASED_LOCK, {}, registry)).toStrictEqual([
      "fixture-renamed 0.1.0: its upgrade must be the one the frozen module of 0.3.0 exports.",
    ]);
  });

  test("the upgrade the module of the next stamp exports passes", () => {
    expect(fixtureFailures(RELEASED_LOCK, {}, renamedWith("the modules"))).toStrictEqual([]);
  });
});
