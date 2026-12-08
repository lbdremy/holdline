// One Knip report as a command reads it, from stdin or from a file `--report` names: the
// `knip-report` holdline's reporter wrote, or refused. Nothing a pipe or a file can carry is read as
// zero findings: a terminal, a missing or unreadable file, an empty text, text that is not JSON,
// JSON that is not holdline's report (Knip's own JSON reporter named as such), a report a newer
// holdline wrote or whose field moved, and the report of a run that could not load a configuration
// file are each refused with their own reason, naming where the report came from and the reporter
// invocation that writes one.
import { holdline } from "../../contracts/holdline.js";
import type { KnipReport } from "../../contracts/knipReport.js";
import { pipeInto, REPORTER } from "./answer.logic.js";
import type { KnipCommand, Refusal } from "./answer.logic.js";

/** Where a report is read from: stdin, or a file by the path `--report` gives. */
export type ReportSource =
  | { readonly kind: "stdin" }
  | { readonly kind: "file"; readonly file: string };

/** What the source held: a terminal, never read; a file missing or that cannot be read; or text. */
type Piped =
  | { readonly kind: "terminal" }
  | { readonly kind: "missing" }
  | { readonly kind: "unreadable"; readonly message: string }
  | { readonly kind: "text"; readonly text: string };

/** The report read, or why it is refused. */
export type ReportRead =
  | { readonly ok: true; readonly report: KnipReport }
  | { readonly ok: false; readonly refusal: Refusal };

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

/** The keys of a JSON object, or none for any other value. */
const keysOf = (value: unknown): ReadonlyMap<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? new Map(Object.entries(value))
    : new Map();

/** Whether a JSON value is meant as a `knip-report`: its `$schema` names the format, or it holds
 *  `findings`, `reported` or `hints`. One meant as such is parsed, so that a field that moved is
 *  named. */
function meantAsReport(value: unknown): boolean {
  const keys = keysOf(value);
  const schema = keys.get("$schema");
  return (
    (typeof schema === "string" && schema.endsWith("/knip-report.schema.json")) ||
    ["findings", "reported", "hints"].some((key) => keys.has(key))
  );
}

/** Whether a JSON value is what Knip's own JSON reporter prints: an object with an `issues` list. */
const isKnipJson = (value: unknown): boolean => Array.isArray(keysOf(value).get("issues"));

/** How `source` is named in a sentence. */
const namedAs = (source: ReportSource): string => (source.kind === "stdin" ? "stdin" : source.file);

/** What a person does to give `command` a report through `source`. */
const remedyFor = (source: ReportSource, command: KnipCommand): string =>
  source.kind === "stdin"
    ? pipeInto(command)
    : `write it with \`${REPORTER} --output-file ${source.file}\``;

/** Reads a report's text, `named` and `remedy` saying where it came from and how to give one. */
function readText(
  text: string,
  { named, remedy }: { readonly named: string; readonly remedy: string },
): ReportRead {
  if (text.trim() === "") {
    return refuse("report-empty", `${named} is empty, so it holds no Knip report: ${remedy}`);
  }
  const json = jsonOf(text);
  if (json === undefined) {
    return refuse("not-json", `${named} is not JSON, so not a Knip report: ${remedy}`);
  }
  if (!meantAsReport(json.value)) {
    return isKnipJson(json.value)
      ? refuse(
          "not-knip-report",
          `${named} holds Knip's JSON reporter, which leaves the configuration hints out: ${remedy}`,
        )
      : refuse(
          "not-knip-report",
          `${named} is JSON but not a Knip report of holdline's reporter, which holds \`reported\`, \`findings\` and \`hints\`: ${remedy}`,
        );
  }
  const read = holdline.parse["knip-report"](text);
  if (!read.ok) {
    const { kind, message } = read.failure;
    return refuse(
      "report-invalid",
      `${named} cannot be read as a knip-report (${kind}): ${message} holdline reads the report its own reporter writes: ${remedy}`,
    );
  }
  if (read.value.configLoadErrors) {
    return refuse(
      "config-load-errors",
      `${named} is the report of a Knip run that could not load a configuration file, so its findings miss what that file adds (Knip exits 2 then, even with \`--no-exit-code\`): fix the file Knip names on stderr, then ${remedy}`,
    );
  }
  return { ok: true, report: read.value };
}

/** Reads one report `source` held, for `command`. */
export function readReport(source: ReportSource, piped: Piped, command: KnipCommand): ReportRead {
  const named = namedAs(source);
  const remedy = remedyFor(source, command);
  if (piped.kind === "terminal") {
    return refuse("stdin-terminal", `stdin is a terminal, not a pipe: ${remedy}`);
  }
  if (piped.kind === "missing") {
    return refuse(
      "report-missing",
      `${named} does not exist, so it holds no Knip report: ${remedy}`,
    );
  }
  if (piped.kind === "unreadable") {
    return refuse(
      "report-unreadable",
      `${named} cannot be read (${piped.message}), so it holds no Knip report: ${remedy}`,
    );
  }
  return readText(piped.text, { named, remedy });
}
