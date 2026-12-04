// `oxlint-baseline.json` in the working directory: whether it exists, and writing it whole.
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { Effect } from "effect";
import { BASELINE_FILE } from "../core/oxlint/index.js";

/** Whether the baseline exists in `cwd`. */
export const baselineExists = (cwd: string = process.cwd()): Effect.Effect<boolean> =>
  Effect.sync(() => existsSync(path.join(cwd, BASELINE_FILE)));

/** Writes `text` as the whole baseline in `cwd`. A write that fails is a defect. */
export const writeBaseline = (text: string, cwd: string = process.cwd()): Effect.Effect<void> =>
  Effect.sync(() => {
    writeFileSync(path.join(cwd, BASELINE_FILE), text);
  });
