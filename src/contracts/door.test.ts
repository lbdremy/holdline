// The holdline/schemas door as a dependent tool meets it: the compiled build, imported by its name in
// a fresh Node process, with every module that process resolves recorded. The build goes to a
// temporary package carrying this package.json's name, type and exports, so the name resolves by
// self-reference through the real `exports`, to the JavaScript a release publishes, and to the
// JSON Schemas of json/ it ships beside.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Schema } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const ROOT = path.join(import.meta.dirname, "../..");

/** The module the child process runs first: it records the URL of every module resolved after it,
 *  by `import` or `require`, and prints them as one line of JSON on exit. */
const HOOK = `
import { writeSync } from "node:fs";
import { registerHooks } from "node:module";

const resolved = new Set();
registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    resolved.add(result.url);
    return result;
  },
});
process.on("exit", () => {
  writeSync(1, JSON.stringify([...resolved]) + "\\n");
});
`;

/** The formats whose JSON Schema a dependent resolves by name, as `holdline/json/<format>.schema.json`. */
const FORMATS = [
  "oxlint-baseline",
  "check-answer",
  "tsconfig-baseline",
  "tsconfig-answer",
  "oxlint-report",
  "tsconfig-resolved",
];

/** What a dependent tool does: it imports the door by its name, reads a broken document, and
 *  resolves each format's JSON Schema by name. */
const DEPENDENT = `
const { parseDocument, formats } = await import("holdline/schemas");
const schemas = ${JSON.stringify(FORMATS)}.map((format) =>
  import.meta.resolve("holdline/json/" + format + ".schema.json"),
);
console.log(JSON.stringify({
  type: typeof parseDocument,
  broken: parseDocument("{oops"),
  formats: formats.map((format) => format.kind + " " + format.name),
  schemas,
}));
`;

/** The two lines the child process prints: the dependent's answer, then the hook's URLs. */
const Printed = Schema.Tuple([
  Schema.Struct({
    type: Schema.String,
    broken: Schema.Unknown,
    formats: Schema.Array(Schema.String),
    schemas: Schema.Array(Schema.String),
  }),
  Schema.Array(Schema.String),
]);

const Manifest = Schema.Struct({
  name: Schema.String,
  type: Schema.String,
  exports: Schema.Record(Schema.String, Schema.String),
});

/** Runs `command` with `args` in `cwd`, with no shell, and returns its stdout. */
function run(command: string, args: readonly string[], cwd: string): string {
  const { status, stdout, stderr, error } = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (status !== 0) {
    throw new Error(`${command} ended with ${String(status)}:\n${stdout}${stderr}`, {
      cause: error,
    });
  }
  return stdout;
}

/** Makes `dir` the package: src/ compiled into `dist/`, the manifest's doors, json/, the
 *  dependencies. */
function buildPackage(dir: string): void {
  run(
    path.join(ROOT, "node_modules/.bin/tsc"),
    ["-p", "tsconfig.build.json", "--outDir", path.join(dir, "dist")],
    ROOT,
  );
  const manifest = Schema.decodeUnknownSync(Manifest)(
    JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")),
  );
  writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
  symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"), "dir");
  cpSync(path.join(ROOT, "json"), path.join(dir, "json"), { recursive: true });
}

/** Imports the door from a fresh Node process in `dir`: what it answered, and what it loaded. */
function importDoor(dir: string): typeof Printed.Type {
  const stdout = run(
    process.execPath,
    [
      "--import",
      `data:text/javascript,${encodeURIComponent(HOOK)}`,
      "--input-type=module",
      "-e",
      DEPENDENT,
    ],
    dir,
  );
  const lines = stdout.trimEnd().split("\n");
  return Schema.decodeUnknownSync(Printed)(lines.map((line): unknown => JSON.parse(line)));
}

/** The package a module's file belongs to, or `null` for a file outside any `node_modules`. */
function packageOf(file: string): string | null {
  const segments = file.split(path.sep);
  const index = segments.lastIndexOf("node_modules");
  if (index === -1) {
    return null;
  }
  const [first = "", second = ""] = segments.slice(index + 1);
  return first.startsWith("@") ? `${first}/${second}` : first;
}

/** The modules of `urls` the door must not load: a file outside `contracts` and the packages, and a
 *  file of any package but effect. Node's built-in modules are `node:` URLs, not files. */
function offendingModules(urls: readonly string[] = [], contracts = ""): readonly string[] {
  return urls.filter((url) => {
    if (url.startsWith("node:")) {
      return false;
    }
    const file = fileURLToPath(url);
    const owner = packageOf(file);
    return owner === null ? !file.startsWith(contracts) : owner !== "effect";
  });
}

describe("the holdline/schemas door in a fresh Node process", () => {
  // Real, since Node resolves a module to its real path and the temporary folder may be a link.
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-door-")));
  const contracts = path.join(dir, "dist/contracts") + path.sep;
  const printed: (typeof Printed.Type)[] = [];

  beforeAll(() => {
    buildPackage(dir);
    printed.push(importDoor(dir));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test("imports by name and loads only the compiled contracts and effect", () => {
    const [[answer, loaded] = []] = printed;
    expect(answer?.type).toBe("function");
    expect(loaded).toContain(pathToFileURL(path.join(contracts, "index.js")).href);

    // The JSON Schemas are resolved by `import.meta.resolve`, never loaded.
    const schemas = new Set(answer?.schemas);
    const modules = loaded?.filter((url) => !schemas.has(url));
    expect(offendingModules(modules, contracts)).toStrictEqual([]);
  });

  test("parses as the source does", () => {
    const [[answer] = []] = printed;
    expect(answer?.broken).toMatchObject({ ok: false, failure: { kind: "not-json" } });
  });

  test("lists the four written formats and the two read ones", () => {
    const [[answer] = []] = printed;
    expect(answer?.formats).toStrictEqual([
      "written oxlint-baseline",
      "written check-answer",
      "written tsconfig-baseline",
      "written tsconfig-answer",
      "read oxlint-report",
      "read tsconfig-resolved",
    ]);
  });

  test("resolves each format's JSON Schema by name, to a file the package holds", () => {
    const [[answer] = []] = printed;
    const files = FORMATS.map((format) => path.join(dir, "json", `${format}.schema.json`));
    expect(answer?.schemas).toStrictEqual(files.map((file) => pathToFileURL(file).href));
    expect(files.filter((file) => !existsSync(file))).toStrictEqual([]);
  });
});
