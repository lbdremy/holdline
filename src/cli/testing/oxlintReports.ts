// What the process tests of the Oxlint commands share: a hand-built report as Oxlint writes it, and
// the answer a `--json` run printed.
import type { CheckAnswer } from "../../contracts/checkAnswer.js";
import { holdline } from "../../contracts/holdline.js";

/** A diagnostic as Oxlint writes it, with the fields holdline ignores. */
export const diagnostic = (filename: string, code: string, severity: string): unknown => ({
  message: "a finding",
  code,
  severity,
  filename,
  labels: [{ span: { offset: 0, length: 1, line: 1, column: 1 } }],
});

/** Oxlint's report of `files` files with `diagnostics`. */
export const reportOf = (files: number, diagnostics: readonly unknown[] = []): string =>
  JSON.stringify({ diagnostics, number_of_files: files, number_of_rules: 96, threads_count: 4 });

/** The body of the check-answer `text` holds; a text that is none fails the test. */
export function answerOf(text: string): CheckAnswer {
  const read = holdline.parse["check-answer"](text);
  if (!read.ok) {
    throw new Error(`not a check-answer: ${read.failure.message}`);
  }
  return read.value;
}
