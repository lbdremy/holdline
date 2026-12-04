// The disable directives among a file's comments: what each turns off, for a line or from where it
// stands, and why it says so. Ported from phax's scripts/lintBaseline.ts at a5bbcf4: a directive is
// a comment that starts with `oxlint-disable…` or `eslint-disable…`, names its rules separated by
// commas, and may give its reason after ` -- `; an `-enable` turns nothing off and is none. A rule
// written `eslint/<rule>` is read as `<rule>`.

/** A comment as the directives are read from it: its text without `//` or `/* *\/`, and the line
 *  it starts on, from 1. */
interface CommentText {
  readonly value: string;
  readonly line: number;
}

/** What a directive turns off: one line (`-next-line`, `-line`) or the rest of the file
 *  (`-disable`). */
type DirectiveKind = "line" | "file";

/** A directive as its comment writes it. `word` is its directive (`oxlint-disable-next-line`);
 *  `rules` are empty when it names none, and so turns every rule off. */
interface Parsed {
  readonly word: string;
  readonly kind: DirectiveKind;
  readonly rules: readonly string[];
  readonly reason: string;
}

/** A directive of a listed file, at its line. */
export interface Directive extends Parsed {
  readonly file: string;
  readonly line: number;
}

const DIRECTIVE =
  /^(?<word>(?:oxlint|eslint)-(?<keyword>disable-next-line|disable-line|disable|enable))(?=\s|$)(?<rest>[\s\S]*)$/u;

const SEPARATOR = /\s-{2,}(?:\s|$)/u;

/** A rule as its diagnostics are counted: the `eslint` plugin's is written bare. */
const bare = (rule: string): string => rule.replace(/^eslint\//u, "");

/** Reads one comment's text; `undefined` when it is no disable directive. */
function parseDirective(value: string): Parsed | undefined {
  const { word = "", keyword = "", rest = "" } = DIRECTIVE.exec(value.trim())?.groups ?? {};
  if (word === "" || keyword === "enable") {
    return undefined;
  }
  const separator = SEPARATOR.exec(rest);
  const named = separator === null ? rest : rest.slice(0, separator.index);
  const reason = separator === null ? "" : rest.slice(separator.index + separator[0].length).trim();
  const rules = named
    .split(",")
    .map((rule) => bare(rule.trim()))
    .filter((rule) => rule !== "");
  return { word, kind: keyword === "disable" ? "file" : "line", rules, reason };
}

/** The directives among `file`'s comments, in their order. */
export function directivesOf(file: string, comments: readonly CommentText[]): readonly Directive[] {
  return comments.flatMap(({ value, line }) => {
    const parsed = parseDirective(value);
    return parsed === undefined ? [] : [{ file, line, ...parsed }];
  });
}
