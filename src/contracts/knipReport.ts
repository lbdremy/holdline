// The format `knip-report`, at its current stamp 0.1.0: what holdline's Knip reporter
// (`knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter`) prints for one Knip run, and what every
// `holdline knip` command reads. A finding is named by its file, its issue type and its name, never
// by its line, which moves with every edit. Before the first release the shape may change in place.
import { Schema } from "effect";
import type { WrittenDefinition } from "./format.js";

const KnipReportShape = Schema.Struct({
  /** The issue types the run reports, ordered by code point: an entry of another type is not
   *  checked by this report. */
  reported: Schema.Array(Schema.String),
  /** Every issue of severity `error` of a reported type, once, ordered by file, type and name, by
   *  code point. The file is relative to Knip's working folder, with `/` between folders; the name
   *  is the key Knip files the issue under (an enum's member as `Color.Teal`). */
  findings: Schema.Array(
    Schema.Struct({ file: Schema.String, type: Schema.String, name: Schema.String }),
  ),
  /** Knip's configuration hints, once each, ordered by type and identifier; none when the run
   *  gives none (`hintsGiven` false). A regular expression's identifier is its source. */
  hints: Schema.Array(Schema.Struct({ type: Schema.String, identifier: Schema.String })),
  /** Whether the run gave its configuration hints: false for a `--production` run and for any run
   *  with `--no-config-hints`, whose `hints` are then empty whatever Knip's configuration holds. */
  hintsGiven: Schema.Boolean,
  /** Whether a configuration file failed to load in the run (Knip's `hasConfigLoadErrors`): Knip
   *  exits 2 then, even with `--no-exit-code`, and every `holdline knip` command refuses the
   *  report. */
  configLoadErrors: Schema.Boolean,
});

/** A `knip-report`'s body: every key but `$schema`. */
export type KnipReport = typeof KnipReportShape.Type;

/** The definition `holdline.ts` registers. */
export const knipReport: WrittenDefinition<"knip-report", typeof KnipReportShape, never> = {
  name: "knip-report",
  stamp: "0.1.0",
  shape: KnipReportShape,
  comment: null,
  frozen: [],
};
