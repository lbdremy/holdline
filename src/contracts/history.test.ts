import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Result, Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  fileAt,
  headCommit,
  readVersion,
  releasedTags,
  releasedVersionRefusal,
} from "../release/testing/versions.js";
import { defineFormats } from "./formats.js";
import { holdline } from "./holdline.js";
import {
  CURRENT_RENAMED_FILE,
  RELEASED_LOCK,
  fixtureFailures,
  fixtureModules,
} from "./testing/fixtureModules.js";
import {
  checkHistory,
  digestOf,
  frozenModulePath,
  readLock,
  repositoryModules,
} from "./testing/history.js";

const ROOT = path.join(import.meta.dirname, "../..");

const NO_SHAPE = (): undefined => undefined;

/** A field of the shape `oxlint-baseline` released at 0.1.0, as its frozen module's text has it. */
const RELEASED_FIELD = "reason: Schema.String,";

/** The sources `sourceOf` gives, with a field added to the text of `oxlint-baseline`'s module. */
function withFieldAdded(
  sourceOf: (format: string, stamp: string) => string | undefined,
): (format: string, stamp: string) => string | undefined {
  return (format, stamp) => {
    const source = sourceOf(format, stamp);
    return format === "oxlint-baseline"
      ? source?.replace(RELEASED_FIELD, `${RELEASED_FIELD} owner: Schema.String,`)
      : source;
  };
}

/** The version `package.json` names: the opened version. */
const VERSION = Result.getOrThrow(readVersion(ROOT));

/** The text of `file`, a path from the repository's root, or `undefined` when there is none. */
function textOf(file: string): string | undefined {
  const absolute = path.join(ROOT, file);
  return existsSync(absolute) ? readFileSync(absolute, "utf8") : undefined;
}

/** The first line of the notes of `version`, or `undefined` when there are none. */
function notesTitle(version: string): string | undefined {
  return textOf(`docs/releases/${version}.md`)?.split("\n")[0];
}

/** The notes a released version's tag holds, none when it holds none. */
function notesAt({ tag, version }: { readonly tag: string; readonly version: string }): {
  readonly file: string;
  readonly text: string;
}[] {
  const file = `docs/releases/${version}.md`;
  const text = fileAt(ROOT, tag, file);
  return text === undefined ? [] : [{ file, text }];
}

/** Whether `value` is a schema, as a frozen module exports its shape. */
function isShape(value: unknown): value is Schema.ConstraintCodec<unknown, unknown> {
  return Schema.isSchema(value);
}

/** The JSON Schema of `format` at 0.1.0 with `shape`, derived as `json/`'s files are. */
function jsonSchemaAt010(format: string, shape: unknown): unknown {
  const current = Object.values(holdline.parse).find((entry) => entry.format === format);
  if (current?.kind !== "written" || !isShape(shape)) {
    throw new Error(`${format}: no written format, or no shape in its 0.1.0 module.`);
  }
  const { comment } = current;
  return defineFormats((kit) => ({
    written: {
      [format]: kit.written({ name: format, stamp: "0.1.0", shape, comment, frozen: [] }),
    },
    read: {},
  })).jsonSchemas[format];
}

/** The JSON Schema `format` was published with at 0.1.0, as the tag holds it. */
function publishedAt010(format: string): unknown {
  return JSON.parse(fileAt(ROOT, "v0.1.0", `json/${format}.schema.json`) ?? "null");
}

describe("holdline's formats against the committed history.lock.json", () => {
  const committed = Result.getOrThrow(
    readLock(readFileSync(path.join(ROOT, "history.lock.json"), "utf8")),
  );

  test("every released shape is unchanged, and every frozen shape is locked", async () => {
    const modules = await repositoryModules(ROOT, committed, holdline);
    const input = { registry: holdline, lock: committed, opened: VERSION, ...modules };
    expect(checkHistory(input)).toStrictEqual([]);
  });

  test("an edit to the text of one frozen module fails, naming its format and stamp", async () => {
    const modules = await repositoryModules(ROOT, committed, holdline);
    expect(modules.sourceOf("oxlint-baseline", "0.1.0")).toContain(RELEASED_FIELD);
    const sourceOf = withFieldAdded(modules.sourceOf);
    const failures = checkHistory({
      registry: holdline,
      lock: committed,
      opened: VERSION,
      ...modules,
      sourceOf,
    });
    expect(failures.map(({ message }) => message)).toStrictEqual([
      "oxlint-baseline 0.1.0: the frozen shape differs from its locked digest.",
    ]);
  });
});

