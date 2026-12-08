// What Knip hands holdline's reporter, read: the `knip-report` body, or the message naming the field
// Knip moved. Pure: the facade stamps the body, and the composition Knip loads writes the text
// through Knip's `write`, or the message on stderr.
//
// Ported from phax's scripts/knip-reporter.ts at a5bbcf4: only the issue types the run reports,
// only the issues rated `error`, and the configuration hints only when the run gives them, which
// the report records (`hintsGiven`: Knip's `--production` run never gives them), and whether a
// configuration file failed to load (`configLoadErrors`). A
// finding is named by the keys Knip files it under, its file and its name (an enum's member as
// `Color.Teal`), never by its line.
import { Result, Schema, SchemaIssue } from "effect";
import type { KnipReport } from "../../contracts/knipReport.js";
import { KNIP_ACCEPTS, KnipReporterInputShape } from "../../contracts/knipReporterInput.js";
import type { KnipIssues } from "../../contracts/knipReporterInput.js";
import { uniqueOrdered } from "./findings.logic.js";

/** The report's body, or why there is none. */
type ReporterRead =
  | { readonly ok: true; readonly report: KnipReport }
  | { readonly ok: false; readonly message: string };

type Finding = KnipReport["findings"][number];
type Hint = KnipReport["hints"][number];

const decode = Schema.decodeUnknownResult(KnipReporterInputShape);

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1({
  leafHook: (issue) =>
    issue instanceof SchemaIssue.MissingKey
      ? "Expected a value, and the key is missing"
      : SchemaIssue.defaultLeafHook(issue),
});

/** A path or a name as Knip writes it on any machine: with `/` between folders. */
const slashed = (text: string): string => text.replaceAll("\\", "/");

/** The issues of severity `error` of the reported types, as findings. */
function* findingsOf(issues: KnipIssues, reported: ReadonlySet<string>): Iterable<Finding> {
  for (const [type, byFile] of Object.entries(issues)) {
    if (!reported.has(type)) {
      continue;
    }
    for (const [file, byName] of Object.entries(byFile)) {
      for (const [name, issue] of Object.entries(byName)) {
        if (issue.severity === "error") {
          yield { file: slashed(file), type, name: slashed(name) };
        }
      }
    }
  }
}

/** What the report is built from: Knip's input, its hints' identifiers already text. */
interface Read {
  readonly report: Readonly<Record<string, boolean>>;
  readonly issues: KnipIssues;
  readonly hints: readonly Hint[];
  readonly hintsGiven: boolean;
  readonly configLoadErrors: boolean;
}

/** The `knip-report` body of what Knip handed the reporter. */
function reportOf(read: Read): KnipReport {
  const reported = Object.entries(read.report)
    .filter(([, on]) => on)
    .map(([type]) => type);
  return {
    reported: uniqueOrdered(reported, (type) => [type]),
    findings: uniqueOrdered(findingsOf(read.issues, new Set(reported)), ({ file, type, name }) => [
      file,
      type,
      name,
    ]),
    hints: uniqueOrdered(read.hints, ({ type, identifier }) => [type, identifier]),
    hintsGiven: read.hintsGiven,
    configLoadErrors: read.configLoadErrors,
  };
}

/** A path as a reader types it: `issues.exports`, `configurationHints[0].type`. */
function renderPath(path: readonly (PropertyKey | { readonly key: PropertyKey })[]): string {
  return path
    .map((segment) => (typeof segment === "object" ? segment.key : segment))
    .map((key, index) => {
      if (typeof key === "number") {
        return `[${String(key)}]`;
      }
      const name = typeof key === "symbol" ? key.toString() : key;
      return index === 0 ? name : `.${name}`;
    })
    .join("");
}

/** The message naming the field Knip moved (`""`: the input itself), what it should hold, and the
 *  Knip it reads. */
function movedField(path: string, expected: string): string {
  const field = path === "" ? "the reporter input" : path;
  return `holdline's Knip reporter cannot read ${field} from what Knip gave it (${expected}). It reads the reporter input of ${KNIP_ACCEPTS}: upgrade holdline, or run a Knip it reads.`;
}

/**
 * What Knip handed the reporter, `options`, read: the `knip-report` body; or, when a field the
 * reporter reads does not match, the message that names the first such field, and no report.
 */
export function readReporterInput(options: unknown): ReporterRead {
  const decoded = decode(options);
  if (Result.isFailure(decoded)) {
    const [first] = formatIssue(decoded.failure.issue).issues;
    const message = movedField(
      renderPath(first?.path ?? []),
      first?.message ?? "Expected Knip's reporter input",
    );
    return { ok: false, message };
  }
  const { report, issues, configurationHints, isDisableConfigHints, hasConfigLoadErrors } =
    decoded.success;
  // A regular expression's identifier is its source; no hint when the run gives none.
  const hints = isDisableConfigHints
    ? []
    : configurationHints.map(({ type, identifier }) => ({
        type,
        identifier: typeof identifier === "string" ? identifier : identifier.source,
      }));
  return {
    ok: true,
    report: reportOf({
      report,
      issues,
      hints,
      hintsGiven: !isDisableConfigHints,
      configLoadErrors: hasConfigLoadErrors,
    }),
  };
}
