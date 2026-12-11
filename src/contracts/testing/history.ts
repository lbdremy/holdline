// The history lock, history.lock.json: for each format, the digest of the source of every shape at a
// released stamp. A release records the digests; from then on a released shape is never edited, and
// a change takes a new stamp: the opened version, the one package.json names between two releases,
// never a patch. Until the release locks it, that stamp's module already exports its shape. The
// check reads no file: its caller gives it each frozen module's source and exports.
//
// The digest pins one module's text, so a released shape is pinned by its source, not by a JSON
// Schema derived from it: Effect leaves out of a JSON Schema every filter that has no JSON Schema
// form, and every decoding transformation. The check therefore holds the format's definition to the
// very values its frozen modules export: the current shape at a locked stamp, each frozen shape, and
// each upgrade, which the module of the stamp it reads into exports beside its shape. The digest
// sees nothing a module imports, so a frozen module imports only `effect`, the unknown marker and
// the type of the frozen shape it upgrades from, which its own module pins.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Predicate, Result, Schema } from "effect";
import { compareStamps } from "../stamp.js";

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

/** What the lock records of a module: the SHA-256 of its source text. */
export function digestOf(source: string): string {
  return `sha256-${createHash("sha256").update(source, "utf8").digest("base64")}`;
}

/** What the check needs of a written format. */
interface Written {
  readonly kind: "written";
  readonly stamp: string;
  readonly shape: unknown;
  readonly frozen: readonly {
    readonly stamp: string;
    readonly shape: unknown;
    readonly upgrade: unknown;
  }[];
}

/** What the check needs of a registry: its formats, by name. */
interface Registry {
  readonly parse: Readonly<Record<string, Written | { readonly kind: "read" }>>;
}

/** The module that holds the shape of a (format, stamp): its source text, the shape it exports and
 *  the upgrade it exports from the stamp before, each `undefined` when there is none. */
