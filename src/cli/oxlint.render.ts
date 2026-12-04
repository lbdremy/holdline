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

/** An entry's count and the count found. */
const countsText = ({ baseline, found }: CheckAnswer["past"][number]): string =>
  `${String(baseline)} → ${String(found)}`;

/** The cells of an entry's count beside the one found: past, stale, lowered or dropped. */
const countedRow = (item: CheckAnswer["past"][number]): readonly string[] => [
  item.file,
  item.rule,
  item.kind,
  countsText(item),
];

/** The lines of the past counts, the stale entries and the entries without a reason, their columns
 *  aligned together, each list under its heading when it holds anything. */
function entryLines({ past, stale, unreasoned }: CheckAnswer): readonly string[] {
  const sections = [
    { heading: "✗ past the baseline", rows: past.map((item) => countedRow(item)) },
    {
      heading: "✗ above what the code has — run `holdline oxlint prune`",
      rows: stale.map((item) => countedRow(item)),
    },
    {
      heading: "✗ without a reason",
      rows: unreasoned.map(({ file, rule, kind }) => [file, rule, kind]),
    },
  ];
  const line = columns(sections.flatMap(({ rows }) => rows));
  return sections.flatMap(({ heading, rows }) =>
    rows.length === 0 ? [] : [heading, rows.map((row) => line(row))].flat(),
  );
}

/** The line of a check that passed, with the entries of the baseline it read. */
function passedLines({ command, ok, baseline }: CheckAnswer): readonly string[] {
  if (command !== "check" || !ok || baseline === undefined) {
    return [];
  }
  const { entries, debt } = baseline;
  return [
    `✓ oxlint: nothing past the baseline (${counted(entries, "entry", "entries")}, ${String(debt)} debt)`,
  ];
}

/** The lines of a baseline pruned, `baselineFile` by its name: its base and how much changed, then
 *  each lowered and dropped entry, their columns aligned together. */
function prunedLines({ pruned }: CheckAnswer, baselineFile: string): readonly string[] {
  if (pruned === undefined) {
    return [];
  }
  const { base, lowered, dropped } = pruned;
  const rows = [
    ...lowered.map((item) => countedRow(item)),
    ...dropped.map((item) => [...countedRow(item).slice(0, -1), `${countsText(item)}, dropped`]),
  ];
  return [
    `✓ pruned ${baselineFile} from ${base}: ${String(lowered.length)} lowered, ${String(dropped.length)} dropped`,
    ...rows.map(columns(rows)),
  ];
}

/** The answer's lines on stdout, the baseline named `baselineFile`; none for a refused run. */
export function renderAnswer(answer: CheckAnswer, baselineFile: string): string {
  if (answer.refused !== undefined) {
    return "";
  }
  return [
    ...passedLines(answer),
    ...prunedLines(answer, baselineFile),
    ...(answer.written === undefined ? [] : [writtenLine(answer.written)]),
    ...entryLines(answer),
    ...rulelessLines(answer.ruleless),
  ].join("\n");
}

/** The refusal's sentence on stderr; nothing for a run that was not refused. */
export const refusalNote = (answer: CheckAnswer): string =>
  answer.refused === undefined ? "" : `✗ ${answer.refused.message}`;
