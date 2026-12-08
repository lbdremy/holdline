// What the tests of the Knip commands share: a report as holdline's reporter writes it, built from
// its findings and hints, reporting what the installed Knip's default run reports, and the answer a
// `--json` run printed.
import { Schema } from "effect";
import { holdline } from "../../contracts/holdline.js";
import type { KnipAnswer } from "../../contracts/knipAnswer.js";
import type { KnipReport } from "../../contracts/knipReport.js";
import { recordedInput } from "./knipFixture.js";

/** The issue types the recording's `report` marks `true`, ordered by code point (all ASCII). */
function defaultReported(): readonly string[] {
  const report = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Boolean))(
    recordedInput()["report"],
  );
  const reported = Object.entries(report)
    .filter(([, on]) => on)
    .map(([type]) => type);
  reported.sort();
  return reported;
}

/** Every issue type Knip's default run reports: the types the committed recording of the
 *  installed Knip's reporter input marks `true` in `report`, ordered. */
const REPORTED: readonly string[] = defaultReported();

type Finding = KnipReport["findings"][number];

/** A finding named `file type name`, separated by spaces. */
export function finding(place: string): Finding {
  const [file = "", type = "", name = ""] = place.split(" ");
  return { file, type, name };
}

/** The text of a `knip-report` holding `findings`, each `file type name`, and `hints`, reporting
 *  `reported` (every default type unless given), from a run that gave its hints unless
 *  `hintsGiven` is false, as Knip's production run's is, and whose configuration loaded unless
 *  `configLoadErrors` is true. */
export const reportText = (
  findings: readonly string[],
  extra: {
    readonly hints?: KnipReport["hints"];
    readonly reported?: readonly string[];
    readonly hintsGiven?: boolean;
    readonly configLoadErrors?: boolean;
  } = {},
): string =>
  holdline.write("knip-report", {
    reported: extra.reported ?? REPORTED,
    findings: findings.map((place) => finding(place)),
    hints: extra.hints ?? [],
    hintsGiven: extra.hintsGiven ?? true,
    configLoadErrors: extra.configLoadErrors ?? false,
  });

/** The body of the knip-answer `text` holds; a text that is none fails the test. */
export function answerOf(text: string): KnipAnswer {
  const read = holdline.parse["knip-answer"](text);
  if (!read.ok) {
    throw new Error(`not a knip-answer: ${read.failure.message}`);
  }
  return read.value;
}
