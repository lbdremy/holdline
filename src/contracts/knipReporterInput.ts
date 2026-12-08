// What Knip hands a reporter, as far as holdline's reporter reads it: the issue types the run
// reports, the issues by type, file and name with their severity, the configuration hints, whether
// the run gives them, whether a configuration failed to load, and the function the report is
// written through. Every other key is ignored.
// It is not a registered format: Knip hands an object in memory, not a document. `KNIP_ACCEPTS`
// names the Knip release whose input is recorded under src/contracts/testing/knipReporterInput/.
import { Schema } from "effect";

/** The Knip releases whose reporter input holdline's reporter reads, as a message names them. */
export const KNIP_ACCEPTS = "Knip 6.53.0";

/** An issue, as far as the reporter reads it: how the run's rules rate it. */
const KnipIssue = Schema.Struct({ severity: Schema.Literals(["error", "warn", "off"]) });

/** The issues of one type: by file, then by name, the keys Knip files each issue under. */
const IssuesOfType = Schema.Record(Schema.String, Schema.Record(Schema.String, KnipIssue));

/** The issue types the reporter must find: any other type Knip adds is read the same way. */
const KnipIssuesShape = Schema.StructWithRest(
  Schema.Struct({
    files: IssuesOfType,
    dependencies: IssuesOfType,
    devDependencies: IssuesOfType,
    optionalPeerDependencies: IssuesOfType,
    unlisted: IssuesOfType,
    binaries: IssuesOfType,
    unresolved: IssuesOfType,
    exports: IssuesOfType,
    types: IssuesOfType,
    nsExports: IssuesOfType,
    nsTypes: IssuesOfType,
    enumMembers: IssuesOfType,
    namespaceMembers: IssuesOfType,
    duplicates: IssuesOfType,
  }),
  [Schema.Record(Schema.String, IssuesOfType)],
);

/** The function Knip passes to write the report: to stdout, or to `--output-file`. */
const Write = Schema.declare((input: unknown) => typeof input === "function");

/** What the reporter reads of Knip's reporter input; every other key is ignored. */
export const KnipReporterInputShape = Schema.Struct({
  /** Each issue type, and whether the run reports it. */
  report: Schema.Record(Schema.String, Schema.Boolean),
  issues: KnipIssuesShape,
  configurationHints: Schema.Array(
    Schema.Struct({
      type: Schema.String,
      identifier: Schema.Union([Schema.String, Schema.instanceOf(RegExp)]),
    }),
  ),
  isDisableConfigHints: Schema.Boolean,
  /** Whether a plugin's configuration file failed to load: Knip then exits 2 after the reporters
   *  run, even with `--no-exit-code`, and its findings miss what that file would have added. */
  hasConfigLoadErrors: Schema.Boolean,
  write: Write,
});

/** The issues of Knip's reporter input, decoded: by issue type, file and name. */
export type KnipIssues = typeof KnipIssuesShape.Type;
