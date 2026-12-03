import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

import path from "node:path";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { defineFormats } from "./formats.js";
import { holdline } from "./holdline.js";
import { FixtureAdded, fixtures } from "./testing/fixtureFormats.js";
import { staleJsonSchemaFiles, writeJsonSchemaFiles } from "./testing/jsonSchemaFiles.js";

const DRAFT_07 = "http://json-schema.org/draft-07/schema#";

describe("holdline's json/ folder", () => {
  test("has one fresh JSON Schema per format, and no other", () => {
    const folder = fileURLToPath(new URL("../../json", import.meta.url));
    const problems = staleJsonSchemaFiles(holdline, folder).map((problem) => problem.message);
    expect(problems, "Run pnpm gen:json-schemas.").toStrictEqual([]);
  });
});

describe("a registry's JSON Schemas", () => {
  test("describe a written format at its stamp URL, with $schema and a baseline's $comment", () => {
    const url = "https://unpkg.com/holdline@0.3.0/json/fixture-renamed.schema.json";
    expect(fixtures.jsonSchemas["fixture-renamed"]).toStrictEqual({
      $schema: DRAFT_07,
      $id: url,
      title: "holdline fixture-renamed",
      type: "object",
      properties: {
        $schema: { type: "string", const: url },
        $comment: { type: "string" },
        entries: {
          type: "array",
          items: {
            type: "object",
            properties: {
              file: { type: "string" },
              count: { type: "number" },
              reason: { type: "string" },
            },
            required: ["file", "count", "reason"],
            additionalProperties: false,
          },
        },
      },
      required: ["$schema", "entries"],
      additionalProperties: false,
    });
  });

  test("give a format that is no baseline no $comment", () => {
    expect(fixtures.jsonSchemas["fixture-added"]).toHaveProperty(["properties", "$schema"]);
    expect(fixtures.jsonSchemas["fixture-added"]).not.toHaveProperty(["properties", "$comment"]);
  });

  test("describe a read format by the versions it accepts, with no $id and open objects", () => {
    expect(fixtures.jsonSchemas["fixture-report"]).toStrictEqual({
      $schema: DRAFT_07,
      title: "holdline fixture-report",
      description:
        "A report holdline reads and never writes, so it carries no stamp. Accepts: Fixture tool 1.0 to 1.2.",
      type: "object",
      properties: {
        files: {
          type: "array",
          items: {
            type: "object",
            properties: { path: { type: "string" }, diagnostics: { type: "number" } },
            required: ["path", "diagnostics"],
            additionalProperties: true,
          },
        },
      },
      required: ["files"],
      additionalProperties: true,
    });
  });

  test("keep the definitions a shape names", () => {
    const Entry = Schema.Struct({ file: Schema.String }).annotate({ identifier: "Entry" });
    const named = defineFormats((kit) => ({
      written: {},
      read: {
        named: kit.read({
          name: "named",
          shape: Schema.Struct({ first: Entry, last: Entry }),
          accepts: "Tool 1",
        }),
      },
    }));
    expect(named.jsonSchemas["named"]).toMatchObject({
      properties: { first: { $ref: "#/definitions/Entry" } },
      definitions: { Entry: { properties: { file: { type: "string" } } } },
    });
  });

  test("refuses a written format whose current shape has no named properties", () => {
    expect((): unknown =>
      defineFormats((kit) => ({
        written: {
          list: kit.written({
            name: "list",
            stamp: "0.1.0",
            shape: Schema.Array(Schema.String),
            comment: null,
            frozen: [],
          }),
        },
        read: {},
      })),
    ).toThrow(/list: its current shape must be an object with named properties/u);
  });
});

describe("the files of a registry's JSON Schemas", () => {
  let folder = "";

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "holdline-json-"));
    writeJsonSchemaFiles(fixtures, folder);
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  const fileOf = (format: string): string => path.join(folder, `${format}.schema.json`);
  const read = (format: string): unknown => JSON.parse(readFileSync(fileOf(format), "utf8"));

  test("are one per format, each the format's schema, and fresh", () => {
    for (const { name } of fixtures.formats) {
      expect(read(name)).toStrictEqual(fixtures.jsonSchemas[name]);
    }
    expect(read("fixture-added")).toHaveProperty("$id", fixtures.parse["fixture-added"].url);
    expect(read("fixture-report")).toHaveProperty(
      "description",
      expect.stringContaining(fixtures.parse["fixture-report"].accepts),
    );
    expect(staleJsonSchemaFiles(fixtures, folder)).toStrictEqual([]);
  });

  test("stay fresh when reformatted", () => {
    writeFileSync(fileOf("fixture-added"), JSON.stringify(read("fixture-added")));
    expect(staleJsonSchemaFiles(fixtures, folder)).toStrictEqual([]);
  });

  test("are stale, by name, when a format's shape changed", () => {
    const changed = defineFormats((kit) => ({
      written: {
        "fixture-renamed": fixtures.parse["fixture-renamed"],
        "fixture-added": kit.written({
          name: "fixture-added",
          stamp: "0.3.0",
          shape: Schema.Struct({ ...FixtureAdded.fields, note: Schema.String }),
          comment: null,
          frozen: [],
        }),
      },
      read: { "fixture-report": fixtures.parse["fixture-report"] },
    }));
    expect(staleJsonSchemaFiles(changed, folder)).toStrictEqual([
      {
        format: "fixture-added",
        message: "fixture-added: fixture-added.schema.json does not match its current shape.",
      },
    ]);
  });

  test("report a file that is not JSON, a missing one and one that names no format", () => {
    writeFileSync(fileOf("fixture-added"), "{");
    rmSync(fileOf("fixture-renamed"));
    writeFileSync(fileOf("fixture-gone"), "{}");
    expect(staleJsonSchemaFiles(fixtures, folder).map((problem) => problem.message)).toStrictEqual([
      "fixture-renamed: fixture-renamed.schema.json is missing.",
      "fixture-added: fixture-added.schema.json does not match its current shape.",
      "fixture-gone: fixture-gone.schema.json names no format; delete it.",
    ]);
  });

  test("are every one missing from a folder that does not exist", () => {
    const missing = staleJsonSchemaFiles(fixtures, path.join(folder, "json"));
    expect(missing.map((problem) => problem.format)).toStrictEqual(
      fixtures.formats.map((format) => format.name),
    );
  });
});
