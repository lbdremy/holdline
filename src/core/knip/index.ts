// The knip module of the core, its facade. holdline's Knip reporter (`reporterOutput`), the use case
// the reporter's entry calls with what Knip hands it, answering one stamped `knip-report`; and the
// `holdline knip` commands, one use case per command, each a function from the inputs it gathers
// to `{ answer, write }`, with the ports its adapters implement (the reports given, from stdin or
// the files `--report` names; whether the baseline exists). They read those reports against
// knip-baseline.json, whose entries are keyed by file, issue type and name. stdin's port is the
// shared baseline's (src/core/baseline/index.ts).
import { holdline } from "../../contracts/holdline.js";
import { readReporterInput } from "./reporter.logic.js";

export { BASELINE_FILE } from "./baseline.reader.js";
export type { Decision } from "./baseline.reader.js";
export { check } from "./check.query.js";
export type { CheckInputs } from "./check.query.js";
export { init } from "./init.command.js";
export type { InitInputs } from "./init.command.js";
export { prune } from "./prune.command.js";
export type { PruneInputs } from "./prune.command.js";
export { raise } from "./raise.command.js";
export type { RaiseInputs } from "./raise.command.js";
// The answer of a call the command line refuses before a use case runs (`no-git`).
export { refuse } from "./refuse.query.js";
export type { ReportFile, ReportsInputs } from "./reports.reader.js";

/** What the reporter prints, or why it prints nothing. */
type ReporterOutput =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly message: string };

/**
 * What holdline's Knip reporter prints for `options`, what Knip hands it: the stamped `knip-report`
 * document, without its final newline, which Knip's `write` adds; or, when a field it reads does
 * not match, the message that names the field and the Knip it reads, and no report.
 */
export function reporterOutput(options: unknown): ReporterOutput {
  const read = readReporterInput(options);
  return read.ok
    ? { ok: true, text: holdline.write("knip-report", read.report).trimEnd() }
    : { ok: false, message: read.message };
}
