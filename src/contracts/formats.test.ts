import { Schema } from "effect";
import { describe, expect, expectTypeOf, test } from "vitest";
import type { Failed, Failure, WrittenResult } from "./failure.js";
import { isUnknownFact, unknownFact } from "./format.js";
import type { UnknownFact } from "./format.js";
import { defineFormats } from "./formats.js";
import { stampUrl } from "./stamp.js";
import {
  FIXTURE_COMMENT,
  FixtureAdded,
  FixtureRenamed,
  fixtures,
} from "./testing/fixtureFormats.js";

const RENAMED_URL = stampUrl("fixture-renamed", "0.3.0");
const ADDED_URL = stampUrl("fixture-added", "0.3.0");

const generated = { file: "src/b.ts", count: 1, reason: "generated" };
const renamedValue = {
  entries: [{ file: "src/a.ts", count: 2, reason: "kept until the parser lands" }, generated],
};
const addedValue = { entries: [{ file: "src/a.ts", count: 1, owner: "core" }] };
const report = { files: [{ path: "src/a.ts", diagnostics: 3 }] };

const text = (document: unknown): string => JSON.stringify(document);

function failureOf(result: { readonly ok: true } | Failed): Failure {
  if (result.ok) {
    throw new Error(`expected a failure, got ${JSON.stringify(result)}`);
  }
  return result.failure;
}

function valueOf<N extends string, C, U>(result: WrittenResult<N, C, U>): C | U {
  if (!result.ok) {
    throw new Error(result.failure.message);
  }
  return result.value;
}

describe("write", () => {
  test("puts $schema first, the stamp URL of the format's current shape", () => {
    const written = fixtures.write("fixture-added", addedValue);
    expect(written.startsWith(`{\n  "$schema": "${ADDED_URL}",\n  "entries"`)).toBe(true);
    expect(fixtures.parse["fixture-added"].url).toBe(ADDED_URL);
  });

  test("writes a baseline with $schema, then $comment, then its body, indented by two spaces", () => {
    expect(fixtures.write("fixture-renamed", { entries: [generated] })).toBe(
      [
        "{",
        `  "$schema": "${RENAMED_URL}",`,
        `  "$comment": "${FIXTURE_COMMENT}",`,
        '  "entries": [',
        "    {",
        '      "file": "src/b.ts",',
        '      "count": 1,',
        '      "reason": "generated"',
        "    }",
        "  ]",
        "}",
        "",
      ].join("\n"),
    );
  });

  test("refuses a value holding the unknown marker, a defect", () => {
    const loose = defineFormats((kit) => ({
      written: {
        loose: kit.written({
          name: "loose",
          stamp: "0.1.0",
          shape: Schema.Struct({ note: Schema.Unknown }),
          comment: null,
          frozen: [],
        }),
      },
      read: {},
    }));
    expect(() => loose.write("loose", { note: unknownFact })).toThrow(/unknown marker/u);
  });
});

