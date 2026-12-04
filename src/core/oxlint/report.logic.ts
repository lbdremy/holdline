// Oxlint's report as stdin carries it: read into its diagnostics, each named by its file and rule,
// and the number of files Oxlint linted, or refused. Nothing a pipe can carry is read as zero
// findings: a terminal, an empty text, text that is not JSON, JSON that is not Oxlint's report and
// a report whose field moved are each refused with their own reason.
//
// Ported from phax's scripts/lintBaseline.ts at a5bbcf4: the rule's spelling (`ruleOf`), the rule
// of a diagnostic without a code, and the filename as Oxlint writes it.
import { holdline } from "../../contracts/holdline.js";
import type { Failure } from "../../contracts/failure.js";
import { pipeInto } from "./answer.logic.js";
import type { OxlintCommand, Refusal } from "./answer.logic.js";

/** What the report is read from: a terminal, never read, or the text piped in. */
type Piped = { readonly kind: "terminal" } | { readonly kind: "text"; readonly text: string };

/** One diagnostic Oxlint reports, as the baseline counts it. */
export interface Diagnostic {
  readonly file: string;
  readonly rule: string;
}

/** Oxlint's report, as far as the commands read it. */
export interface Report {
  readonly diagnostics: readonly Diagnostic[];
  readonly numberOfFiles: number;
}

/** The report read, or why it is refused. */
type ReportRead =
  | { readonly ok: true; readonly report: Report }
  | { readonly ok: false; readonly refusal: Refusal };

/** The rule an unused disable directive is counted under: Oxlint gives it no code. */
const UNUSED_DIRECTIVE = "unused-disable-directive";

/** The rule of any other diagnostic Oxlint gives without a code. */
const NO_RULE = "(no rule)";

const PLUGIN_RULE = /^(?<plugin>[\w@/-]+)\((?<rule>.+)\)$/u;
const UNUSED = /^Unused \S+ directive/u;

/** The rule a diagnostic is counted under, spelled as directives name it: `typescript(no-explicit-any)`
 *  as `typescript/no-explicit-any`, and `eslint(no-debugger)` as `no-debugger`. */
function ruleOf(diagnostic: { readonly code?: string; readonly message: string }): string {
  const { code, message } = diagnostic;
  if (code === undefined || code === "") {
    return UNUSED.test(message) ? UNUSED_DIRECTIVE : NO_RULE;
  }
  const { plugin = "", rule = "" } = PLUGIN_RULE.exec(code)?.groups ?? {};
  if (rule === "") {
    return code;
  }
  return plugin === "eslint" ? rule : `${plugin}/${rule}`;
}

/** A report's filename as the listed files name it: relative, with `/` between folders. */
const normalisedFile = (filename: string): string =>
  filename.replaceAll("\\", "/").replace(/^(?:\.\/)+/u, "");

const refuse = (reason: Refusal["reason"], message: string): ReportRead => ({
  ok: false,
  refusal: { reason, message },
});

/** The JSON value of `text`, or `undefined` when it is not JSON. */
function jsonOf(text: string): { readonly value: unknown } | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return { value };
  } catch {
    return undefined;
  }
}

/** Whether a JSON value is meant as Oxlint's report: an object with `diagnostics` or
 *  `number_of_files`. One with either is read, so that a field that moved is named. */
const meantAsReport = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  (Object.hasOwn(value, "diagnostics") || Object.hasOwn(value, "number_of_files"));

/** The sentence of a report that does not match the shape holdline reads. */
function movedField(failure: Failure): string {
  const { accepts } = holdline.parse["oxlint-report"];
  const held =
    failure.kind === "invalid" && failure.path !== ""
      ? `\`${failure.path}\` as holdline reads it: ${failure.expected.charAt(0).toLowerCase()}${failure.expected.slice(1)}`
      : `what holdline reads: ${failure.message}`;
  return `Oxlint's report does not hold ${held}. holdline reads the report of ${accepts}.`;
}

/** Reads the report stdin holds, for `command`. */
export function readReport(stdin: Piped, command: OxlintCommand): ReportRead {
  if (stdin.kind === "terminal") {
    return refuse("stdin-terminal", `stdin is a terminal, not a pipe: ${pipeInto(command)}`);
  }
  if (stdin.text.trim() === "") {
    return refuse("stdin-empty", `no Oxlint report on stdin: ${pipeInto(command)}`);
  }
  const json = jsonOf(stdin.text);
  if (json === undefined) {
    return refuse("not-json", `stdin is not JSON, so not Oxlint's report: ${pipeInto(command)}`);
  }
  if (!meantAsReport(json.value)) {
    return refuse(
      "not-oxlint-report",
      `stdin is JSON but not Oxlint's report, which holds \`diagnostics\` and \`number_of_files\`: ${pipeInto(command)}`,
    );
  }
  const read = holdline.parse["oxlint-report"](stdin.text);
  if (!read.ok) {
    return refuse("report-invalid", movedField(read.failure));
  }
  const { diagnostics, number_of_files: numberOfFiles } = read.value;
  return {
    ok: true,
    report: {
      diagnostics: diagnostics.map((diagnostic) => ({
        file: normalisedFile(diagnostic.filename),
        rule: ruleOf(diagnostic),
      })),
      numberOfFiles,
    },
  };
}