interface FrozenModules {
  readonly sourceOf: (format: string, stamp: string) => string | undefined;
  readonly shapeOf: (format: string, stamp: string) => unknown;
  readonly upgradeOf: (format: string, stamp: string) => unknown;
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

// The convention: the shape of <format> released at <X.Y.Z> is frozen in
// src/contracts/frozen/<format>/v<X.Y.Z>.ts, a module whose only schema export is that shape and
// which, unless X.Y.Z is the format's first stamp, exports as `upgrade` the function that reads a
// value of the stamp before into it. The folder is the format's name as is and the stamp keeps its
// dots, so no two (format, stamp) share a path (0.1.0 and 0.10.0 do not collide).
export function frozenModulePath(format: string, stamp: string): string {
  return `src/contracts/frozen/${format}/v${stamp}.ts`;
}

/** The minor to open instead of `version` when it is a patch, in which no format changes. */
function minorToOpen(version: string): string | undefined {
  const [major, minor, patch] = version.split(".").map(Number);
  return major === undefined || minor === undefined || patch === 0
    ? undefined
    : `${major}.${minor + 1}.0`;
}

/** The refusal of a format change in a patch, naming the minor to open. */
function minorOnly(minor: string): string {
  return `a format changes only in a minor or major release; open ${minor} with \`pnpm release:open ${minor}\``;
}

/** Why the locked (format, stamp) no longer holds, or `null` when it does. Its module's source must
 *  have the locked digest, and the shape the format reads at that stamp must be the module's export
 *  itself: two shapes that derive one JSON Schema may still decode differently. */
function broken(
  written: Written | undefined,
  locked: { readonly format: string; readonly stamp: string; readonly digest: string },
  { opened, modules }: { readonly opened: string; readonly modules: FrozenModules },
): string | null {
  const { format, stamp, digest } = locked;
  if (written === undefined) {
    return "the lock records it, but there is no such written format";
  }
  const read =
    written.stamp === stamp
      ? written.shape
      : written.frozen.find((older) => older.stamp === stamp)?.shape;
  if (read === undefined) {
    return "the lock records it, but the format no longer reads that stamp";
  }
  const source = modules.sourceOf(format, stamp);
  if (source === undefined) {
    return "the lock records it, but its frozen module is missing";
  }
  if (digestOf(source) !== digest) {
    return "the frozen shape differs from its locked digest";
  }
  const exported = modules.shapeOf(format, stamp);
  if (exported === undefined) {
    return "its frozen module does not export exactly one schema";
  }
  if (read === exported) {
    return null;
  }
  if (written.stamp !== stamp) {
    return "the frozen shape must be the one its frozen module exports";
  }
  const minor = minorToOpen(opened);
  return minor === undefined
    ? `the current shape must be the one its frozen module exports; a change takes the opened version's stamp, ${opened}, in ${frozenModulePath(format, opened)}, which exports the upgrade from ${stamp}`
    : `the current shape must be the one its frozen module exports; ${minorOnly(minor)}`;
}

/** Why the current stamp of `written`, which the lock does not record, cannot be the next release's,
 *  or `null` when it can: it is the opened version, not a patch, and its module exports the current
 *  shape. */
function unreleased(
  [format, { stamp, shape }]: readonly [string, Written],
  { opened, modules }: { readonly opened: string; readonly modules: FrozenModules },
): string | null {
  if (stamp !== opened) {
    return `an unreleased stamp is the opened version, ${opened}`;
  }
  const minor = minorToOpen(stamp);
  if (minor !== undefined) {
    return minorOnly(minor);
  }
  const file = frozenModulePath(format, stamp);
  if (modules.sourceOf(format, stamp) === undefined) {
    return `the current shape must be exported by ${file}, which does not exist`;
  }
  return modules.shapeOf(format, stamp) === shape
    ? null
    : `the current shape must be the one ${file} exports`;
}

/** The stamp of `written` right after `stamp`: the lowest of its stamps above it. */
function nextStamp(written: Written, stamp: string): string | undefined {
  const above = [written.stamp, ...written.frozen.map((older) => older.stamp)].filter(
    (other) => compareStamps(other, stamp) > 0,
  );
  return above.find((candidate) => above.every((other) => compareStamps(candidate, other) <= 0));
}

/** The frozen shapes of `written` whose upgrade is not the one the module of the next stamp
 *  exports, once that stamp is locked. An upgrade reads into the shape of the next stamp, the
 *  current one while a format has a single frozen shape. A format's second change makes the upgrade
 *  of its oldest shape a chain through the next stamps' upgrades; the kit does not compose one yet,
 *  and an upgrade composed in the definition fails here, since it is no module's export. */
function strayUpgrades(
  [format, written]: readonly [string, Written],
  lock: HistoryLock,
  modules: FrozenModules,
): readonly Failure[] {
  return written.frozen.flatMap(({ stamp, upgrade }) => {
    const next = nextStamp(written, stamp);
    if (next === undefined || lock.formats[format]?.[next] === undefined) {
      return [];
    }
    return upgrade === modules.upgradeOf(format, next)
      ? []
      : [
          failure(
            format,
            stamp,
            `its upgrade must be the one the frozen module of ${next} exports`,
          ),
        ];
  });
}

/** The failures of `registry` against `lock`: every locked shape that is gone, was edited, or is not
 *  the one its frozen module exports, every upgrade not taken from the frozen module of the stamp
 *  it reads into, every frozen shape not locked, and every current stamp not locked that is not the
 *  `opened` version (the X.Y.Z `package.json` names), is a patch, or whose module does not export
 *  the current shape. */
export function checkHistory({
  registry,
  lock,
  opened,
  ...modules
}: FrozenModules & {
  readonly registry: Registry;
  readonly lock: HistoryLock;
  readonly opened: string;
}): readonly Failure[] {
  const written = writtenFormats(registry);
  const locked = Object.entries(lock.formats).flatMap(([format, stamps]) =>
    Object.entries(stamps).flatMap(([stamp, digest]): Failure[] => {
      const why = broken(written.get(format), { format, stamp, digest }, { opened, modules });
      return why === null ? [] : [failure(format, stamp, why)];
    }),
  );
  const upgrades = [...written].flatMap((entry) => strayUpgrades(entry, lock, modules));
  const unlocked = [...written].flatMap(([format, { frozen }]) =>
    frozen
      .filter(({ stamp }) => lock.formats[format]?.[stamp] === undefined)
      .map(({ stamp }) => failure(format, stamp, "the frozen shape is missing from the lock")),
  );
  const pending = [...written].flatMap((entry): Failure[] => {
    const [format, { stamp }] = entry;
    if (lock.formats[format]?.[stamp] !== undefined) {
      return [];
    }
    const why = unreleased(entry, { opened, modules });
    return why === null ? [] : [failure(format, stamp, why)];
  });
  return [...locked, ...upgrades, ...unlocked, ...pending];
}

/** What the module at `file` exports: its one schema and its `upgrade`, each `undefined` when there
 *  is none. */
async function exportsOf(
  file: string,
): Promise<{ readonly shape: unknown; readonly upgrade: unknown }> {
  const loaded: unknown = await import(file);
  const exported: readonly unknown[] = Predicate.isObject(loaded) ? Object.values(loaded) : [];
  const shapes = exported.filter((value) => Schema.isSchema(value));
  return {
    shape: shapes.length === 1 ? shapes[0] : undefined,
    upgrade: Predicate.hasProperty(loaded, "upgrade") ? loaded.upgrade : undefined,
  };
}

/** The frozen modules of the repository at `root`, by the convention, for every stamp `lock`
 *  records and the current stamp of every written format of `registry`. */
export async function repositoryModules(
  root: string,
  lock: HistoryLock,
  registry: Registry,
): Promise<FrozenModules> {
  const fileOf = (format: string, stamp: string): string =>
    path.join(root, frozenModulePath(format, stamp));
  const locked = Object.entries(lock.formats).flatMap(([format, stamps]) =>
    Object.keys(stamps).map((stamp) => fileOf(format, stamp)),
  );
  const current = [...writtenFormats(registry)].map(([format, { stamp }]) => fileOf(format, stamp));
  const files = [...new Set([...locked, ...current])].filter((file) => existsSync(file));
  const loaded = new Map(
    await Promise.all(files.map(async (file) => [file, await exportsOf(file)] as const)),
  );
  return {
    sourceOf: (format, stamp): string | undefined => {
      const file = fileOf(format, stamp);
      return existsSync(file) ? readFileSync(file, "utf8") : undefined;
    },
    shapeOf: (format, stamp): unknown => loaded.get(fileOf(format, stamp))?.shape,
    upgradeOf: (format, stamp): unknown => loaded.get(fileOf(format, stamp))?.upgrade,
  };
}
