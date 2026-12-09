// The shape of the format `knip-report` released at 0.1.0, its first stamp: what holdline's Knip
// reporter prints for one Knip run, and what every `holdline knip` command reads. A finding is
// named by its file, its issue type and its name, never by its line, which moves with every edit. A
// released shape is never edited: the history lock pins this module's text, so a change takes a new
// stamp. It imports only `effect`, so that nothing outside its text can change the shape. 0.1.0 is
// the format's first stamp, so the module holds no upgrade.
import { Schema } from "effect";

export const KnipReportV010 = Schema.Struct({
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
