// What the Knip commands say without `--json`: the verdict's lines on stdout, and a refusal's
// sentence on stderr, so that a refused run writes nothing on stdout. A refusal for a
// configuration hint lists the hints in aligned rows, then what to fix.
import type { KnipAnswer } from "../contracts/knipAnswer.js";
import { counted } from "../core/baseline/index.js";
import {
  baseText,
  columns,
  nothingRaisedLine,
  notComparedLines,
  nothingGrownLines,
  raisedClosingLines,
} from "./lines.contract.js";

/** The baseline a pruned or raised answer names; the core's `BASELINE_FILE` is the composition's to give. */
const BASELINE_FILE = "knip-baseline.json";

/** The line of a baseline written: its file and its entries, each `debt`. */
function writtenLines({ written }: KnipAnswer): readonly string[] {
  if (written === undefined) {
    return [];
  }
  const { file, entries } = written;
  return [
    `✓ wrote ${file}: ${counted(entries, "entry", "entries")}, each with the reason \`debt\``,
  ];
}

/** The cells of a finding or an entry: its file, its issue type and its name. */
const placeOf = ({
  file,
  type,
  name,
}: Readonly<{ file: string; type: string; name: string }>): readonly string[] => [file, type, name];

/** The line of a baseline pruned: its base and how many entries it dropped, then each dropped
 *  entry's row, aligned together. */
function prunedLines({ pruned }: KnipAnswer): readonly string[] {
  if (pruned === undefined) {
    return [];
  }
  const { base, dropped } = pruned;
  const rows = dropped.map((item) => placeOf(item));
  return [
    `✓ pruned ${BASELINE_FILE} from ${base}: ${String(dropped.length)} dropped`,
    ...rows.map(columns(rows)),
  ];
}

/** The line of a check that passed, with the baseline's entries and the base it compared with. */
function passedLines({ command, ok, baseline, base }: KnipAnswer): readonly string[] {
  if (command !== "check" || !ok || baseline === undefined) {
    return [];
  }
  const { entries, debt } = baseline;
  const since = base === undefined ? "" : `, nothing grown since ${baseText(base)}`;
  return [
    `✓ knip: nothing past the baseline (${counted(entries, "entry", "entries")}, ${String(debt)} debt)${since}`,
  ];
}

/** The lines of what grew since the base, under their heading when anything did. */
function grownLines({ grown, base }: KnipAnswer): readonly string[] {
  if (grown === undefined || grown.length === 0 || base === undefined) {
    return [];
  }
  const rows = grown.map((item) => {
    const how = item.growth === "new-entry" ? "new" : "debt → exception";
    return [
      ...placeOf(item),
      item.renamedFrom === undefined ? how : `${how}, renamed from ${item.renamedFrom}`,
    ];
  });
  return [
    `✗ grown since ${baseText(base)} — only the maintainer raises the baseline`,
    ...rows.map(columns(rows)),
  ];
}

/** A heading and its rows, nothing when there are no rows. */
const section = (
  heading: string,
  rows: readonly (readonly string[])[],
  line: (row: readonly string[]) => string,
): readonly string[] => (rows.length === 0 ? [] : [heading, ...rows.map((row) => line(row))]);

/** How many a raise added, as its header and its commit's subject say it. */
const raisedCounts = ({ added }: NonNullable<KnipAnswer["raised"]>): string =>
  `${String(added.length)} added`;

/** The lines of a raise: the header (or that nothing was raised) and each added entry, then the
 *  entries no longer found under their warning, the columns of every row aligned together; last,
 *  when it added anything, to format the file and the command that commits it alone. */
function raisedLines({ raised }: KnipAnswer): readonly string[] {
  if (raised === undefined) {
    return [];
  }
  const { from, reason } = raised;
  const added = raised.added.map((item) => [...placeOf(item), "new"]);
  const gone = raised.gone.map((item) => placeOf(item));
  const line = columns([...added, ...gone]);
  const header =
    added.length === 0
      ? nothingRaisedLine(BASELINE_FILE, from.commit)
      : `✓ raised ${BASELINE_FILE} from ${baseText(from)}: ${raisedCounts(raised)}, with the reason \`${reason}\``;
  return [
    header,
    ...added.map((row) => line(row)),
    ...section(
      "! no longer found, kept: a type renamed or turned off? `prune` drops them once the raise is on the base",
      gone,
      line,
    ),
    ...(added.length === 0
      ? []
      : raisedClosingLines({ tool: "knip", file: BASELINE_FILE, counts: raisedCounts(raised) })),
  ];
}

/** The lines of what fails: the findings past the baseline, the stale entries and the entries
 *  without a reason, their columns aligned together, then the hints, aligned on their own; each
 *  list under its heading when it holds anything. */
function failureLines({ past, stale, unreasoned, hints }: KnipAnswer): readonly string[] {
  const pastRows = past.map((item) => placeOf(item));
  const staleRows = stale.map((item) => placeOf(item));
  const unreasonedRows = unreasoned.map((item) => placeOf(item));
  const line = columns([...pastRows, ...staleRows, ...unreasonedRows]);
  const hintRows = hints.map(({ type, identifier }) => [type, identifier]);
  return [
    ...section("✗ past the baseline", pastRows, line),
    ...section("✗ no longer found — run `holdline knip prune`", staleRows, line),
    ...section("✗ without a reason", unreasonedRows, line),
    ...section("✗ a configuration hint — fix Knip's configuration", hintRows, columns(hintRows)),
  ];
}

/** The answer's lines on stdout; none for a refused run. */
export function renderKnipAnswer(answer: KnipAnswer): string {
  if (answer.refused !== undefined) {
    return "";
  }
  return [
    ...passedLines(answer),
    ...writtenLines(answer),
    ...prunedLines(answer),
    ...raisedLines(answer),
    ...failureLines(answer),
    ...grownLines(answer),
    ...nothingGrownLines({ ...answer, grown: (answer.grown ?? []).length }),
    ...notComparedLines(answer),
  ].join("\n");
}

/** The refusal's sentence on stderr; for a configuration hint, the hints' rows, aligned, and what
 *  to fix; nothing for a run that was not refused. */
export function knipRefusalNote(answer: KnipAnswer): string {
  const { refused, hints, command } = answer;
  if (refused === undefined) {
    return "";
  }
  if (refused.reason !== "config-hints") {
    return `✗ ${refused.message}`;
  }
  const rows = hints.map(({ type, identifier }) => [type, identifier]);
  return [
    `✗ ${refused.message}`,
    ...rows.map(columns(rows)),
    `  Fix Knip's configuration, then run \`holdline knip ${command}\` again.`,
  ].join("\n");
}
