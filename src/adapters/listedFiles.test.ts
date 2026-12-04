// The files holdline reads the directives of, in a fixture repository: git's, with an extension
// Oxlint lints, outside the root configuration's `ignorePatterns`, read with comments and trailing
// commas.
import { rmSync } from "node:fs";
import path from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { listedFiles } from "./system/listedFiles.js";
import { fixtureRepository } from "./testing/fixtureRepository.js";
import type { FixtureRepository } from "./testing/fixtureRepository.js";

let repository: FixtureRepository;

beforeEach(() => {
  repository = fixtureRepository();
});

afterEach(() => {
  repository.remove();
});

const listed = (): unknown => Effect.runSync(listedFiles(repository.dir));

describe("listedFiles", () => {
  test("keeps the tracked and untracked unignored files with a linted extension, outside the ignorePatterns", () => {
    repository.write({
      ".gitignore": "ignored.ts\n",
      ".oxlintrc.json": '{ "ignorePatterns": ["generated/"] }',
      "tracked.ts": "",
      "generated/out.ts": "",
      "notes.md": "",
    });
    repository.commit();
    repository.write({ "untracked.ts": "", "ignored.ts": "" });
    expect(listed()).toStrictEqual({ ok: true, files: ["tracked.ts", "untracked.ts"] });
  });

  test.each([".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx"])(
    "keeps a %s file",
    (extension) => {
      repository.write({ [`a${extension}`]: "" });
      expect(listed()).toStrictEqual({ ok: true, files: [`a${extension}`] });
    },
  );

  test.each([".json", ".md", ".vue", ".css", ".d"])("drops a %s file", (extension) => {
    repository.write({ [`a${extension}`]: "" });
    expect(listed()).toStrictEqual({ ok: true, files: [] });
  });

  test("drops a tracked file deleted from the working copy", () => {
    repository.write({ "gone.ts": "", "kept.ts": "" });
    repository.commit();
    rmSync(path.join(repository.dir, "gone.ts"));
    expect(listed()).toStrictEqual({ ok: true, files: ["kept.ts"] });
  });

  test("lists every linted file when there is no configuration, or it does not parse", () => {
    repository.write({ "a.ts": "" });
    expect(listed()).toStrictEqual({ ok: true, files: ["a.ts"] });
    repository.write({ ".oxlintrc.json": "{ broken" });
    expect(listed()).toStrictEqual({ ok: true, files: ["a.ts"] });
  });

  test("answers git's failure where it cannot list", () => {
    expect(Effect.runSync(listedFiles(path.join(repository.dir, "missing")))).toMatchObject({
      ok: false,
    });
  });
});

/** The files listed under a configuration whose `ignorePatterns` are `patterns`. */
function listedUnder(patterns: unknown, files: readonly string[]): unknown {
  repository.write({
    ".oxlintrc.json": JSON.stringify({ ignorePatterns: patterns }),
    ...Object.fromEntries(files.map((file) => [file, ""])),
  });
  return listed();
}

describe("the ignorePatterns, read as phax reads them", () => {
  const FILES = ["dist/a.ts", "lib/dist/b.ts", "src/generated/c.ts", "lib/src/generated/d.ts"];

  test.each([
    { patterns: ["dist/"], kept: ["lib/src/generated/d.ts", "src/generated/c.ts"] },
    { patterns: ["dist"], kept: ["lib/src/generated/d.ts", "src/generated/c.ts"] },
    {
      patterns: ["src/generated/"],
      kept: ["dist/a.ts", "lib/dist/b.ts", "lib/src/generated/d.ts"],
    },
    { patterns: ["**/generated"], kept: ["dist/a.ts", "lib/dist/b.ts"] },
    { patterns: ["**/*.ts"], kept: [] },
  ])("$patterns keeps $kept", ({ patterns, kept }) => {
    expect(listedUnder(patterns, FILES)).toStrictEqual({ ok: true, files: kept });
  });

  test.each([
    { patterns: "dist", read: "a pattern that is not a list" },
    { patterns: [1, null], read: "patterns that are not text" },
  ])("reads none from $read", ({ patterns }) => {
    expect(listedUnder(patterns, ["dist/a.ts"])).toStrictEqual({ ok: true, files: ["dist/a.ts"] });
  });
});

describe("the configuration's comments and trailing commas", () => {
  test("are read as Oxlint reads them, strings kept as they are", () => {
    repository.write({
      ".oxlintrc.json": [
        "{",
        '  // a line comment, with a comma and a pattern: "dist",',
        '  "$schema": "https://example.invalid/a//b", /* a block',
        '     comment */ "plugins": ["/*.ts", ",]"], // after',
        String.raw`  "quote": "a \" // not a comment",`,
        '  "ignorePatterns": ["generated", /* not "kept" */],',
        "}",
      ].join("\n"),
      "generated/a.ts": "",
      "kept/b.ts": "",
      "dist/c.ts": "",
    });
    expect(listed()).toStrictEqual({ ok: true, files: ["dist/c.ts", "kept/b.ts"] });
  });
});
