// The @lbdremy/holdline/oxlint-plugin door as a dependent's Oxlint meets it: the compiled build
// (contracts/testing/builtPackage.ts), linked into an app's node_modules and named in its
// `jsPlugins`, so Oxlint resolves the name through the real `exports` to the JavaScript a release
// publishes, and lints the probe with it.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { buildPackage } from "../contracts/testing/builtPackage.js";
import { PROBE, ROOT, RULES } from "./testing/typeEscapes/samples.js";

const decodeReport = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      diagnostics: Schema.Array(Schema.Struct({ code: Schema.optionalKey(Schema.String) })),
    }),
  ),
);

const OXLINTRC = JSON.stringify({
  jsPlugins: ["@lbdremy/holdline/oxlint-plugin"],
  rules: Object.fromEntries(RULES.map(({ rule }) => [`type-escapes/${rule}`, "error"])),
});

/** The codes of the plugin's diagnostics the installed Oxlint reports on the probe in `app`. */
function pluginCodes(app: string): string[] {
  const { stdout, error } = spawnSync(
    path.join(ROOT, "node_modules/.bin/oxlint"),
    ["-f", "json", "probe.ts"],
    { cwd: app, encoding: "utf8" },
  );
  if (error !== undefined) {
    throw error;
  }
  const codes = decodeReport(stdout).diagnostics.flatMap(({ code }) =>
    code?.startsWith("type-escapes(") === true ? [code] : [],
  );
  codes.sort();
  return codes;
}

describe("the @lbdremy/holdline/oxlint-plugin door in a dependent's Oxlint", () => {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-plugin-door-")));
  const built = path.join(dir, "package");
  const app = path.join(dir, "app");

  beforeAll(() => {
    mkdirSync(built);
    buildPackage(built);
    mkdirSync(path.join(app, "node_modules/@lbdremy"), { recursive: true });
    symlinkSync(built, path.join(app, "node_modules/@lbdremy/holdline"), "dir");
    writeFileSync(path.join(app, ".oxlintrc.json"), OXLINTRC);
    copyFileSync(path.join(ROOT, PROBE), path.join(app, "probe.ts"));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test("loads by its name and reports one diagnostic of each rule on the probe", () => {
    const expected = RULES.map(({ rule }) => `type-escapes(${rule})`);
    expected.sort();
    expect(pluginCodes(app)).toStrictEqual(expected);
  });
});
