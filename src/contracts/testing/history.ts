// The history lock, history.lock.json: for each format, the digest of the source of every shape at a
// released stamp. A release records the digests; from then on a released shape is never edited, and
// a change takes a new stamp. The check reads no file: its caller gives it each frozen module's
// source and shape.
//
// The digest pins one module's text. It sees neither what that module imports, so a frozen module
// imports only `effect`, nor the upgrade from its shape, which the format's definition holds and
// which follows the current shape.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { Predicate, Result, Schema } from "effect";

const Lock = Schema.Struct({
  formats: Schema.Record(
    Schema.String,
    Schema.Record(
      Schema.String,
      Schema.String.check(Schema.isPattern(/^sha256-[A-Za-z0-9+/]{43}=$/u)),
    ),
  ),
});

/** `{ formats: { <format>: { <stamp>: "sha256-<base64>" } } }`. */
type HistoryLock = typeof Lock.Type;

const decodeLock = Schema.decodeUnknownResult(Schema.fromJsonString(Lock), {
  onExcessProperty: "error",
});

/** The lock `text` holds, or why it is not a lock, naming the path that does not match. */
export function readLock(text: string): Result.Result<HistoryLock, string> {
  return Result.mapError(decodeLock(text), String);
}

/** Whether the lock records no stamp: nothing is released, so shapes change in place. */
export function recordsNoStamp(lock: HistoryLock): boolean {
  return Object.values(lock.formats).every((stamps) => Object.keys(stamps).length === 0);
}

/** What the lock records of a module: the SHA-256 of its source text. */
export function digestOf(source: string): string {
  return `sha256-${createHash("sha256").update(source, "utf8").digest("base64")}`;
}

/** What the check needs of a written format. */
interface Written {
  readonly kind: "written";
  readonly stamp: string;
  readonly shape: unknown;
  readonly frozen: readonly { readonly stamp: string }[];
}

/** What the check needs of a registry: its formats, by name. */
interface Registry {
  readonly parse: Readonly<Record<string, Written | { readonly kind: "read" }>>;
}

/** The module that holds the shape of a (format, stamp): its source text and the shape it exports,
 *  each `undefined` when there is none. */
interface FrozenModules {
  readonly sourceOf: (format: string, stamp: string) => string | undefined;
  readonly shapeOf: (format: string, stamp: string) => unknown;
}

interface Failure {
  readonly format: string;
  readonly stamp: string;
  readonly message: string;
}

function failure(format: string, stamp: string, what: string): Failure {
  return { format, stamp, message: `${format} ${stamp}: ${what}.` };
}

function writtenFormats(registry: Registry): ReadonlyMap<string, Written> {
  return new Map(
    Object.entries(registry.parse).flatMap(([name, format]) =>
      format.kind === "written" ? [[name, format] as const] : [],
    ),
  );
}

/** What a shape's documents may hold, as the JSON Schema derived the way a written format's is. */
function derived(shape: unknown): unknown {
  return Schema.isSchema(shape)
    ? Schema.toJsonSchemaDocument(shape, { onExcessProperty: "error" })
    : undefined;
}

/** Why the locked (format, stamp) no longer holds, or `null` when it does. */
function broken(
  written: Written | undefined,
  locked: { readonly format: string; readonly stamp: string; readonly digest: string },
  modules: FrozenModules,
): string | null {
  const { format, stamp, digest } = locked;
  if (written === undefined) {
    return "the lock records it, but there is no such written format";
  }
  const current = written.stamp === stamp;
  if (!current && !written.frozen.some((older) => older.stamp === stamp)) {
    return "the lock records it, but the format no longer reads that stamp";
  }
  const source = modules.sourceOf(format, stamp);
  if (source === undefined) {
    return "the lock records it, but its frozen module is missing";
  }
  if (digestOf(source) !== digest) {
    return "the frozen shape differs from its locked digest";
  }
  if (!current) {
    return null;
  }
  const shape = modules.shapeOf(format, stamp);
  if (shape === undefined) {
    return "its frozen module does not export exactly one schema";
  }
  return isDeepStrictEqual(derived(written.shape), derived(shape))
    ? null
    : "the current shape differs from the one frozen at this stamp; a change takes a new stamp";
}

/** The failures of `registry` against `lock`: every locked shape that is gone or was edited, every
 *  current shape that left the one released at its stamp, and every frozen shape not locked. */
export function checkHistory({
  registry,
  lock,
  ...modules
}: FrozenModules & {
  readonly registry: Registry;
  readonly lock: HistoryLock;
}): readonly Failure[] {
  const written = writtenFormats(registry);
  const locked = Object.entries(lock.formats).flatMap(([format, stamps]) =>
    Object.entries(stamps).flatMap(([stamp, digest]): Failure[] => {
      const why = broken(written.get(format), { format, stamp, digest }, modules);
      return why === null ? [] : [failure(format, stamp, why)];
    }),
  );
  const unlocked = [...written].flatMap(([format, { frozen }]) =>
    frozen
      .filter(({ stamp }) => lock.formats[format]?.[stamp] === undefined)
      .map(({ stamp }) => failure(format, stamp, "the frozen shape is missing from the lock")),
  );
  return [...locked, ...unlocked];
}

// The convention: the shape of <format> released at <X.Y.Z> is frozen in
// src/contracts/frozen/<format>/v<X.Y.Z>.ts, a module whose only schema export is that shape. The
// folder is the format's name as is and the stamp keeps its dots, so no two (format, stamp) share a
// path (0.1.0 and 0.10.0 do not collide).
export function frozenModulePath(format: string, stamp: string): string {
  return `src/contracts/frozen/${format}/v${stamp}.ts`;
}

/** The one schema the module at `file` exports, or `undefined`. */
async function exportedShape(file: string): Promise<unknown> {
  const loaded: unknown = await import(file);
  const exported: readonly unknown[] = Predicate.isObject(loaded) ? Object.values(loaded) : [];
  const shapes = exported.filter((value) => Schema.isSchema(value));
  return shapes.length === 1 ? shapes[0] : undefined;
}

/** The frozen modules of the repository at `root`, by the convention, for every stamp `lock`
 *  records. */
export async function repositoryModules(root: string, lock: HistoryLock): Promise<FrozenModules> {
  const fileOf = (format: string, stamp: string): string =>
    path.join(root, frozenModulePath(format, stamp));
  const files = Object.entries(lock.formats)
    .flatMap(([format, stamps]) => Object.keys(stamps).map((stamp) => fileOf(format, stamp)))
    .filter((file) => existsSync(file));
  const shapes = new Map(
    await Promise.all(files.map(async (file) => [file, await exportedShape(file)] as const)),
  );
  return {
    sourceOf: (format, stamp): string | undefined => {
      const file = fileOf(format, stamp);
      return existsSync(file) ? readFileSync(file, "utf8") : undefined;
    },
    shapeOf: (format, stamp): unknown => shapes.get(fileOf(format, stamp)),
  };
}