describe("the repository's opened version", () => {
  const tags = Result.getOrThrow(releasedTags(ROOT));
  const committed = Result.getOrThrow(
    readLock(readFileSync(path.join(ROOT, "history.lock.json"), "utf8")),
  );

  beforeAll(() => {
    if (!tags.some(({ tag }) => tag === "v0.1.0")) {
      throw new Error("The tag v0.1.0 is missing: fetch the tags with `git fetch --tags`.");
    }
  });

  test("is not one already released on another commit", () => {
    const head = Result.getOrThrow(headCommit(ROOT));
    expect(releasedVersionRefusal({ version: VERSION, tags, head })).toBeNull();
  });

  test("has its notes, titled with it", () => {
    expect(notesTitle(VERSION)).toBe(`# holdline ${VERSION}`);
  });

  test("follows a 0.1.0 locked as published, each module deriving the tagged schema", async () => {
    const modules = await repositoryModules(ROOT, committed, holdline);
    const formats = Object.keys(committed.formats).filter(
      (format) => committed.formats[format]?.["0.1.0"] !== undefined,
    );
    expect(formats).not.toStrictEqual([]);
    expect(
      formats.map((format) => jsonSchemaAt010(format, modules.shapeOf(format, "0.1.0"))),
    ).toStrictEqual(formats.map((format) => publishedAt010(format)));
  });

  test("leaves the notes of every released version as its tag holds them", () => {
    const released = tags.flatMap((tag) => notesAt(tag));
    expect(released.map(({ file }) => file)).toContain("docs/releases/0.1.0.md");
    expect(released.map(({ file }) => ({ file, text: textOf(file) }))).toStrictEqual(released);
  });
});

describe("an unreleased stamp", () => {
  /** The failures of a format `young` at `stamp`, locked nowhere, in the cycle that opened
   *  `opened`. Its module exports its shape, unless `exported` says otherwise. */
  function youngFailures(
    { stamp, opened }: { readonly stamp: string; readonly opened: string },
    exported: "its shape" | "another shape" | "no module" = "its shape",
  ): readonly string[] {
    const shape = Schema.Struct({ file: Schema.String });
    const registry = defineFormats((kit) => ({
      written: {
        young: kit.written({ name: "young", stamp, shape, comment: null, frozen: [] }),
      },
      read: {},
    }));
    return checkHistory({
      registry,
      lock: { formats: {} },
      opened,
      sourceOf: () => (exported === "no module" ? undefined : "the module's source"),
      shapeOf: () => (exported === "its shape" ? shape : Schema.Struct({ file: Schema.String })),
      upgradeOf: NO_SHAPE,
    }).map(({ message }) => message);
  }

  test.each([
    ["ahead of", "0.4.0"],
    ["behind", "0.1.0"],
  ])("fails %s the opened version, naming both", (_where, stamp) => {
    expect(youngFailures({ stamp, opened: "0.2.0" })).toStrictEqual([
      `young ${stamp}: an unreleased stamp is the opened version, 0.2.0.`,
    ]);
  });

  test.each([
    [
      "another shape than its module's export",
      "another shape" as const,
      "young 0.2.0: the current shape must be the one src/contracts/frozen/young/v0.2.0.ts exports.",
    ],
    [
      "no module",
      "no module" as const,
      "young 0.2.0: the current shape must be exported by src/contracts/frozen/young/v0.2.0.ts, which does not exist.",
    ],
  ])("fails with %s, naming the module's path", (_case, exported, message) => {
    expect(youngFailures({ stamp: "0.2.0", opened: "0.2.0" }, exported)).toStrictEqual([message]);
  });

  test("fails as a patch, naming the next minor to open", () => {
    expect(youngFailures({ stamp: "0.2.1", opened: "0.2.1" })).toStrictEqual([
      "young 0.2.1: a format changes only in a minor or major release; open 0.3.0 with `pnpm release:open 0.3.0`.",
    ]);
  });

  test.each(["0.2.0", "1.0.0"])("passes at %s, the opened version", (version) => {
    expect(youngFailures({ stamp: version, opened: version })).toStrictEqual([]);
  });

  test("none exists in a patch cycle whose every stamp is locked", () => {
    expect(fixtureFailures(RELEASED_LOCK, {}, { opened: "0.3.1" })).toStrictEqual([]);
  });
});

