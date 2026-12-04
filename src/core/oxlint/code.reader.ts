// What every Oxlint command reads of the code, in the order its refusals take: the report first,
// then the listed files and their number against the report's, and only then the listed files'
// comments, so that nothing is listed or parsed after a refusal.
import { Effect } from "effect";
import { foundCounts } from "../baseline/index.js";
import type { Found } from "../baseline/index.js";
import type { OxlintCommand, Refusal } from "./answer.logic.js";
import { directivesOf } from "./directives.logic.js";
import { fileCountRefusal, occurrencesOf, rulelessOf } from "./found.logic.js";
import type { OxlintKind, Ruleless } from "./found.logic.js";
import { readReport } from "./report.logic.js";
import type { Report } from "./report.logic.js";

/** What stdin holds: a terminal, never read, or the text piped in. */
export type Stdin =
  | { readonly kind: "terminal" }
  | { readonly kind: "text"; readonly text: string };

/** A comment of a file, as the parser gives it: its text without `//` or `/* *\/`, and the line it
 *  starts on, from 1. */
export interface Comment {
  readonly value: string;
  readonly line: number;
}

/** The files holdline reads the directives of, or why git could not list them. */
export type Listing =
  | { readonly ok: true; readonly files: readonly string[] }
  | { readonly ok: false; readonly message: string };

/** A listed file's comments. */
export interface FileComments {
  readonly file: string;
  readonly comments: readonly Comment[];
}

/** What a command gathers of the code, each asked only when the command reaches it. */
export interface CodeInputs {
  readonly stdin: () => Effect.Effect<Stdin>;
  readonly listed: () => Effect.Effect<Listing>;
  readonly comments: (files: readonly string[]) => Effect.Effect<readonly FileComments[]>;
}

/** The report and the listed files, or the first refusal met. */
type Read =
  | { readonly ok: true; readonly report: Report; readonly files: readonly string[] }
  | { readonly ok: false; readonly refusal: Refusal };

const refusedWith = (refusal: Refusal): Read => ({ ok: false, refusal });

/** Reads the report, then lists the files and checks their number against the report's. */
export function readReportAndFiles(
  inputs: Pick<CodeInputs, "stdin" | "listed">,
  command: OxlintCommand,
): Effect.Effect<Read> {
  return Effect.gen(function* () {
    const read = readReport(yield* inputs.stdin(), command);
    if (!read.ok) {
      return refusedWith(read.refusal);
    }
    const listing = yield* inputs.listed();
    if (!listing.ok) {
      return refusedWith({
        reason: "no-file-list",
        message: `holdline reads the directives of the files git lists, and git cannot list them here (${listing.message}): run \`holdline oxlint ${command}\` in a git repository.`,
      });
    }
    const counted = fileCountRefusal(read.report.numberOfFiles, listing.files.length);
    return counted === undefined
      ? { ok: true as const, report: read.report, files: listing.files }
      : refusedWith(counted);
  });
}

/** What the code has: the counts per file, rule and kind, and the directives that name no rule. */
export interface Had {
  readonly found: readonly Found<OxlintKind>[];
  readonly ruleless: readonly Ruleless[];
}

/** Reads the listed files' comments and counts them with the report's diagnostics. */
export function foundIn(
  inputs: Pick<CodeInputs, "comments">,
  report: Report,
  files: readonly string[],
): Effect.Effect<Had> {
  return Effect.map(inputs.comments(files), (listed) => {
    const directives = listed.flatMap(({ file, comments }) => directivesOf(file, comments));
    return {
      found: foundCounts(occurrencesOf(directives, report.diagnostics)),
      ruleless: rulelessOf(directives),
    };
  });
}
