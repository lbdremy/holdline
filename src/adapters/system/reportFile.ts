// A report `--report` names, read from the machine: missing when nothing is at its path,
// unreadable when what is there cannot be read as a file (a folder, a file without the right to
// read it), with the system's message, and otherwise its whole text, as UTF-8.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { Effect } from "effect";
import type { ReportFile } from "../../core/knip/index.js";

/** The report `file` names, by its path from `cwd` or absolute. */
export const readReportFile = (
  file: string,
  cwd: string = process.cwd(),
): Effect.Effect<ReportFile> =>
  Effect.sync((): ReportFile => {
    const at = path.resolve(cwd, file);
    if (!existsSync(at)) {
      return { kind: "missing" };
    }
    try {
      return { kind: "text", text: readFileSync(at, "utf8") };
    } catch (error) {
      return {
        kind: "unreadable",
        message: error instanceof Error ? error.message : String(error),
      };
    }
  });