describe("the lock's decoder", () => {
  test.each([
    ["text that is not JSON", "{oops", /JSON/u],
    ["no formats", "{}", /formats/u],
    ["an unknown key", '{ "formats": {}, "more": 1 }', /more/u],
    ["a digest of another form", '{ "formats": { "a": { "0.1.0": "abc" } } }', /a.+0\.1\.0/su],
  ])("refuses %s, saying where", (_case, text, where) => {
    const refusal = Result.getOrThrow(Result.flip(readLock(text)));
    expect(refusal).toMatch(where);
  });
});

describe("the frozen modules of the repository", () => {
  /** What the module of `fixture-renamed`'s current stamp exports. */
  const RENAMED = {
    shape: fixtureModules.shapeOf("fixture-renamed", "0.3.0"),
    upgrade: fixtureModules.upgradeOf("fixture-renamed", "0.3.0"),
  };
  const root = mkdtempSync(path.join(tmpdir(), "holdline-history-"));
  const module = path.join(root, frozenModulePath("released", "0.1.0"));
  const text = `export { FixtureRenamed, upgrade } from ${JSON.stringify(CURRENT_RENAMED_FILE)};\n`;

  beforeAll(() => {
    mkdirSync(path.dirname(module), { recursive: true });
    writeFileSync(module, text);
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  test("are found by the convention, 0.1.0 apart from 0.10.0", () => {
    expect(frozenModulePath("oxlint-baseline", "0.1.0")).toBe(
      "src/contracts/frozen/oxlint-baseline/v0.1.0.ts",
    );
    expect(frozenModulePath("oxlint-baseline", "0.10.0")).not.toBe(
      frozenModulePath("oxlint-baseline", "0.1.0"),
    );
  });

  test("give the source, the shape and the upgrade of a locked stamp, and nothing where no module is", async () => {
    const lock = {
      formats: { released: { "0.1.0": digestOf(text), "0.2.0": digestOf(text) } },
    };
    const modules = await repositoryModules(root, lock, { parse: {} });
    expect(modules.sourceOf("released", "0.1.0")).toBe(text);
    expect(modules.shapeOf("released", "0.1.0")).toBe(RENAMED.shape);
    expect(modules.upgradeOf("released", "0.1.0")).toBe(RENAMED.upgrade);
    expect(modules.sourceOf("released", "0.2.0")).toBeUndefined();
    expect(modules.shapeOf("released", "0.2.0")).toBeUndefined();
    expect(modules.upgradeOf("released", "0.2.0")).toBeUndefined();
  });

  test("give the same of a current stamp the lock does not record", async () => {
    const registry = {
      parse: {
        released: { kind: "written" as const, stamp: "0.1.0", shape: RENAMED.shape, frozen: [] },
      },
    };
    const modules = await repositoryModules(root, { formats: {} }, registry);
    expect(modules.sourceOf("released", "0.1.0")).toBe(text);
    expect(modules.shapeOf("released", "0.1.0")).toBe(RENAMED.shape);
    expect(modules.upgradeOf("released", "0.1.0")).toBe(RENAMED.upgrade);
  });
});
