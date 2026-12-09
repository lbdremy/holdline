// The package as a dependent installs it: src/ compiled by the build's configuration into a
// temporary folder that carries this package.json's name, type and exports, beside json/ and the
// dependencies. Its doors (`@lbdremy/holdline/schemas`, `@lbdremy/holdline/knip-reporter`) then resolve by name,
// through the real `exports`, to the JavaScript a release publishes.
import { spawnSync } from "node:child_process";
import { cpSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Schema } from "effect";

/** The repository's root. */
export const ROOT = path.join(import.meta.dirname, "../../..");

const Manifest = Schema.Struct({
  name: Schema.String,
  type: Schema.String,
  exports: Schema.Record(Schema.String, Schema.String),
});

/** Runs `command` with `args` in `cwd`, with no shell, and returns its stdout; a status other than
 *  0 throws, with what the command printed. */
export function run(command: string, args: readonly string[], cwd: string): string {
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
export function buildPackage(dir: string): void {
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
