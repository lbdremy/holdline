// The `typescript` package installed where holdline runs, found as Node finds a package: its
// package.json under `node_modules/typescript/` in the working folder, or the nearest folder above
// it that has one. Its `version` is read, never run.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { Effect, Result, Schema } from "effect";
import type { InstalledTypescript } from "../../core/tsconfig/index.js";

const MANIFEST = path.join("node_modules", "typescript", "package.json");

const decodeManifest = Schema.decodeUnknownResult(Schema.Struct({ version: Schema.String }));

/** The package.json of the nearest `typescript` package from `cwd` up, or `null` for none. */
function nearestManifest(cwd: string): string | null {
  let dir = path.resolve(cwd);
  for (;;) {
    const file = path.join(dir, MANIFEST);
    if (existsSync(file)) {
      return file;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

/** The version `file` declares, or why it cannot be read. */
function versionIn(file: string): InstalledTypescript {
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { kind: "unreadable", file, message };
  }
  const decoded = decodeManifest(manifest);
  return Result.isFailure(decoded)
    ? { kind: "unreadable", file, message: "it declares no version" }
    : { kind: "version", version: decoded.success.version, file };
}

/** The `typescript` package installed for `cwd`: none, its version, or why it cannot be read. */
export const installedTypescript = (
  cwd: string = process.cwd(),
): Effect.Effect<InstalledTypescript> =>
  Effect.sync((): InstalledTypescript => {
    const file = nearestManifest(cwd);
    return file === null ? { kind: "none" } : versionIn(file);
  });