describe("parseDocument", () => {
  test("reads a file written in a current shape: its format, the current stamp, no upgrade", () => {
    expect(fixtures.parseDocument(fixtures.write("fixture-renamed", renamedValue))).toStrictEqual({
      ok: true,
      format: "fixture-renamed",
      stamp: "0.3.0",
      upgradedFrom: null,
      value: renamedValue,
    });
  });

  test("reads a baseline whose $comment was edited by hand as the same value", () => {
    const original = fixtures.write("fixture-renamed", renamedValue);
    const edited = original.replace(FIXTURE_COMMENT, "Rewritten by a person, in other words.");
    expect(edited).not.toBe(original);
    expect(fixtures.parseDocument(edited)).toStrictEqual(fixtures.parseDocument(original));
  });

  test.each([
    ["a baseline's $comment that is not a string", { $schema: RENAMED_URL, $comment: 3 }],
    ["a $comment in a format that is not a baseline", { $schema: ADDED_URL, $comment: "no" }],
  ])("fails invalid on %s", (_case, stamp) => {
    const document = { ...stamp, entries: [] };
    expect(failureOf(fixtures.parseDocument(text(document)))).toMatchObject({
      kind: "invalid",
      path: "$comment",
    });
  });

  test("fails not-json on text that is not JSON", () => {
    expect(failureOf(fixtures.parseDocument("{oops")).kind).toBe("not-json");
  });

  test.each([
    ["an object without $schema", { entries: [] }],
    ["an array", [1, 2]],
    ["a string", "fixture-renamed"],
    ["null", null],
  ])("fails unstamped on %s", (_case, document) => {
    expect(failureOf(fixtures.parseDocument(text(document)))).toMatchObject({
      kind: "unstamped",
      found: null,
    });
  });

  test("fails unknown-format on the stamp of no holdline format, naming its URL", () => {
    const url = "https://unpkg.com/@lbdremy/holdline@0.1.0/json/eslint-baseline.schema.json";
    const failure = failureOf(fixtures.parseDocument(text({ $schema: url })));
    expect(failure).toMatchObject({ kind: "unknown-format", found: url });
    expect(failure.message).toContain(url);
  });

  test("fails unknown-format on a stamp with a leading zero, never reading it as the current one", () => {
    const url = "https://unpkg.com/@lbdremy/holdline@0.03.0/json/fixture-renamed.schema.json";
    const failure = failureOf(fixtures.parseDocument(text({ $schema: url, ...renamedValue })));
    expect(failure).toMatchObject({ kind: "unknown-format", found: url });
  });

  test.each([
    ["a URL of another site", "https://json.schemastore.org/package.json", '"https://json'],
    ["a number", 3, "3"],
    ["null", null, "null"],
    ["an object", { url: RENAMED_URL }, "an object"],
  ])("fails unknown-format on a $schema that is %s, naming it", (_case, schema, named) => {
    const failure = failureOf(fixtures.parseDocument(text({ $schema: schema })));
    expect(failure.kind).toBe("unknown-format");
    expect(failure.message).toContain(named);
  });

  test("fails newer-release on a stamp above the current one, asking to upgrade", () => {
    const document = { $schema: stampUrl("fixture-renamed", "0.5.0"), ...renamedValue };
    expect(failureOf(fixtures.parseDocument(text(document)))).toStrictEqual({
      kind: "newer-release",
      format: "fixture-renamed",
      stamp: "0.5.0",
      current: "0.3.0",
      message:
        "fixture-renamed is stamped 0.5.0; this holdline reads fixture-renamed up to 0.3.0. Upgrade holdline.",
    });
  });

  test("upgrades a frozen 0.1.0 shape to the current one, naming the stamp it was read from", () => {
    const older = text({
      $schema: stampUrl("fixture-renamed", "0.1.0"),
      $comment: "the 0.1.0 comment",
      entries: [{ path: "src/a.ts", count: 2, reason: "kept" }],
    });
    expect(fixtures.parseDocument(older)).toMatchObject({
      ok: true,
      format: "fixture-renamed",
      stamp: "0.3.0",
      upgradedFrom: "0.1.0",
    });
    const value = valueOf(fixtures.parse["fixture-renamed"](older));
    expect(value).toStrictEqual({ entries: [{ file: "src/a.ts", count: 2, reason: "kept" }] });
    expect(Schema.is(FixtureRenamed)(value)).toBe(true);
  });

  test("marks unknown a fact the frozen shape lacks, never a value the current shape carries", () => {
    const older = {
      $schema: stampUrl("fixture-added", "0.1.0"),
      entries: [{ file: "a", count: 1 }],
    };
    const result = fixtures.parse["fixture-added"](text(older));
    const value = valueOf(result);
    expect(result).toMatchObject({ ok: true, stamp: "0.3.0", upgradedFrom: "0.1.0" });
    expect(value).toStrictEqual({ entries: [{ file: "a", count: 1, owner: unknownFact }] });
    expect(isUnknownFact(value.entries[0]?.owner)).toBe(true);
    expect(Schema.is(FixtureAdded)(value)).toBe(false);
    const written = fixtures.write("fixture-added", addedValue);
    const current = valueOf(fixtures.parse["fixture-added"](written));
    expect(isUnknownFact(current.entries[0]?.owner)).toBe(false);
  });

  test("isUnknownFact narrows an unknown value to the marker's type", () => {
    expectTypeOf(isUnknownFact).guards.toEqualTypeOf<UnknownFact>();
  });

  test.each([
    ["0.1.0", { file: "a", count: 1 }],
    ["0.3.0", { file: "a", count: 1, owner: "o" }],
  ])("reads stamp %s of a format at 0.3.0 with a frozen 0.1.0", (stamp, entry) => {
    const document = { $schema: stampUrl("fixture-added", stamp), entries: [entry] };
    expect(fixtures.parseDocument(text(document)).ok).toBe(true);
  });

  test("fails unknown-stamp on 0.2.0, a stamp between the frozen 0.1.0 and the current 0.3.0", () => {
    const document = { $schema: stampUrl("fixture-added", "0.2.0"), entries: [] };
    expect(failureOf(fixtures.parseDocument(text(document)))).toMatchObject({
      kind: "unknown-stamp",
      format: "fixture-added",
      stamp: "0.2.0",
    });
  });

  test("fails invalid on a number where a string is needed, naming the path and the type", () => {
    const entries = [renamedValue.entries[0], { file: 3, count: 1, reason: "r" }];
    const failure = failureOf(fixtures.parseDocument(text({ $schema: RENAMED_URL, entries })));
    expect(failure).toMatchObject({ kind: "invalid", path: "entries[1].file" });
    expect(failure.message).toContain("entries[1].file");
    expect(failure.message).toContain("string");
  });

  test("fails invalid on a frozen shape's document that does not match it, at its stamp", () => {
    const document = { $schema: stampUrl("fixture-renamed", "0.1.0"), entries: [{ file: "a" }] };
    const failure = failureOf(fixtures.parseDocument(text(document)));
    expect(failure).toMatchObject({ kind: "invalid", path: "entries[0].file" });
    expect(failure.message).toContain("fixture-renamed 0.1.0");
  });
});

