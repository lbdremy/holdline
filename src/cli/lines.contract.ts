// The text output's layout, shared by every renderer: a renderer may not import another one, so
// the columns their rows are written in, and the lines that name the base a check compared with or
// why it compared with none, are the contract of the lines they print.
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

/** A base as a line names it: its ref and the first 7 characters of its commit. */
export const baseText = ({ ref, commit }: Readonly<{ ref: string; commit: string }>): string =>
  `${ref} (${commit.slice(0, 7)})`;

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
