// What the process tests of `holdline knip raise` share: a project whose HEAD holds a baseline the
// reports went past (one finding added, one entry gone), the two runs' reports, the baselines and
// lines a raise of it gives, and a fixture repository holding it.
import { existsSync } from "node:fs";
import path from "node:path";
import { fixtureRepository, hashOf } from "../../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../../adapters/testing/fixtureRepository.js";
import { holdline } from "../../contracts/holdline.js";
import { finding, reportText } from "./knipReports.js";
import { runHoldline } from "./runHoldline.js";
import type { Ran } from "./runHoldline.js";

export const BASELINE = "knip-baseline.json";

/** The baseline holding `places`, each `file type name` and its reason. */
export const baselineOf = (...places: readonly (readonly [string, string])[]): string =>
  holdline.write("knip-baseline", {
    entries: places.map(([place, reason]) => Object.assign(finding(place), { reason })),
  });

export const KEPT = "src/a.ts exports parseLegacy";
export const ADDED = "src/b.ts exports runLegacy";
export const GONE = "src/old.ts files src/old.ts";

export const HEAD_BASELINE = baselineOf([KEPT, "plugin loader"], [GONE, "debt"]);

/** The raise of HEAD's baseline without `--reason`. */
export const RAISED = baselineOf([KEPT, "plugin loader"], [ADDED, "debt"], [GONE, "debt"]);

/** The default run's report, and the production run's, which holds the finding to add. */
const DEFAULT = reportText([KEPT]);
export const PRODUCTION = reportText([KEPT, ADDED], { hintsGiven: false });

export const COMMIT_LINE =
  "  git commit -m 'chore(knip): raise knip-baseline.json, 1 added' -- knip-baseline.json";

export const WARNING =
  "! no longer found, kept: a type renamed or turned off? `prune` drops them once the raise is on the base";

/** The project in a fixture repository, and what the tests do in it. */
export interface RaiseProject {
  readonly repository: FixtureRepository;
  /** Writes and commits the default run's report and, unless `null`, the baseline (HEAD's by
   *  default). */
  readonly commit: (baseline?: string | null) => void;
  /** Runs `holdline knip raise` on both reports with `args`, the production run's on stdin. */
  readonly raise: (args?: readonly string[]) => Ran;
  /** The short commit HEAD names. */
  readonly short: () => string;
  /** Whether the working copy of the baseline exists. */
  readonly present: () => boolean;
}

/** A new fixture repository for the project; the caller removes it. */
export function raiseProject(): RaiseProject {
  const repository = fixtureRepository();
  const reports = ["--report", "reports/knip-default.json", "--report", "-"];
  return {
    repository,
    commit: (baseline = HEAD_BASELINE): void => {
      repository.write({
        "reports/knip-default.json": DEFAULT,
        ...(baseline === null ? {} : { [BASELINE]: baseline }),
      });
      repository.commit();
    },
    raise: (args = []): Ran =>
      runHoldline(["knip", "raise", ...reports, ...args], {
        cwd: repository.dir,
        input: PRODUCTION,
      }),
    short: (): string => hashOf(repository.dir).slice(0, 7),
    present: (): boolean => existsSync(path.join(repository.dir, BASELINE)),
  };
}
