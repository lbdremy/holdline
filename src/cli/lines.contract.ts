// The text output's layout, shared by every renderer: a renderer may not import another one, so
// the columns their rows are written in are the contract of the lines they print.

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
