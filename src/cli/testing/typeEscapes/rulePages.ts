// The rule pages of type-escapes, docs/type-escapes/<rule>.md: each form a rule refuses beside the
// sample that writes it without the escape, with what the plugin reports on it. Every example is a
// sample's text. The generator writes the pages; their test holds the committed ones to them.
import { readFileSync } from "node:fs";
import path from "node:path";
import typeEscapes from "../../typeEscapes.composition.js";
import { listSamples, ROOT, runPlugin, sampleFile } from "./samples.js";
import type { PluginDiagnostic, RuleListing, Sample } from "./samples.js";

/** What a page is written from: a rule's samples, and each one's text by its path. */
export interface RuleSamples extends Pick<RuleListing, "rule" | "folder" | "samples"> {
  readonly texts: Readonly<Record<string, string>>;
}

/** A page: its path from the root, and its text. */
interface RulePage {
  readonly file: string;
  readonly text: string;
}

const FENCE = "```";

/** A title without its final period. */
const heading = (sample: Sample): string => sample.title.replace(/\.$/u, "");

/** The sample's text after its leading block of `//` comments, in a `ts` code block. */
function codeBlock(rule: RuleSamples, sample: Sample): string {
  const text = rule.texts[sample.path];
  if (text === undefined) {
    throw new Error(`${rule.folder}/${sample.path}: no text`);
  }
  if (text.includes(FENCE)) {
    throw new Error(`${rule.folder}/${sample.path}: holds a triple backtick`);
  }
  const lines = text.split("\n");
  const start = lines.findIndex((line) => !line.startsWith("//"));
  const code = lines.slice(start === -1 ? lines.length : start).join("\n");
  return `${FENCE}ts\n${code.trim()}\n${FENCE}`;
}

/** The plugin's messages on a sample, one quote each, in line order. */
function messages(
  rule: RuleSamples,
  sample: Sample,
  diagnostics: readonly PluginDiagnostic[],
): readonly string[] {
  const file = sampleFile(rule.folder, sample.path);
  const own = diagnostics.filter((diagnostic) => diagnostic.file === file);
  own.sort((left, right) => left.line - right.line);
  return own.map((diagnostic) => `> ${diagnostic.message}`);
}

/** A failing sample's escape-free side: its namesake's code, or why it has none. */
function counterpart(rule: RuleSamples, sample: Sample): readonly string[] {
  const namesake = sample.path.replace(/^fails\//u, "passes/");
  const passing = rule.samples.find((other) => other.path === namesake);
  if (passing !== undefined) {
    return ["Written without the escape:", codeBlock(rule, passing)];
  }
  if (sample.noEscapeFree === undefined) {
    throw new Error(`${rule.folder}/${sample.path}: no counterpart and no reason`);
  }
  return [`No escape-free form: ${sample.noEscapeFree}.`];
}

/** The passing samples that answer no failing one, under their own section. */
function notReported(rule: RuleSamples): readonly string[] {
  const paths = new Set(rule.samples.map((sample) => sample.path));
  const alone = rule.samples.filter(
    (sample) => sample.side === "passes" && !paths.has(sample.path.replace(/^passes\//u, "fails/")),
  );
  return alone.length === 0
    ? []
    : [
        "## Not reported",
        ...alone.flatMap((sample) => [`### ${heading(sample)}`, codeBlock(rule, sample)]),
      ];
}

/** A failing sample's section: the form, what the plugin says of it, its escape-free side. */
const section = (
  rule: RuleSamples,
  sample: Sample,
  diagnostics: readonly PluginDiagnostic[],
): readonly string[] => [
  `## ${heading(sample)}`,
  "Refused:",
  codeBlock(rule, sample),
  ...messages(rule, sample, diagnostics),
  ...counterpart(rule, sample),
];

/** The page of a rule, from its samples and what the plugin reports on them. */
export function rulePage(rule: RuleSamples, diagnostics: readonly PluginDiagnostic[]): string {
  const description = typeEscapes.rules[rule.rule]?.meta.docs.description;
  if (description === undefined) {
    throw new Error(`type-escapes has no rule ${rule.rule}`);
  }
  const refused = rule.samples.flatMap((sample) =>
    sample.side === "fails" ? section(rule, sample, diagnostics) : [],
  );
  const blocks = [
    `<!-- Generated from the samples of type-escapes/${rule.rule} — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->`,
    `# type-escapes/${rule.rule}`,
    description,
    ...refused,
    ...notReported(rule),
  ];
  return `${blocks.join("\n\n")}\n`;
}

/** The four rules' pages, from the samples on the disk and the installed Oxlint's report on them. */
export function freshRulePages(): readonly RulePage[] {
  const listings = listSamples();
  const failing = listings.flatMap((listing) =>
    listing.samples
      .filter((sample) => sample.side === "fails")
      .map((sample) => sampleFile(listing.folder, sample.path)),
  );
  const diagnostics = runPlugin(failing, { typeAware: false });
  return listings.map((listing) => {
    const texts = Object.fromEntries(
      listing.samples.map((sample) => [
        sample.path,
        readFileSync(path.join(ROOT, sampleFile(listing.folder, sample.path)), "utf8"),
      ]),
    );
    return {
      file: `docs/type-escapes/${listing.rule}.md`,
      text: rulePage({ ...listing, texts }, diagnostics),
    };
  });
}
