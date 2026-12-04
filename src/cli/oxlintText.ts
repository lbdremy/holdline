// What the Oxlint commands say without `--json`: the verdict's lines on stdout, and a refusal's
// sentence on stderr, so that a refused run writes nothing on stdout.
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { counted } from "../core/oxlint/index.js";

/** The line of a baseline written: its file, its entries and their reasons. */
function writtenLine(written: NonNullable<CheckAnswer["written"]>): string {
  const { file, entries, debt } = written;
  const reasons =
    debt === entries
      ? "each with the reason `debt`"
      : `${String(debt)} with the reason \`debt\`, ${String(entries - debt)} with their directives' own`;
  return `✓ wrote ${file}: ${counted(entries, "entry", "entries")}, ${reasons}`;
}

/** How a row of cells is written under a heading: indented, each column as wide as its widest cell
 *  in `rows`, two spaces between columns, no trailing space. Lists that share their columns (past,
 *  stale and unreasoned; pruned's lowered and dropped) give all their rows as `rows`. */
function columns(rows: readonly (readonly string[])[]): (row: readonly string[]) => string {
  const widths: number[] = [];
  for (const row of rows) {
    for (const [index, cell] of row.entries()) {
      widths[index] = Math.max(widths[index] ?? 0, cell.length);
    }
  }
  return (row) =>
    `  ${row.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join("  ")}`.trimEnd();
}

/** The lines of the directives that name no rule, each by its file and line. */
function rulelessLines(ruleless: CheckAnswer["ruleless"]): readonly string[] {
  if (ruleless.length === 0) {
    return [];
  }
  const rows = ruleless.map(({ file, line, directive }) => [`${file}:${String(line)}`, directive]);
  return ["✗ a directive that names no rule", ...rows.map(columns(rows))];
}

/** The answer's lines on stdout; none for a refused run. */
export function renderAnswer(answer: CheckAnswer): string {
  if (answer.refused !== undefined) {
    return "";
  }
  return [
    ...(answer.written === undefined ? [] : [writtenLine(answer.written)]),
    ...rulelessLines(answer.ruleless),
  ].join("\n");
}

/** The refusal's sentence on stderr; nothing for a run that was not refused. */
export const refusalNote = (answer: CheckAnswer): string =>
  answer.refused === undefined ? "" : `✗ ${answer.refused.message}`;
