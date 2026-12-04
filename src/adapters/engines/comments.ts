// The comments of the listed files, as oxc-parser reads them, each with the line it starts on. A
// file whose text holds no `lint-disable` holds no directive and is not parsed, as in phax.
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { Effect } from "effect";
import { parseSync } from "oxc-parser";
import type { Comment, FileComments } from "../../core/oxlint/index.js";

/** What a directive's comment holds, whichever tool's prefix it has. */
const DIRECTIVE_MARK = "lint-disable";

/** The comments of `text`, parsed as the file `file` (its extension names the language), each
 *  with its line, from 1. */
function commentsOf(file: string, text: string): readonly Comment[] {
  const comments: Comment[] = [];
  let line = 1;
  let at = 0;
  for (const { value, start } of parseSync(file, text).comments) {
    for (; at < start; at += 1) {
      if (text[at] === "\n") {
        line += 1;
      }
    }
    comments.push({ value, line });
  }
  return comments;
}

/** The comments of each of `files`, read in `cwd`. A file that cannot be read is a defect. */
export const readComments = (
  files: readonly string[],
  cwd: string = process.cwd(),
): Effect.Effect<readonly FileComments[]> =>
  Effect.sync(() =>
    files.map((file) => {
      const text = readFileSync(path.join(cwd, file), "utf8");
      return { file, comments: text.includes(DIRECTIVE_MARK) ? commentsOf(file, text) : [] };
    }),
  );
