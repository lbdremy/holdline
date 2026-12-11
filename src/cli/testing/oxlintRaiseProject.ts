// What the process tests of `holdline oxlint raise` share: a project whose HEAD holds a baseline
// the code went past (an entry raised, two added, one gone), Oxlint's report of it, the baselines
// and lines a raise of it gives, and a fixture repository holding it.
import { existsSync } from "node:fs";
import path from "node:path";
import { fixtureRepository, hashOf } from "../../adapters/testing/fixtureRepository.js";
import type { FixtureRepository } from "../../adapters/testing/fixtureRepository.js";
import { holdline } from "../../contracts/holdline.js";
import { diagnostic, reportOf } from "./oxlintReports.js";
import { runHoldline } from "./runHoldline.js";
import type { Ran } from "./runHoldline.js";

export const BASELINE = "oxlint-baseline.json";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

export const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

/** An entry of HEAD's baseline the code has more of: 1 accepted, 2 found. */
export const KEPT: Entry = {
  file: "src/a.ts",
  rule: "no-debugger",
  kind: "diagnostic",
  count: 1,
  reason: "kept on purpose",
};

/** An entry of HEAD's baseline the code no longer has. */
export const OLD: Entry = {
  file: "src/old.ts",
  rule: "no-alert",
  kind: "diagnostic",
  count: 1,
  reason: "debt",
};

export const HEAD_BASELINE = baselineOf(KEPT, OLD);

/** The project's sources: a.ts and b.ts with Oxlint's findings, c.ts with a directive. */
export const SOURCES = {
  "src/a.ts": "debugger;\ndebugger;\n",
  "src/b.ts": "console.log(1);\n",
  "src/c.ts": "// oxlint-disable-next-line no-eval -- prints the usage\neval('1');\n",
};

/** Oxlint's report of the three sources: two `no-debugger` in a.ts, one `no-console` in b.ts. */
export const REPORT = reportOf(3, [
  diagnostic("src/a.ts", "eslint(no-debugger)", "error"),
  diagnostic("src/a.ts", "eslint(no-debugger)", "error"),
  diagnostic("src/b.ts", "eslint(no-console)", "error"),
]);

/** The added entry of b.ts, with `reason`. */
export const consoleEntry = (reason: string): Entry => ({
  file: "src/b.ts",
  rule: "no-console",
  kind: "diagnostic",
  count: 1,
  reason,
});

/** The added entry of c.ts's directive, with `reason`. */
export const evalEntry = (reason: string): Entry => ({
  file: "src/c.ts",
  rule: "no-eval",
  kind: "line",
  count: 1,
  reason,
});

/** The raise of HEAD's baseline without `--reason`. */
export const RAISED = baselineOf(
  { ...KEPT, count: 2 },
  consoleEntry("debt"),
  evalEntry("prints the usage"),
  OLD,
);

export const COMMIT_LINE =
  "  git commit -m 'chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised' -- oxlint-baseline.json";

/** The project in a fixture repository, and what the tests do in it. */
export interface RaiseProject {
  readonly repository: FixtureRepository;
  /** Writes and commits the sources and, unless `null`, the baseline (HEAD's by default). */
  readonly commit: (baseline?: string | null) => void;
  /** Runs `holdline oxlint raise` with `args`, `input` on stdin. */
  readonly raise: (input?: string, args?: readonly string[]) => Ran;
  /** The short commit HEAD names. */
  readonly short: () => string;
  /** Whether the working copy of the baseline exists. */
  readonly present: () => boolean;
}

/** A new fixture repository for the project; the caller removes it. */
export function raiseProject(): RaiseProject {
  const repository = fixtureRepository();
  return {
    repository,
    commit: (baseline = HEAD_BASELINE): void => {
      repository.write({ ...SOURCES, ...(baseline === null ? {} : { [BASELINE]: baseline }) });
      repository.commit();
    },
    raise: (input = REPORT, args = []): Ran =>
      runHoldline(["oxlint", "raise", ...args], { cwd: repository.dir, input }),
    short: (): string => hashOf(repository.dir).slice(0, 7),
    present: (): boolean => existsSync(path.join(repository.dir, BASELINE)),
  };
}
