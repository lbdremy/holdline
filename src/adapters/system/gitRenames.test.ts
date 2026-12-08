// What git prints for `diff --name-status -z -M --diff-filter=R`, read as renames: the triples it
// holds, and the failure naming the shape of anything else, for any text.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { parseRenames } from "./gitRenames.js";

describe("parseRenames", () => {
  test("reads each NUL-ended triple of a status, the old path and the new one", () => {
    expect(parseRenames("R100\0src/a.ts\0src/b.ts\0R087\0c d.ts\0e\nf.ts\0")).toStrictEqual({
      ok: true,
      renames: [
        { from: "src/a.ts", to: "src/b.ts" },
        { from: "c d.ts", to: "e\nf.ts" },
      ],
    });
  });

  test("reads nothing as no rename", () => {
    expect(parseRenames("")).toStrictEqual({ ok: true, renames: [] });
  });

  test.each([
    { text: "R100\0a.ts\0b.ts", found: "no final NUL" },
    { text: "R100\0a.ts\0", found: "2 fields" },
    { text: "M\0a.ts\0b.ts\0", found: "status `M`" },
    { text: "R\0a.ts\0b.ts\0", found: "status `R`" },
    { text: "R100\0\0b.ts\0", found: "status `R100`" },
    { text: "\0", found: "1 fields" },
  ])("answers the shape found for $text", ({ text, found }) => {
    const read = parseRenames(text);
    expect(read).toMatchObject({ ok: false });
    expect(read).toHaveProperty("message", expect.stringContaining(found));
  });

  test("answers a list or a failure for any text, never throwing", () => {
    fc.assert(
      fc.property(
        fc.string({ unit: fc.constantFrom("\0", "R", "1", "0", "a", "/", "\n", " ") }),
        (text) => {
          const read = parseRenames(text);
          expect(read.ok).toBeTypeOf("boolean");
        },
      ),
      { seed: 20_261_208, numRuns: 500 },
    );
  });

  test("gives back every triple it was built from", () => {
    const path = fc.string({ minLength: 1, unit: fc.constantFrom("a", "b", "/", " ", "\n", ".") });
    fc.assert(
      fc.property(fc.array(fc.tuple(path, path)), (pairs) => {
        const text = pairs.map(([from, to]) => `R100\0${from}\0${to}\0`).join("");
        const renames = pairs.map(([from, to]) => ({ from, to }));
        expect(parseRenames(text)).toStrictEqual({ ok: true, renames });
      }),
      { seed: 20_261_208 },
    );
  });
});
