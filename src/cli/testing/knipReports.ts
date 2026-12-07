// What the tests of the Knip commands share: a report as holdline's reporter writes it, built from
// its findings and hints, and the answer a `--json` run printed.
import { holdline } from "../../contracts/holdline.js";
import type { KnipAnswer } from "../../contracts/knipAnswer.js";
import type { KnipReport } from "../../contracts/knipReport.js";

/** Every issue type Knip reports by default. */
const REPORTED: readonly string[] = [
  "binaries",
  "dependencies",
  "devDependencies",
  "duplicates",
  "enumMembers",
  "exports",
  "files",
  "namespaceMembers",
  "nsExports",
  "nsTypes",
  "optionalPeerDependencies",
  "types",
  "unlisted",
  "unresolved",
];

type Finding = KnipReport["findings"][number];

/** A finding named `file type name`, separated by spaces. */
export function finding(place: string): Finding {
  const [file = "", type = "", name = ""] = place.split(" ");
  return { file, type, name };
}

/** The text of a `knip-report` holding `findings`, each `file type name`, and `hints`, reporting
 *  `reported` (every default type unless given). */
export const reportText = (
  findings: readonly string[],
  extra: {
    readonly hints?: KnipReport["hints"];
    readonly reported?: readonly string[];
  } = {},
): string =>
  holdline.write("knip-report", {
    reported: extra.reported ?? REPORTED,
    findings: findings.map((place) => finding(place)),
    hints: extra.hints ?? [],
  });

/** The body of the knip-answer `text` holds; a text that is none fails the test. */
export function answerOf(text: string): KnipAnswer {
  const read = holdline.parse["knip-answer"](text);
  if (!read.ok) {
    throw new Error(`not a knip-answer: ${read.failure.message}`);
  }
  return read.value;
}
