// The docs of type-escapes against what they describe: the page's `.oxlintrc.json` block names the
// export package.json declares and exactly the plugin's rules, and the release notes name the export.
import { readFileSync } from "node:fs";
import path from "node:path";
import { Schema } from "effect";
import { describe, expect, test } from "vitest";
import { ROOT } from "./testing/typeEscapes/samples.js";
import typeEscapes from "./typeEscapes.composition.js";

const readRootFile = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

const manifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      name: Schema.String,
      exports: Schema.Struct({ "./oxlint-plugin": Schema.String }),
    }),
  ),
)(readRootFile("package.json"));

/** The name a dependent writes for the export `./oxlint-plugin`. */
const DOOR = `${manifest.name}/oxlint-plugin`;

const decodeConfig = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      jsPlugins: Schema.Array(Schema.String),
      rules: Schema.Record(Schema.String, Schema.String),
    }),
  ),
);

/** The text of each `json` block of the page that sets `jsPlugins`. */
const configBlocks = [
  ...readRootFile("docs/type-escapes.md").matchAll(/^```json\n(?<code>[\s\S]*?)\n```$/gmu),
]
  .map((match) => match.groups?.["code"] ?? "")
  .filter((code) => code.includes('"jsPlugins"'));

describe("the docs of type-escapes", () => {
  test("configure the export of package.json and exactly the plugin's rules", () => {
    expect(configBlocks).toHaveLength(1);
    const config = decodeConfig(configBlocks[0]);
    expect(config.jsPlugins).toStrictEqual([DOOR]);
    const set = Object.entries(config.rules).filter(([rule]) =>
      rule.startsWith(`${typeEscapes.meta.name}/`),
    );
    expect(set).toStrictEqual(
      Object.keys(typeEscapes.rules).map((rule) => [`${typeEscapes.meta.name}/${rule}`, "error"]),
    );
  });

  test("name the export in the notes of 0.2.0, the release that ships it", () => {
    expect(readRootFile("docs/releases/0.2.0.md")).toContain(`\`${DOOR}\``);
  });
});
