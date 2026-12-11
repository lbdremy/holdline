// The type-escapes plugin's samples, the lines each rule's expected.ts gives them (by URL, which
// Knip follows to files no code imports; TypeScript, as steme maps no JSON under src/cli), the pure
// check that holds them to what the plugin reports, and the installed Oxlint run with the plugin
// loaded from source. The plugin's tests, its rule pages' generator and the wiring's tests use it.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Result, Schema } from "effect";
import { expected as noAmbientValue } from "./samples/noAmbientValue/expected.js";
import { expected as noAssertionFunction } from "./samples/noAssertionFunction/expected.js";
import { expected as noDefiniteAssignment } from "./samples/noDefiniteAssignment/expected.js";
import { expected as noTypePredicate } from "./samples/noTypePredicate/expected.js";

/** The repository's root, where Oxlint runs. */
export const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

/** A file's path from the root, with `/` separators. */
const fromRoot = (file: string): string =>
  path.relative(ROOT, path.resolve(ROOT, file)).split(path.sep).join("/");

/** The plugin's source (loaded through Node's type stripping) and name, the installed Oxlint. */
const PLUGIN = path.join(ROOT, "src/cli/typeEscapes.composition.ts");
const PLUGIN_NAME = "type-escapes";
const OXLINT = path.join(ROOT, "node_modules/.bin/oxlint");

/** The samples' folder, from the root. */
const SAMPLES_DIR = "src/cli/testing/typeEscapes/samples";

/** The probe, from the root: one occurrence of each escape, not a sample of a rule. */
export const PROBE = fromRoot(fileURLToPath(new URL("./samples/probe.ts", import.meta.url)));

/** A rule of the plugin. */
type RuleName =
  | "no-type-predicate"
  | "no-assertion-function"
  | "no-ambient-value"
  | "no-definite-assignment";

/** A rule and the folder of its samples under `SAMPLES_DIR`. */
export interface RuleFolder {
  readonly rule: RuleName;
  readonly folder: string;
}

/** The plugin's four rules, each with its samples' folder. */
export const RULES: readonly RuleFolder[] = [
  { rule: "no-type-predicate", folder: "noTypePredicate" },
  { rule: "no-assertion-function", folder: "noAssertionFunction" },
  { rule: "no-ambient-value", folder: "noAmbientValue" },
  { rule: "no-definite-assignment", folder: "noDefiniteAssignment" },
];

/** The side of a sample: reported by its rule, or not. */
type Side = "fails" | "passes";
const SIDES: readonly Side[] = ["fails", "passes"];

/** A sample, read from its leading block of `//` comments. */
export interface Sample {
  /** Its path from its rule's folder: `fails/arrow.ts`. */
  readonly path: string;
  readonly side: Side;
  /** The block's first line: the form's title. */
  readonly title: string;
  /** The reason of a `No escape-free form: <why>.` line, when the block has one. */
  readonly noEscapeFree: string | undefined;
}

/** A rule's samples and its expected.ts: each sample's path to its sorted, 1-based lines. */
export interface RuleListing extends RuleFolder {
  readonly samples: readonly Sample[];
  readonly expected: Readonly<Record<string, readonly number[]>>;
}

/** A diagnostic of the plugin: its file from the root, its rule, its 1-based line, its message. */
export interface PluginDiagnostic {
  readonly file: string;
  readonly rule: string;
  readonly line: number;
  readonly message: string;
}

/** The marker of a failing sample that has no counterpart. */
const NO_ESCAPE_FREE = "No escape-free form: ";

/** A sample's file, from the root. */
export const sampleFile = (folder: string, samplePath: string): string =>
  `${SAMPLES_DIR}/${folder}/${samplePath}`;

/** The title and the escape-free note a sample's leading `//` block gives. */
export function leadingComment(text: string): Pick<Sample, "title" | "noEscapeFree"> {
  const block: string[] = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("//")) {
      break;
    }
    block.push(line.slice(2).trim());
  }
  const note = block.find((line) => line.startsWith(NO_ESCAPE_FREE));
  return {
    title: block[0] ?? "",
    noEscapeFree: note?.slice(NO_ESCAPE_FREE.length).replace(/\.$/u, ""),
  };
}