describe("a written format's parse function", () => {
  test("fails unknown-format on another holdline format's stamp, naming both", () => {
    const document = { $schema: ADDED_URL, ...addedValue };
    const failure = failureOf(fixtures.parse["fixture-renamed"](text(document)));
    expect(failure).toMatchObject({ kind: "unknown-format", found: ADDED_URL });
    expect(failure.message).toContain("fixture-renamed");
    expect(failure.message).toContain(ADDED_URL);
  });

  test("reads its own format as parseDocument does", () => {
    const written = fixtures.write("fixture-added", addedValue);
    expect(fixtures.parse["fixture-added"](written)).toStrictEqual(fixtures.parseDocument(written));
  });
});

describe("a read format's parse function", () => {
  test("reads a report without $schema", () => {
    expect(fixtures.parse["fixture-report"](text(report))).toStrictEqual({
      ok: true,
      format: "fixture-report",
      value: report,
    });
  });

  test("fails invalid on a report with a field renamed, naming the missing field's path", () => {
    const moved = { files: [{ file: "src/a.ts", diagnostics: 3 }] };
    const failure = failureOf(fixtures.parse["fixture-report"](text(moved)));
    expect(failure).toMatchObject({ kind: "invalid", path: "files[0].path" });
    expect(failure.message).toContain("files[0].path");
  });

  test("neither needs nor reads a $schema, which parseDocument refuses", () => {
    const stamped = text({ $schema: RENAMED_URL, ...report });
    expect(fixtures.parse["fixture-report"](stamped)).toMatchObject({ ok: true });
    expect(failureOf(fixtures.parseDocument(stamped)).kind).toBe("invalid");
  });

  test("fails not-json on text that is not JSON", () => {
    expect(failureOf(fixtures.parse["fixture-report"]("{oops")).kind).toBe("not-json");
  });
});

describe("formats", () => {
  test("describes each format, written first", () => {
    expect(fixtures.formats).toStrictEqual([
      { kind: "written", name: "fixture-renamed", stamp: "0.3.0", url: RENAMED_URL },
      { kind: "written", name: "fixture-added", stamp: "0.3.0", url: ADDED_URL },
      { kind: "read", name: "fixture-report", accepts: "Fixture tool 1.0 to 1.2" },
    ]);
  });
});
