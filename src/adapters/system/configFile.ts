// A file of the project, by its path from the working directory: the configuration `--project`
// names, read as text, and any file a tsconfig command decides to write, written whole.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { Effect } from "effect";

/** The text of `file` in `cwd`, or `null` when there is none. A read that fails is a defect. */
export const readConfigFile = (
  file: string,
  cwd: string = process.cwd(),
): Effect.Effect<string | null> =>
  Effect.sync(() => {
    const at = path.join(cwd, file);
    return existsSync(at) ? readFileSync(at, "utf8") : null;
  });

/** Writes `text` as the whole of `file` in `cwd`. A write that fails is a defect. */
export const writeConfigFile = (
  file: string,
  text: string,
  cwd: string = process.cwd(),
): Effect.Effect<void> =>
  Effect.sync(() => {
    writeFileSync(path.join(cwd, file), text);
  });
