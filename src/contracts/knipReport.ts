// The format `knip-report`, at its current stamp 0.1.0: what holdline's Knip reporter
// (`knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter`) prints for one Knip run, and what every
// `holdline knip` command reads. A finding is named by its file, its issue type and its name, never
// by its line, which moves with every edit. Its shape was released at 0.1.0, its first stamp, and
// is frozen in `frozen/knip-report/v0.1.0.ts`: a change takes a new stamp.
import type { WrittenDefinition } from "./format.js";
import { KnipReportV010 } from "./frozen/knip-report/v0.1.0.js";

/** A `knip-report`'s body: every key but `$schema`. */
export type KnipReport = typeof KnipReportV010.Type;

/** The definition `holdline.ts` registers. */
export const knipReport: WrittenDefinition<"knip-report", typeof KnipReportV010, never> = {
  name: "knip-report",
  stamp: "0.1.0",
  shape: KnipReportV010,
  comment: null,
  frozen: [],
};
