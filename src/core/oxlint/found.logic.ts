// What the code has, as the baseline counts it: every diagnostic of the report, whatever its
// severity, under kind `diagnostic`, and every directive once per rule it names, under `line` or
// `file`, all per file, rule and kind and never by line. A directive that names no rule is counted
// under none: it is listed on its own. The listed files must be the files Oxlint linted.
import { counted } from "../baseline/index.js";
import type { Occurrence } from "../baseline/index.js";
import type { Refusal } from "./answer.logic.js";
import type { Directive } from "./directives.logic.js";
import type { Diagnostic } from "./report.logic.js";

/** What an Oxlint entry counts. */
export type OxlintKind = "diagnostic" | Directive["kind"];

/** A directive that names no rule: its file, its line and its directive. */
export interface Ruleless {
  readonly file: string;
  readonly line: number;
  readonly directive: string;
}

/** Every place the baseline counts: a directive once per rule it names, with its own reason, and
 *  every diagnostic. */
export function occurrencesOf(
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
): readonly Occurrence<OxlintKind>[] {
  return [
    ...directives.flatMap(({ file, kind, rules, reason }) =>
      rules.map((rule) => ({ file, rule, kind, reason })),
    ),
    ...diagnostics.map(({ file, rule }) => ({
      file,
      rule,
      kind: "diagnostic" as const,
      reason: "",
    })),
  ];
}

/** Which of two ruleless directives comes first: by file, then line. */
function byPlace(a: Ruleless, b: Ruleless): number {
  if (a.file !== b.file) {
    return a.file < b.file ? -1 : 1;
  }
  return a.line - b.line;
}

/** The directives that name no rule, by file and line. */
export function rulelessOf(directives: readonly Directive[]): readonly Ruleless[] {
  return directives
    .filter(({ rules }) => rules.length === 0)
    .map(({ file, line, word }) => ({ file, line, directive: word }))
    .toSorted(byPlace);
}

/** The refusal of a report of other files than the listed ones, naming both numbers; `undefined`
 *  when Oxlint linted as many files as holdline lists. */
export function fileCountRefusal(numberOfFiles: number, listed: number): Refusal | undefined {
  if (numberOfFiles === listed) {
    return undefined;
  }
  return {
    reason: "file-count",
    message: `Oxlint linted ${counted(numberOfFiles, "file", "files")}; holdline reads the directives of ${String(listed)}. Lint the whole project (\`oxlint -f json .\`).`,
  };
}
