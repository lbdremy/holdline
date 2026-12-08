// What the Oxlint commands say without `--json`: the verdict's lines on stdout, and a refusal's
// sentence on stderr, so that a refused run writes nothing on stdout.
import type { CheckAnswer } from "../contracts/checkAnswer.js";
import { counted } from "../core/baseline/index.js";
import { columns } from "./lines.contract.js";

/** The line of a baseline written: its file, its entries and their reasons. */
function writtenLine(written: NonNullable<CheckAnswer["written"]>): string {
  const { file, entries, debt } = written;
  const reasons =
    debt === entries
      ? "each with the reason `debt`"
      : `${String(debt)} with the reason \`debt\`, ${String(entries - debt)} with their directives' own`;
  return `✓ wrote ${file}: ${counted(entries, "entry", "entries")}, ${reasons}`;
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

/** The base as a line names it: its ref and the first 7 characters of its commit. */
const baseText = ({ ref, commit }: NonNullable<CheckAnswer["base"]>): string =>
  `${ref} (${commit.slice(0, 7)})`;

/** How an entry grew, as its row says it: its counts, `new` for a new entry, or the reason `debt`
 *  turned into an exception; then the old path of a file git renamed. */
function growthText({
  growth,
  base,
  count,
  renamedFrom,
}: NonNullable<CheckAnswer["grown"]>[number]): string {
  const counts = `${String(base)} → ${String(count)}`;
  const how = {
    "debt-relabelled": "debt → exception",
    "new-entry": `${counts}, new`,
    "higher-count": counts,
  }[growth];
  return renamedFrom === undefined ? how : `${how}, renamed from ${renamedFrom}`;
}

/** The lines of what grew since the base, under their heading when anything did. */
function grownLines({ grown, base }: CheckAnswer): readonly string[] {
  if (grown === undefined || grown.length === 0 || base === undefined) {
    return [];
  }
  const rows = grown.map((item) => [item.file, item.rule, item.kind, growthText(item)]);
  return [
    `✗ grown since ${baseText(base)} — only the maintainer raises the baseline`,
    ...rows.map(columns(rows)),
  ];
}

/** The line of a check that passed, with the entries of the baseline it read and the base it
 *  compared with. */
function passedLines({ command, ok, baseline, base }: CheckAnswer): readonly string[] {
  if (command !== "check" || !ok || baseline === undefined) {
    return [];
  }
  const { entries, debt } = baseline;
  const since = base === undefined ? "" : `, nothing grown since ${baseText(base)}`;
  return [
    `✓ oxlint: nothing past the baseline (${counted(entries, "entry", "entries")}, ${String(debt)} debt)${since}`,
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
    ...grownLines(answer),
  ].join("\n");
}

/** The refusal's sentence on stderr; nothing for a run that was not refused. */
export const refusalNote = (answer: CheckAnswer): string =>
  answer.refused === undefined ? "" : `✗ ${answer.refused.message}`;
