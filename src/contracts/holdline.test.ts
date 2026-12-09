import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import type { FormatDescriptor } from "./format.js";
import { defineFormats } from "./formats.js";
import { holdline } from "./holdline.js";
import * as door from "./index.js";
import { fixtures } from "./testing/fixtureFormats.js";

/** The anchored stamp URL grammar of spec §8, the format's name captured. */
const STAMP_GRAMMAR =
  /^https:\/\/unpkg\.com\/@lbdremy\/holdline@\d+\.\d+\.\d+\/json\/(?<format>[^/]+)\.schema\.json$/u;

/** The format a stamp URL names under the grammar, or null when it does not follow it. */
function stampedFormat(url: string): string | null {
  return STAMP_GRAMMAR.exec(url)?.groups?.["format"] ?? null;
}

/** The written formats among `formats`, each with its stamp URL. */
function written(
  formats: readonly FormatDescriptor[],
): readonly { readonly name: string; readonly url: string }[] {
  return formats.flatMap((format) => (format.kind === "written" ? [format] : []));
}

describe("the @lbdremy/holdline/schemas door", () => {
  test("exposes holdline's formats: the registry of holdline.ts, and nothing else", () => {
    expect(door.formats).toStrictEqual(holdline.formats);
    expect(door.parseDocument).toBe(holdline.parseDocument);
    expect(Object.keys(door.parse)).toStrictEqual(Object.keys(holdline.parse));
  });

  // The 0.1.0 stamp of an unreleased format depends on the history lock: history.test.ts holds it.
  test("stamps every written format with its own name", () => {
    for (const format of written(door.formats)) {
      expect(stampedFormat(format.url)).toBe(format.name);
    }
  });

  test("names every written fixture format by the grammar, with its own name", () => {
    const urls = written(fixtures.formats);
    expect(urls).toHaveLength(2);
    for (const format of urls) {
      expect(stampedFormat(format.url)).toBe(format.name);
      expect(stampedFormat(format.url)).not.toBe("another-format");
    }
  });
});

// Each definition below is called from an arrow typed `(): unknown`: in `expect`'s own generic
// context, the compiler would infer the read formats' names from the written ones'.
describe("defineFormats refuses a defect in the definitions it is given", () => {
  const Body = Schema.Struct({ file: Schema.String });

  /** Defines `late` at `stamp`, with a frozen shape at each of `frozen`. */
  const late =
    ({ stamp, frozen }: { readonly stamp: string; readonly frozen: readonly string[] }) =>
    (): unknown =>
      defineFormats((kit) => ({
        written: {
          late: kit.written({
            name: "late",
            stamp,
            shape: Body,
            comment: null,
            frozen: frozen.map((older) =>
              kit.frozen({ stamp: older, shape: Body, upgrade: (value) => value }),
            ),
          }),
        },
        read: {},
      }));

  test("accepts frozen stamps below the current one", () => {
    expect(late({ stamp: "0.3.0", frozen: ["0.1.0", "0.2.9"] })).not.toThrow();
  });

  test.each([
    ["a frozen stamp equal to the current one", { stamp: "0.3.0", frozen: ["0.3.0"] }],
    ["a frozen stamp above the current one", { stamp: "0.3.0", frozen: ["0.4.0"] }],
    ["a frozen stamp that is not X.Y.Z", { stamp: "0.3.0", frozen: ["0.1"] }],
  ])("refuses %s", (_case, definition) => {
    expect(late(definition)).toThrow(/is not a stamp below its current stamp 0\.3\.0/u);
  });

  test("refuses a frozen stamp given twice", () => {
    expect(late({ stamp: "0.3.0", frozen: ["0.1.0", "0.1.0"] })).toThrow(/0\.1\.0 is given twice/u);
  });

  test.each(["0.1.0-rc.1", "0.01.0"])("refuses a current stamp %j that is not X.Y.Z", (stamp) => {
    expect(late({ stamp, frozen: [] })).toThrow(`"${stamp}" is not X.Y.Z`);
  });

  test("refuses a frozen stamp with a leading zero", () => {
    expect(late({ stamp: "0.3.0", frozen: ["0.01.0"] })).toThrow(
      /"0\.01\.0" is not a stamp below its current stamp 0\.3\.0/u,
    );
  });

  test("refuses two formats of one name", () => {
    expect((): unknown =>
      defineFormats((kit) => ({
        written: {
          twice: kit.written({
            name: "twice",
            stamp: "0.1.0",
            shape: Body,
            comment: null,
            frozen: [],
          }),
        },
        read: { twice: kit.read({ name: "twice", shape: Body, accepts: "Tool 1" }) },
      })),
    ).toThrow(/Two formats are named twice/u);
  });

  test("refuses a name the grammar refuses", () => {
    expect((): unknown =>
      defineFormats((kit) => ({
        written: {},
        read: { Upper: kit.read({ name: "Upper", shape: Body, accepts: "Tool 1" }) },
      })),
    ).toThrow(/not a format's name/u);
  });
});
