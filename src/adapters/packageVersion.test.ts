import { readFileSync } from "node:fs";
import * as Schema from "effect/Schema";
import { describe, expect, test } from "vitest";
import { packageVersion } from "./system/packageVersion.js";

const Manifest = Schema.Struct({ version: Schema.String });

/** holdline's package.json, read here directly rather than through the adapter. */
const manifest = Schema.decodeUnknownSync(Manifest)(
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")),
);

describe("packageVersion", () => {
  test("is the version holdline's package.json declares", () => {
    expect(packageVersion()).toBe(manifest.version);
  });
});
