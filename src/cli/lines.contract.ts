// The text output's layout, shared by every renderer: a renderer may not import another one, so
// the columns their rows are written in, the lines that name the base a check compared with or
// why it compared with none, and the lines that end a raise, are the contract of the lines they
// print.
import type { CheckAnswer } from "../contracts/checkAnswer.js";

/** How a row of cells is written under a heading: indented, each column as wide as its widest cell
 *  in `rows`, two spaces between columns, no trailing space. Lists that share their columns (past,
 *  stale and unreasoned; pruned's lowered and dropped) give all their rows as `rows`. */
export function columns(rows: readonly (readonly string[])[]): (row: readonly string[]) => string {
  const widths: number[] = [];
  for (const row of rows) {
    for (const [index, cell] of row.entries()) {
      widths[index] = Math.max(widths[index] ?? 0, cell.length);
    }
  }
  return (row) =>
    `  ${row.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join("  ")}`.trimEnd();
}

/** A commit as a line names it: the first 7 characters of its full hash. */
const shortCommit = (commit: string): string => commit.slice(0, 7);

/** A base as a line names it: its ref and its short commit. */
export const baseText = ({ ref, commit }: Readonly<{ ref: string; commit: string }>): string =>
  `${ref} (${shortCommit(commit)})`;

/** `text` as one word of a POSIX shell: in single quotes, each `'` written `'\''`. */
const shellQuoted = (text: string): string => `'${text.replaceAll("'", String.raw`'\''`)}'`;

/** The lines that end a raise that left the file other than HEAD's: what remains the maintainer's,
 *  then the one command, ready to copy, that commits the file alone under the one-line subject
 *  `chore(<tool>): raise <file>, <counts>`, `counts` saying how many were added (and raised). */
export function raisedClosingLines({
  tool,
  file,
  counts,
}: Readonly<{ tool: string; file: string; counts: string }>): readonly string[] {
  const subject = `chore(${tool}): raise ${file}, ${counts}`;
  return [
    `→ format ${file} as the project does; \`check --base\` reports the raise as grown until it lands on the base`,
    `  git commit -m ${shellQuoted(subject)} -- ${file}`,
  ];
}

/** A path as one word of a POSIX shell: as it is when every character is plain, quoted
 *  otherwise. */
const shellPath = (file: string): string => (/^[\w./-]+$/u.test(file) ? file : shellQuoted(file));

/** The lines that end a split: to format the files, then the two commands, ready to copy, that
 *  stage them and commit them alone under the one-line subject `subject`. */
export function splitClosingLines({
  files,
  subject,
}: Readonly<{ files: readonly string[]; subject: string }>): readonly string[] {
  const named = files.map((file) => shellPath(file)).join(" ");
  return [
    "→ format them as the project does, then commit the split alone:",
    `  git add -- ${named}`,
    `  git commit -m ${shellQuoted(subject)} -- ${named}`,
  ];
}

/** The line of a raise that found nothing past `file` as HEAD's `commit` holds it. */
export const nothingRaisedLine = (file: string, commit: string): string =>
  `✓ nothing past ${file} at HEAD (${shortCommit(commit)}): nothing raised`;

/** What a `check`'s answer says of its base: the command, whether it passed, the base it compared
 *  with, and how many rows grew since. */
interface Compared {
  readonly command: string;
  readonly ok: boolean;
  readonly base?: Readonly<{ ref: string; commit: string }> | undefined;
  readonly grown: number;
}

/** The line that ends a failing `check`'s text when nothing grew since its base, so that a check
 *  names its base whether it passes or fails; none otherwise, the passing line and the grown
 *  heading naming it themselves. */
export function nothingGrownLines({ command, ok, base, grown }: Compared): readonly string[] {
  if (command !== "check" || ok || base === undefined || grown > 0) {
    return [];
  }
  return [`✓ nothing grown since ${baseText(base)}`];
}

/** Why git does not answer in the project's folder, as every answer names it. */
type NoGit = NonNullable<CheckAnswer["noBase"]>;

/** Why git does not answer, as a line says it. */
export const NO_GIT_TEXT: Readonly<Record<NoGit, string>> = {
  "not-a-repository": "not a git repository",
  "git-not-found": "git not found",
};

/** The line that ends a `check`'s text when it compared with no base, git not answering and the
 *  call naming none, pass or fail; none otherwise. */
export function notComparedLines({
  command,
  noBase,
}: Readonly<{ command: string; noBase?: NoGit | undefined }>): readonly string[] {
  return command === "check" && noBase !== undefined
    ? [`– not compared with a base: ${NO_GIT_TEXT[noBase]}`]
    : [];
}
