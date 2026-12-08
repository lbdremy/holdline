// The project the process tests of `holdline knip check` share: the default run's report and the
// production run's, as files `--report` names, and the baseline both give, which a test writes over
// to make the check fail or refuse.
import { holdline } from "../../contracts/holdline.js";
import { finding, reportText } from "./knipReports.js";

/** The baseline the commands hold the reports against. */
export const BASELINE = "knip-baseline.json";

/** The default run's report and the production run's. */
export const DEFAULT = reportText([
  "src/b.ts exports unusedB",
  "package.json devDependencies vitest",
]);
export const PRODUCTION = reportText(["src/b.ts exports unusedB", "src/c.ts exports onlyTested"], {
  hintsGiven: false,
});

/** The baseline holding `places`, each `file type name`, with the reason `debt` unless given. */
export const baselineOf = (places: readonly string[], reason = "debt"): string =>
  holdline.write("knip-baseline", {
    entries: places.map((place) => Object.assign(finding(place), { reason })),
  });

/** The baseline the two reports give. */
export const THREE = baselineOf([
  "package.json devDependencies vitest",
  "src/b.ts exports unusedB",
  "src/c.ts exports onlyTested",
]);

/** The two reports, as `--report` names them. */
export const BOTH = ["--report", "default.json", "--report", "production.json"];