/** Each rule's expectations, from its folder's `expected.ts`: each sample's URL and lines. */
const EXPECTED: Readonly<Record<RuleName, readonly (readonly [URL, readonly number[]])[]>> = {
  "no-type-predicate": noTypePredicate,
  "no-assertion-function": noAssertionFunction,
  "no-ambient-value": noAmbientValue,
  "no-definite-assignment": noDefiniteAssignment,
};

/** One rule's samples, read from the disk, and its expectations. */
function listRule(rule: RuleFolder): RuleListing {
  const folder = path.join(ROOT, SAMPLES_DIR, rule.folder);
  const samples = SIDES.flatMap((side) => {
    const names = readdirSync(path.join(folder, side));
    names.sort();
    return names.map((name): Sample => {
      const { title, noEscapeFree } = leadingComment(
        readFileSync(path.join(folder, side, name), "utf8"),
      );
      return { path: `${side}/${name}`, side, title, noEscapeFree };
    });
  });
  const prefix = `${SAMPLES_DIR}/${rule.folder}/`;
  const keyOf = (url: string): string => fromRoot(fileURLToPath(url)).slice(prefix.length);
  const expected = Object.fromEntries(
    EXPECTED[rule.rule].map(([url, lines]) => [keyOf(url.href), lines]),
  );
  return { ...rule, samples, expected };
}

/** Every rule's samples, read from the disk, and its expectations. */
export const listSamples = (): readonly RuleListing[] => RULES.map((rule) => listRule(rule));

/** Every sample's file, from the root. */
export const sampleFiles = (listings: readonly RuleListing[]): readonly string[] =>
  listings.flatMap((listing) =>
    listing.samples.map((sample) => sampleFile(listing.folder, sample.path)),
  );

const linesText = (lines: readonly number[]): string => `[${lines.join(", ")}]`;

/** The counts the rule needs: at least two samples on each side. */
function countProblems(listing: RuleListing): readonly string[] {
  return SIDES.flatMap((side) => {
    const count = listing.samples.filter((sample) => sample.side === side).length;
    return count < 2 ? [`${listing.folder}: ${count} ${side} sample(s), at least 2 needed`] : [];
  });
}

