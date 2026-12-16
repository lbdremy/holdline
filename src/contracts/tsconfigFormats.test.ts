// The three formats the tsconfig commands bring: a baseline written and read back, and read from the
// release that wrote it, the answer, and the configuration tsc prints, as each recorded release
// writes it or with a field moved.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { holdline } from "./holdline.js";
import { writeTsconfigBaselineV010 } from "./testing/tsconfigBaselineV010.js";

const RECORDED = path.join(import.meta.dirname, "testing/tsconfigResolved");

/** The releases whose output is recorded, and each recording's path. */
const recordings: readonly string[] = readdirSync(RECORDED).flatMap((release) =>
  readdirSync(path.join(RECORDED, release)).map((file) => path.join(release, file)),
);

const recorded = (file: string): string => readFileSync(path.join(RECORDED, file), "utf8");

const SCHEMA_V010 = "https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-baseline.schema.json";
const SCHEMA_V030 = "https://unpkg.com/@lbdremy/holdline@0.3.0/json/tsconfig-baseline.schema.json";

const Text = fc.string({ maxLength: 12 });

/** The keys of the JSON object `text` holds, in order; none for any other JSON. */
function keysOf(text: string): readonly string[] {
  const value: unknown = JSON.parse(text);
  return typeof value === "object" && value !== null ? Object.keys(value) : [];
}

/** What holdline 0.2.0 writes for two configurations and three entries, byte for byte. */
const WRITTEN_V010 = `{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-baseline.schema.json",
  "$comment": "Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run \`holdline tsconfig prune\` to remove its entry; only the maintainer adds one, by hand, with its reason.",
  "configs": [
    "tsconfig.json",
    "tsconfig.test.json"
  ],
  "entries": [
    {
      "config": "tsconfig.json",
      "option": "erasableSyntaxOnly",
      "reason": "debt"
    },
    {
      "config": "tsconfig.json",
      "option": "skipLibCheck",
      "reason": "A dependency's types fail."
    },
    {
      "config": "tsconfig.test.json",
      "option": "skipLibCheck",
      "reason": "debt"
    }
  ]
}
`;

const TWO_CONFIGS = {
  configs: ["tsconfig.json", "tsconfig.test.json"],
  entries: [
    { config: "tsconfig.json", option: "erasableSyntaxOnly", reason: "debt" },
    { config: "tsconfig.json", option: "skipLibCheck", reason: "A dependency's types fail." },
    { config: "tsconfig.test.json", option: "skipLibCheck", reason: "debt" },
  ],
};

/** An entry of a 0.1.0 baseline. */
const entryOf = (
  config: string,
  option: string,
  reason = "debt",
): { readonly config: string; readonly option: string; readonly reason: string } => ({
  config,
  option,
  reason,
});

