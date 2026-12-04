// The format `oxlint-report`: Oxlint's JSON report (`oxlint -f json`), read and never written, so
// never stamped. holdline reads each diagnostic's file, rule (`code`) and message, and the number of
// files Oxlint linted; every other field is ignored. A diagnostic may have no `code`: Oxlint gives
// an unused disable directive none. `accepts` names the Oxlint releases whose report is recorded
// under src/contracts/testing/oxlintReports/, the lowest to the highest.
import { Schema } from "effect";
import type { ReadDefinition } from "./format.js";

const OxlintReportShape = Schema.Struct({
  diagnostics: Schema.Array(
    Schema.Struct({
      filename: Schema.String,
      code: Schema.optionalKey(Schema.String),
      message: Schema.String,
    }),
  ),
  number_of_files: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

/** The definition `holdline.ts` registers. */
export const oxlintReport: ReadDefinition<"oxlint-report", typeof OxlintReportShape> = {
  name: "oxlint-report",
  shape: OxlintReportShape,
  accepts: "Oxlint 1.93.0 to 1.96.0",
};
