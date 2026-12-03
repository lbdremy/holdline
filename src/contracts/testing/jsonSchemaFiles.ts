// The files of `json/`: one JSON Schema per format of a registry, written by the generator and
// held fresh by the tests. Files are compared as parsed JSON, never as bytes, so that oxfmt may
// format them.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

const SUFFIX = ".schema.json";

/** What these helpers need of a registry: each format's JSON Schema, by name. */
interface Registry {
  readonly jsonSchemas: Readonly<Record<string, unknown>>;
}

/** One way a folder of schema files differs from a registry, about one format. */
interface Problem {
  readonly format: string;
  readonly message: string;
}

/** Writes `<dir>/<format>.schema.json` for every format of `registry`; `dir` is created only when
 *  there is a file to write. */
export function writeJsonSchemaFiles(registry: Registry, dir: string): void {
  for (const [format, schema] of Object.entries(registry.jsonSchemas)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `${format}${SUFFIX}`), `${JSON.stringify(schema, null, 2)}\n`);
  }
}

/** Whether the file's text is `schema` as parsed JSON; text that is not JSON is not. */
function holds(text: string, schema: unknown): boolean {
  try {
    return isDeepStrictEqual(JSON.parse(text), schema);
  } catch {
    return false;
  }
}

/** The problems of `dir` against `registry`: a format's file that is missing or differs from its
 *  schema, and a schema file that names no format. A missing `dir` holds no file. */
export function staleJsonSchemaFiles(registry: Registry, dir: string): readonly Problem[] {
  const present = new Set(
    existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(SUFFIX)) : [],
  );
  const expected = Object.entries(registry.jsonSchemas).flatMap(([format, schema]): Problem[] => {
    const file = `${format}${SUFFIX}`;
    if (!present.delete(file)) {
      return [{ format, message: `${format}: ${file} is missing.` }];
    }
    return holds(readFileSync(path.join(dir, file), "utf8"), schema)
      ? []
      : [{ format, message: `${format}: ${file} does not match its current shape.` }];
  });
  const extra = [...present].map((file): Problem => {
    const format = file.slice(0, -SUFFIX.length);
    return { format, message: `${format}: ${file} names no format; delete it.` };
  });
  return [...expected, ...extra];
}