/** The pairing of each failing sample with its namesake, or with its `No escape-free form:` line. */
function counterpartProblems(listing: RuleListing): readonly string[] {
  const passes = new Set(
    listing.samples.filter((sample) => sample.side === "passes").map((sample) => sample.path),
  );
  return listing.samples
    .filter((sample) => sample.side === "fails")
    .filter((sample) => sample.noEscapeFree === undefined)
    .filter((sample) => !passes.has(sample.path.replace(/^fails\//u, "passes/")))
    .map(
      (sample) =>
        `${listing.folder}/${sample.path}: no namesake under passes/ and no "${NO_ESCAPE_FREE}<why>." line`,
    );
}

/** The samples without an expectation, and the expectations without a sample. */
function orphanProblems(listing: RuleListing): readonly string[] {
  const paths = new Set(listing.samples.map((sample) => sample.path));
  const unexpected = listing.samples
    .filter((sample) => !Object.hasOwn(listing.expected, sample.path))
    .map((sample) => `${listing.folder}/${sample.path}: no expectation in expected.ts`);
  const unsampled = Object.keys(listing.expected)
    .filter((key) => !paths.has(key))
    .map((key) => `${listing.folder}/expected.ts: "${key}" names no sample`);
  return [...unexpected, ...unsampled];
}

/** A sample's own rule's lines against its expectation, and every other rule's diagnostic on it. */
function reportProblems(
  listing: RuleListing,
  sample: Sample,
  diagnostics: readonly PluginDiagnostic[],
): readonly string[] {
  const name = `${listing.folder}/${sample.path}`;
  const file = sampleFile(listing.folder, sample.path);
  const own = diagnostics
    .filter((diagnostic) => diagnostic.file === file && diagnostic.rule === listing.rule)
    .map((diagnostic) => diagnostic.line);
  own.sort((left, right) => left - right);
  const others = diagnostics
    .filter((diagnostic) => diagnostic.file === file && diagnostic.rule !== listing.rule)
    .map((diagnostic) => `${name}: reported by ${diagnostic.rule} at line ${diagnostic.line}`);
  const expected = listing.expected[sample.path];
  if (expected === undefined) {
    return others;
  }
  if (sample.side === "passes") {
    return [
      ...(expected.length > 0 ? [`${name}: a passing sample expects ${linesText(expected)}`] : []),
      ...(own.length > 0 ? [`${name}: a passing sample reported at ${linesText(own)}`] : []),
      ...others,
    ];
  }
  return [
    ...(expected.length === 0 ? [`${name}: a failing sample expects no diagnostic`] : []),
    ...(linesText(own) === linesText(expected)
      ? []
      : [`${name}: reported at ${linesText(own)}, expected ${linesText(expected)}`]),
    ...others,
  ];
}

/**
 * Every defect of the samples, each named with its sample: too few samples on a side, a failing
 * sample without a counterpart, a sample or an expectation orphaned, a sample reported otherwise
 * than its expectation says, or by another rule of the plugin. Empty when the samples hold.
 */
export const sampleProblems = (
  listings: readonly RuleListing[],
  diagnostics: readonly PluginDiagnostic[],
): readonly string[] =>
  listings.flatMap((listing) => [
    ...countProblems(listing),
    ...counterpartProblems(listing),
    ...orphanProblems(listing),
    ...listing.samples.flatMap((sample) => reportProblems(listing, sample, diagnostics)),
  ]);

/** What the plugin's runs read of Oxlint's JSON report: each diagnostic's file, code, message, line. */
const decodeReport = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({
      diagnostics: Schema.Array(
        Schema.Struct({
          filename: Schema.String,
          code: Schema.optionalKey(Schema.String),
          message: Schema.String,
          labels: Schema.Array(Schema.Struct({ span: Schema.Struct({ line: Schema.Int }) })),
        }),
      ),
    }),
  ),
);

/** The configuration that loads the plugin from its source and turns on its four rules only. */
const configuration = (): string =>
  JSON.stringify({
    jsPlugins: [PLUGIN],
    categories: { correctness: "off" },
    rules: Object.fromEntries(RULES.map(({ rule }) => [`${PLUGIN_NAME}/${rule}`, "error"])),
  });

/** The rule a code `type-escapes(<rule>)` names, or `undefined` for any other code. */
function pluginRule(code: string | undefined): string | undefined {
  const prefix = `${PLUGIN_NAME}(`;
  return code?.startsWith(prefix) === true && code.endsWith(")")
    ? code.slice(prefix.length, -1)
    : undefined;
}

/** The plugin's diagnostics on `paths` (from the root), from the installed Oxlint run at the root
 *  with no shell, `-f json`, a temporary configuration given with `-c`, and `--type-aware` if asked. */
export function runPlugin(
  paths: readonly string[],
  options: { readonly typeAware: boolean },
): readonly PluginDiagnostic[] {
  const dir = mkdtempSync(path.join(os.tmpdir(), "holdline-type-escapes-"));
  try {
    const config = path.join(dir, "oxlintrc.json");
    writeFileSync(config, configuration());
    const args = ["-c", config, "-f", "json", ...(options.typeAware ? ["--type-aware"] : [])];
    const { stdout, stderr, error } = spawnSync(OXLINT, [...args, ...paths], {
      cwd: ROOT,
      encoding: "utf8",
    });
    if (error !== undefined) {
      throw error;
    }
    const decoded = decodeReport(stdout);
    if (Result.isFailure(decoded)) {
      throw new Error(`Oxlint wrote no JSON report:\n${stdout}\n${stderr}`);
    }
    return decoded.success.diagnostics.flatMap((diagnostic) => {
      const rule = pluginRule(diagnostic.code);
      const line = diagnostic.labels[0]?.span.line;
      return rule === undefined || line === undefined
        ? []
        : [{ file: fromRoot(diagnostic.filename), rule, line, message: diagnostic.message }];
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
