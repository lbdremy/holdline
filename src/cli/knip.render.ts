// What the Knip commands say without `--json`: the verdict's lines on stdout, and a refusal's
// sentence on stderr, so that a refused run writes nothing on stdout. A refusal for a
// configuration hint lists the hints in aligned rows, then what to fix.
import type { KnipAnswer } from "../contracts/knipAnswer.js";
import { counted } from "../core/baseline/index.js";
import { columns } from "./lines.contract.js";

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

/** The answer's lines on stdout; none for a refused run. */
export function renderKnipAnswer(answer: KnipAnswer): string {
  if (answer.refused !== undefined) {
    return "";
  }
  return writtenLines(answer).join("\n");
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
