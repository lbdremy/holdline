// What the tsconfig commands say without `--json`: the verdict's lines on stdout, every row in one
// set of columns, and a refusal's sentence on stderr, so that a refused run writes nothing on
// stdout.
import type { TsconfigAnswer } from "../contracts/tsconfigAnswer.js";
import { counted } from "../core/baseline/index.js";
import { baseText, columns, notComparedLines, nothingGrownLines } from "./lines.contract.js";

/** The option `isolatedDeclarations`, asked only because the configuration emits declarations. */
const DECLARATIONS_ONLY = "isolatedDeclarations";

/** The TypeScript the answer was given for, and the newest set when it was held to that one. */
function typescriptText({ typescript = "", newestSet }: TsconfigAnswer): string {
  const held =
    newestSet === undefined
      ? ""
      : ` (the set of TypeScript ${newestSet}, the newest holdline ships)`;
  return `TypeScript ${typescript}${held}`;
}

/** The cells of a looser option: its configuration, its option, its value and the strictest. */
function looserRow(
  config: string,
  { option, value, strictest }: TsconfigAnswer["looser"][number],
): readonly string[] {
  const why = option === DECLARATIONS_ONLY ? " (declarations are emitted)" : "";
  return [
    config,
    option,
    value === null ? "unset" : String(value),
    `strictest: ${String(strictest)}${why}`,
  ];
}

/** The lines of the looser options, the stale entries and the entries without a reason, their
 *  columns aligned together, each list under its heading when it holds anything. */
function failureLines(answer: TsconfigAnswer): readonly string[] {
  const { config, looser, stale, unreasoned } = answer;
  const sections = [
    {
      heading: `✗ looser than the strictest for ${typescriptText(answer)}`,
      rows: looser.map((item) => looserRow(config, item)),
    },
    {
      heading: "✗ no longer needed — run `holdline tsconfig prune`",
      rows: stale.map(({ option }) => [config, option]),
    },
    { heading: "✗ without a reason", rows: unreasoned.map(({ option }) => [config, option]) },
  ];
  const line = columns(sections.flatMap(({ rows }) => rows));
  return sections.flatMap(({ heading, rows }) =>
    rows.length === 0 ? [] : [heading, rows.map((row) => line(row))].flat(),
  );
}

/** The lines of what the whole file grew since the base, under their heading when anything did:
 *  the configurations newly listed first, then the entries. */
function grownLines({ grownConfigs = [], grown = [], base }: TsconfigAnswer): readonly string[] {
  if (base === undefined || (grownConfigs.length === 0 && grown.length === 0)) {
    return [];
  }
  const rows = [
    ...grownConfigs.map((config) => [config, "", "new configuration"]),
    ...grown.map(({ config, option, growth }) => [
      config,
      option,
      growth === "new-entry" ? "new" : "debt → exception",
    ]),
  ];
  return [
    `✗ grown since ${baseText(base)} — only the maintainer raises the baseline`,
    ...rows.map(columns(rows)),
  ];
}

/** The line of a check that passed, with the configuration's exceptions. */
function passedLines(answer: TsconfigAnswer): readonly string[] {
  const { command, ok, config, baseline, base } = answer;
  if (command !== "check" || !ok || baseline === undefined) {
    return [];
  }
  const { entries, debt } = baseline;
  const since = base === undefined ? "" : `, nothing grown since ${baseText(base)}`;
  return [
    `✓ ${config}: at the strictest for ${typescriptText(answer)} (${counted(entries, "exception", "exceptions")}, ${String(debt)} debt)${since}`,
  ];
}

/** The lines of an `init` that wrote: what it added to the configuration, the baseline it wrote
 *  with each option it accepts as debt, and what the person does next when something was added. */
function writtenLines(answer: TsconfigAnswer): readonly string[] {
  const { written, config } = answer;
  if (written === undefined) {
    return [];
  }
  const { file, added, accepted, entries } = written;
  const did = added.length === 0 ? "nothing to add" : `added ${added.join(", ")}`;
  const reasons = entries === 0 ? "" : ", each with the reason `debt`";
  return [
    `✓ ${config}: ${did} (${typescriptText(answer)})`,
    `✓ wrote ${file}: ${config} with ${counted(entries, "exception", "exceptions")}${reasons}`,
    ...accepted.map((option) => `  ${option}`),
    ...(added.length === 0 ? [] : ["  Run `tsc` and fix what the added options reveal."]),
  ];
}

/** The lines of a `prune` that wrote: the base it started from and what it dropped. */
function prunedLines(answer: TsconfigAnswer): readonly string[] {
  const { pruned, config } = answer;
  if (pruned === undefined) {
    return [];
  }
  const { base, dropped } = pruned;
  const line = columns(dropped.map(({ option }) => [config, option]));
  return [
    `✓ pruned tsconfig-baseline.json from ${base}: ${config}, ${String(dropped.length)} dropped`,
    ...dropped.map(({ option }) => line([config, option])),
  ];
}

/** The answer's lines on stdout; none for a refused run. */
export function renderTsconfigAnswer(answer: TsconfigAnswer): string {
  if (answer.refused !== undefined) {
    return "";
  }
  return [
    ...passedLines(answer),
    ...writtenLines(answer),
    ...prunedLines(answer),
    ...failureLines(answer),
    ...grownLines(answer),
    ...nothingGrownLines({
      ...answer,
      grown: (answer.grownConfigs ?? []).length + (answer.grown ?? []).length,
    }),
    ...notComparedLines(answer),
  ].join("\n");
}

/** The refusal's sentence on stderr; nothing for a run that was not refused. */
export const tsconfigRefusalNote = (answer: TsconfigAnswer): string =>
  answer.refused === undefined ? "" : `✗ ${answer.refused.message}`;
