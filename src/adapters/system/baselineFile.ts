// A baseline in the working directory, named by the command that holds it (`oxlint-baseline.json`,
// `tsconfig-baseline.json`): whether it exists, reading it, and writing it whole.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { Effect } from "effect";

/** Whether the baseline `file` exists in `cwd`. */
export const baselineExists = (file: string, cwd: string = process.cwd()): Effect.Effect<boolean> =>
  Effect.sync(() => existsSync(path.join(cwd, file)));

/** The text of the baseline `file` in `cwd`, or `null` when there is none. A read that fails is a
 *  defect. */
export const readBaseline = (
  file: string,
  cwd: string = process.cwd(),
): Effect.Effect<string | null> =>
  Effect.sync(() => {
    const at = path.join(cwd, file);
    return existsSync(at) ? readFileSync(at, "utf8") : null;
  });

/** Writes `text` as the whole baseline `file` in `cwd`. A write that fails is a defect. */
export const writeBaseline = (
  file: string,
  text: string,
  cwd: string = process.cwd(),
): Effect.Effect<void> =>
  Effect.sync(() => {
    writeFileSync(path.join(cwd, file), text);
  });
