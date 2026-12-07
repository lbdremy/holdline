// The reports every Knip command reads, through the ports the composition fills: stdin and the
// files `--report` names. With no `--report`, stdin is the one report; otherwise each is read in
// the order given, `-` naming stdin, which is read only then and at most once. Every report is
// read and decoded before anything is compared, and the first that cannot be refuses the run.
import { Effect } from "effect";
import type { KnipReport } from "../../contracts/knipReport.js";
import type { Stdin } from "../baseline/index.js";
import type { KnipCommand, Refusal } from "./answer.logic.js";
import { merged } from "./findings.logic.js";
import { readReport } from "./report.logic.js";
import type { ReportSource } from "./report.logic.js";

/** A file `--report` names, as the machine holds it: missing, unreadable, or its text. */
export type ReportFile =
  | { readonly kind: "missing" }
  | { readonly kind: "unreadable"; readonly message: string }
  | { readonly kind: "text"; readonly text: string };

/** What every Knip command reads its reports through. */
export interface ReportsInputs {
  /** The call's `--report` values, in the order given; `-` names stdin. None: stdin alone. */
  readonly reports: readonly string[];
  readonly stdin: () => Effect.Effect<Stdin>;
  readonly reportFile: (file: string) => Effect.Effect<ReportFile>;
}

/** The reports merged into one, or the first refusal met. */
type ReportsRead =
  | { readonly ok: true; readonly report: KnipReport }
  | { readonly ok: false; readonly refusal: Refusal };

/** The value `--report` gives to name stdin. */
const STDIN = "-";

/** Reads every report `inputs` names, for `command`, and merges them. */
export function readReports(
  inputs: ReportsInputs,
  command: KnipCommand,
): Effect.Effect<ReportsRead> {
  return Effect.gen(function* () {
    const named = inputs.reports.length === 0 ? [STDIN] : inputs.reports;
    // stdin is read at most once, whatever the call names: `--report -` twice is refused before.
    let stdin: Stdin | undefined;
    const reports: KnipReport[] = [];
    for (const given of named) {
      let source: ReportSource = { kind: "stdin" };
      let piped: Stdin | ReportFile;
      if (given === STDIN) {
        stdin ??= yield* inputs.stdin();
        piped = stdin;
      } else {
        source = { kind: "file", file: given };
        piped = yield* inputs.reportFile(given);
      }
      const read = readReport(source, piped, command);
      if (!read.ok) {
        return read;
      }
      reports.push(read.report);
    }
    return { ok: true, report: merged(reports) } satisfies ReportsRead;
  });
}
