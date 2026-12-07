// The knip module of the core, its facade. Today: holdline's Knip reporter (`reporterOutput`), the
// use case the reporter's entry calls with what Knip hands it, answering one stamped
// `knip-report`. The `holdline knip` commands, which read those reports against
// knip-baseline.json, join it next.
import { holdline } from "../../contracts/holdline.js";
import { readReporterInput } from "./reporter.logic.js";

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
