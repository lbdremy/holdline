// The files holdline reads the directives of, which must be the files Oxlint linted: those git
// tracks or leaves unignored, with an extension Oxlint lints, that still exist, outside the
// `ignorePatterns` of the Oxlint configuration at the working directory's root. Ported from phax's
// scripts/lint-baseline.ts at a5bbcf4; `.oxlintrc.json` is read as Oxlint reads it, with its
// comments and trailing commas.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { Effect } from "effect";
import type { Listing } from "../../core/oxlint/index.js";
import { gitFiles } from "./git.js";

/** The extensions Oxlint lints. */
const LINTED = new Set([".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx"]);

/** The Oxlint configuration whose `ignorePatterns` are read. */
const CONFIG = ".oxlintrc.json";

/** The index after the string that opens at `start`, its escapes skipped. */
function stringEnd(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length) {
    const char = text[index];
    if (char === '"') {
      return index + 1;
    }
    index += char === "\\" ? 2 : 1;
  }
  return text.length;
}

/** The index where the comment that opens at `start` ends: a line comment before its newline, a
 *  block comment after its `*\/`. */
function commentEnd(text: string, start: number): number {
  const block = text[start + 1] === "*";
  const close = text.indexOf(block ? "*/" : "\n", start + 2);
  if (close === -1) {
    return text.length;
  }
  return block ? close + 2 : close;
}

/** `text` rewritten outside its strings: `step` reads from an index outside a string and answers
 *  what to keep and the index to go on from; each string is kept as it is. */
function outsideStrings(text: string, step: (index: number) => readonly [string, number]): string {
  const kept: string[] = [];
  let index = 0;
  while (index < text.length) {
    if (text[index] === '"') {
      const end = stringEnd(text, index);
      kept.push(text.slice(index, end));
      index = end;
    } else {
      const [piece, next] = step(index);
      kept.push(piece);
      index = next;
    }
  }
  return kept.join("");
}

/** `text` with each comment read as a space. */
const withoutComments = (text: string): string =>
  outsideStrings(text, (index) => {
    const char = text[index] ?? "";
    const next = text[index + 1];
    return char === "/" && (next === "/" || next === "*")
      ? [" ", commentEnd(text, index)]
      : [char, index + 1];
  });

/** What follows a trailing comma: white space, then the bracket that closes an object or array. */
const CLOSES = /\s*[}\]]/uy;

/** `text` without the commas that close nothing. */
const withoutTrailingCommas = (text: string): string =>
  outsideStrings(text, (index) => {
    const char = text[index] ?? "";
    CLOSES.lastIndex = index + 1;
    return [char === "," && CLOSES.test(text) ? "" : char, index + 1];
  });

/** `text` without its comments and trailing commas, strings kept as they are: JSON when `text` is
 *  JSON with comments. */
const jsonOfJsonc = (text: string): string => withoutTrailingCommas(withoutComments(text));

/** The configuration's `ignorePatterns`, gitignore-style, as globs over the listed paths: a
 *  trailing `/` is dropped, a pattern without `/` matches at any depth, and each matches what it
 *  names and everything under it. */
function ignoreGlobs(config: unknown): readonly string[] {
  const patterns: unknown =
    typeof config === "object" && config !== null ? Reflect.get(config, "ignorePatterns") : [];
  if (!Array.isArray(patterns)) {
    return [];
  }
  return patterns.flatMap((pattern: unknown) => {
    if (typeof pattern !== "string") {
      return [];
    }
    const bare = pattern.replace(/\/+$/u, "");
    const anchored = bare.includes("/") ? [bare] : [bare, `**/${bare}`];
    return anchored.flatMap((glob) => [glob, `${glob}/**`]);
  });
}

/** The globs of the configuration at `cwd`'s root; none when there is none, or it is not JSON
 *  with comments: the file count then names any difference with what Oxlint linted. */
function configuredGlobs(cwd: string): readonly string[] {
  const file = path.join(cwd, CONFIG);
  if (!existsSync(file)) {
    return [];
  }
  try {
    return ignoreGlobs(JSON.parse(jsonOfJsonc(readFileSync(file, "utf8"))));
  } catch {
    return [];
  }
}

/** The files Oxlint lints in `cwd`, as git lists them, or why git cannot list them. */
export const listedFiles = (cwd: string = process.cwd()): Effect.Effect<Listing> =>
  Effect.map(gitFiles(cwd), (listing): Listing => {
    if (!listing.ok) {
      return listing;
    }
    const globs = configuredGlobs(cwd);
    return {
      ok: true,
      files: listing.files.filter(
        (file) =>
          LINTED.has(path.extname(file)) &&
          existsSync(path.join(cwd, file)) &&
          !globs.some((glob) => path.matchesGlob(file, glob)),
      ),
    };
  });