describe("tsconfig-baseline", () => {
  test("starts with $schema then $comment and is read back unchanged, at stamp 0.3.0", () => {
    fc.assert(
      fc.property(
        Text,
        fc.array(fc.record({ option: Text, reason: Text }), { maxLength: 4 }),
        (config, generated) => {
          // fast-check builds its records without a prototype; holdline reads plain objects.
          const value = { config, entries: generated.map((item) => ({ ...item })) };
          const text = holdline.write("tsconfig-baseline", value);
          expect(keysOf(text).slice(0, 2)).toStrictEqual(["$schema", "$comment"]);
          expect(JSON.parse(text)).toHaveProperty("$schema", SCHEMA_V030);
          expect(holdline.parseDocument(text)).toStrictEqual({
            ok: true,
            format: "tsconfig-baseline",
            stamp: "0.3.0",
            upgradedFrom: null,
            value,
          });
        },
      ),
      { seed: 20_261_206 },
    );
  });

  test("is stamped with the URL of its 0.3.0 JSON Schema and carries the spec's comment", () => {
    const value = { config: "tsconfig.json", entries: [] };
    const text = holdline.write("tsconfig-baseline", value);
    const { comment } = holdline.parse["tsconfig-baseline"];
    expect(comment).toBe(
      "Written by holdline: the compiler options this configuration keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.",
    );
    const parsed: unknown = JSON.parse(text);
    expect(parsed).toStrictEqual({ $schema: SCHEMA_V030, $comment: comment, ...value });
  });

  test("reads a 0.1.0 file listing only tsconfig.json as that configuration's value", () => {
    const text = writeTsconfigBaselineV010({
      configs: ["tsconfig.json"],
      entries: [
        entryOf("tsconfig.json", "erasableSyntaxOnly"),
        entryOf("tsconfig.json", "skipLibCheck", "A dependency's types fail."),
      ],
    });
    expect(holdline.parseDocument(text)).toStrictEqual({
      ok: true,
      format: "tsconfig-baseline",
      stamp: "0.3.0",
      upgradedFrom: "0.1.0",
      value: {
        config: "tsconfig.json",
        entries: [
          { option: "erasableSyntaxOnly", reason: "debt" },
          { option: "skipLibCheck", reason: "A dependency's types fail." },
        ],
      },
    });
  });

  test.each([
    ["several configurations", TWO_CONFIGS],
    ["no configuration", { configs: [], entries: [] }],
    ["another configuration", { configs: ["tsconfig.test.json"], entries: [] }],
    ["tsconfig.json listed twice", { configs: ["tsconfig.json", "tsconfig.json"], entries: [] }],
    [
      "an entry of another configuration",
      {
        configs: ["tsconfig.json"],
        entries: [entryOf("tsconfig.test.json", "skipLibCheck")],
      },
    ],
  ])("keeps a 0.1.0 file with %s whole", (_case, value) => {
    expect(holdline.parseDocument(writeTsconfigBaselineV010(value))).toStrictEqual({
      ok: true,
      format: "tsconfig-baseline",
      stamp: "0.3.0",
      upgradedFrom: "0.1.0",
      value,
    });
  });

  test("writes a 0.1.0 value of two configurations as holdline 0.2.0 wrote it", () => {
    expect(writeTsconfigBaselineV010(TWO_CONFIGS)).toBe(WRITTEN_V010);
  });

  test("refuses an option that is not text, naming its path", () => {
    const text = JSON.stringify({
      $schema: SCHEMA_V010,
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
  const ENTRY = { option: "skipLibCheck", reason: "debt" };
  const BODY = {
    tool: "tsconfig",
    command: "raise",
    ok: true,
    config: "tsconfig.json",
    looser: [],
    stale: [],
    unreasoned: [],
  };
  const RAISED = {
    from: { ref: "HEAD", commit: "a".repeat(40) },
    reason: "debt",
    added: [ENTRY],
    gone: [{ ...ENTRY, option: "allowUnreachableCode" }],
  };
  const read = (body: object, url = holdline.parse["tsconfig-answer"].url): unknown =>
    holdline.parse["tsconfig-answer"](JSON.stringify({ $schema: url, ...body }));

  test.each([
    ["a raise with what it raised", { ...BODY, raised: RAISED }],
    [
      "a raise refused for a modified baseline",
      { ...BODY, ok: false, refused: { reason: "baseline-modified", message: "Modified." } },
    ],
    [
      "a check refused for a legacy baseline",
      {
        ...BODY,
        command: "check",
        ok: false,
        refused: { reason: "legacy-baseline", message: "Legacy." },
      },
    ],
  ])("reads %s, at stamp 0.3.0", (_case, body) => {
    expect(read(body)).toMatchObject({ ok: true, stamp: "0.3.0", value: body });
  });

  test("refuses a key `raised` does not name, naming its path", () => {
    expect(read({ ...BODY, raised: { ...RAISED, written: true } })).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "raised.written" },
    });
  });

  test.each([
    ["0.1.0", { ...BODY, command: "prune", pruned: { base: "origin/main", dropped: [ENTRY] } }],
    ["0.2.0", { ...BODY, raised: RAISED }],
  ])("reads a %s answer, upgraded to the same value", (stamp, body) => {
    const url = holdline.parse["tsconfig-answer"].url.replace("@0.3.0", `@${stamp}`);
    expect(read(body, url)).toStrictEqual({
      ok: true,
      format: "tsconfig-answer",
      stamp: "0.3.0",
      upgradedFrom: stamp,
      value: body,
    });
  });

  test("is read back by parseDocument as written, at stamp 0.3.0", () => {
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
