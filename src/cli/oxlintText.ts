// What the Oxlint commands say without `--json`: the verdict's lines on stdout, and a refusal's
// sentence on stderr, so that a refused run writes nothing on stdout.
import type { CheckAnswer } from "../contracts/checkAnswer.js";

/** `count` and its noun, in the singular or the plural. */
const counted = (count: number, singular: string, plural: string): string =>
  `${String(count)} ${count === 1 ? singular : plural}`;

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
const rulelessLines = (ruleless: CheckAnswer["ruleless"]): readonly string[] =>
  ruleless.length === 0
    ? []
    : [
        "✗ a directive that names no rule",
        ...ruleless.map(({ file, line, directive }) => `  ${file}:${String(line)}  ${directive}`),
      ];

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
