// The three formats the tsconfig commands bring: a baseline written and read back, the answer, and
// the configuration tsc prints, as each recorded release writes it or with a field moved.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { holdline } from "./holdline.js";

const RECORDED = path.join(import.meta.dirname, "testing/tsconfigResolved");

/** The releases whose output is recorded, and each recording's path. */
const recordings: readonly string[] = readdirSync(RECORDED).flatMap((release) =>
  readdirSync(path.join(RECORDED, release)).map((file) => path.join(release, file)),
);

const recorded = (file: string): string => readFileSync(path.join(RECORDED, file), "utf8");

const SCHEMA = "https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-baseline.schema.json";

const Text = fc.string({ maxLength: 12 });

/** The keys of the JSON object `text` holds, in order; none for any other JSON. */
function keysOf(text: string): readonly string[] {
  const value: unknown = JSON.parse(text);
  return typeof value === "object" && value !== null ? Object.keys(value) : [];
}

describe("tsconfig-baseline", () => {
  test("starts with $schema then $comment and is read back by parseDocument, at stamp 0.1.0", () => {
    fc.assert(
      fc.property(
        fc.array(Text, { maxLength: 4 }),
        fc.array(fc.record({ config: Text, option: Text, reason: Text }), { maxLength: 4 }),
        (configs, generated) => {
          // fast-check builds its records without a prototype; holdline reads plain objects.
          const value = { configs, entries: generated.map((item) => ({ ...item })) };
          const text = holdline.write("tsconfig-baseline", value);
          expect(keysOf(text).slice(0, 2)).toStrictEqual(["$schema", "$comment"]);
          expect(holdline.parseDocument(text)).toStrictEqual({
            ok: true,
            format: "tsconfig-baseline",
            stamp: "0.1.0",
            upgradedFrom: null,
            value,
          });
        },
      ),
      { seed: 20_261_206 },
    );
  });

  test("is stamped with the URL of its 0.1.0 JSON Schema and carries the spec's comment", () => {
    const text = holdline.write("tsconfig-baseline", { configs: [], entries: [] });
    const { comment } = holdline.parse["tsconfig-baseline"];
    expect(comment).toBe(
      "Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.",
    );
    const parsed: unknown = JSON.parse(text);
    expect(parsed).toStrictEqual({ $schema: SCHEMA, $comment: comment, configs: [], entries: [] });
  });

  test("refuses an option that is not text, naming its path", () => {
    const text = JSON.stringify({
      $schema: SCHEMA,
      configs: ["tsconfig.json"],
      entries: [{ config: "tsconfig.json", option: 7, reason: "debt" }],
    });
    expect(holdline.parseDocument(text)).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "entries[0].option" },
    });
  });
});

describe("tsconfig-answer", () => {
  test("is read back by parseDocument as written, at stamp 0.1.0", () => {
    const value = {
      tool: "tsconfig" as const,
      command: "check" as const,
      ok: false,
      config: "tsconfig.json",
      typescript: "7.0.2",
      looser: [{ option: "allowUnreachableCode", value: null, strictest: false }],
      stale: [{ option: "skipLibCheck", reason: "debt" }],
      unreasoned: [],
      baseline: { entries: 1, debt: 1 },
    };
    const text = holdline.write("tsconfig-answer", value);
    expect(keysOf(text)[0]).toBe("$schema");
    expect(holdline.parseDocument(text)).toMatchObject({ ok: true, value });
  });
});

describe("tsconfig-resolved", () => {
  test("has a recording of each fixture project", () => {
    expect(recordings).toHaveLength(3);
  });

  test.each(recordings)("reads the recorded %s", (file) => {
    expect(holdline.parse["tsconfig-resolved"](recorded(file))).toMatchObject({
      ok: true,
      format: "tsconfig-resolved",
      value: { compilerOptions: { strict: true, module: "nodenext" } },
    });
  });

  test("names the tsc release recorded as the one it accepts", () => {
    expect(holdline.parse["tsconfig-resolved"].accepts).toBe(
      `tsc ${readdirSync(RECORDED).join(", ")}`,
    );
  });

  test.each([
    {
      moved: "a strict that is a string",
      from: '"strict": true',
      to: '"strict": "yes"',
      path: "compilerOptions.strict",
    },
    {
      moved: "no compilerOptions",
      from: '"compilerOptions"',
      to: '"compilerOption"',
      path: "compilerOptions",
    },
  ])("is invalid with $moved, naming $path", ({ from, to, path: at }) => {
    const text = recorded("7.0.2/strictest.json");
    const moved = text.replace(from, to);
    expect(moved).not.toBe(text);
    expect(holdline.parse["tsconfig-resolved"](moved)).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: at },
    });
  });
});
