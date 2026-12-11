// The wiring of `holdline knip`: the adapters each use case reads through, in the working
// directory, chosen here and handed to the commands of src/cli/knip.command.ts.
import { baselineExists, readBaseline, writeBaseline } from "../adapters/system/baselineFile.js";
import { baselineAt, renamesSince } from "../adapters/system/git.js";
import { readReportFile } from "../adapters/system/reportFile.js";
import { readStdin } from "../adapters/system/stdin.js";
import { BASELINE_FILE } from "../core/knip/index.js";
import type { ReportsInputs } from "../core/knip/index.js";
import { knipGroup } from "./knip.command.js";

/** What every Knip command reads its reports through, for the call's `--report` values. */
const reportsOf = (reports: readonly string[]): ReportsInputs => ({
  reports,
  stdin: readStdin,
  reportFile: (file) => readReportFile(file),
});

/** The `knip` group, each use case reading through the adapters of the working directory. */
export const knip: ReturnType<typeof knipGroup> = knipGroup({
  check: (reports, base) => ({
    ...reportsOf(reports),
    baselineText: () => readBaseline(BASELINE_FILE),
    base,
    baselineAtBase: (ref) => baselineAt(ref, BASELINE_FILE),
    renamesSince: (commit) => renamesSince(commit),
  }),
  prune: (reports, base) => ({
    ...reportsOf(reports),
    base,
    baselineAtBase: () => baselineAt(base, BASELINE_FILE),
    baselineAtHead: () => baselineAt("HEAD", BASELINE_FILE),
  }),
  init: (reports) => ({
    ...reportsOf(reports),
    baselineExists: () => baselineExists(BASELINE_FILE),
  }),
  raise: (reports, reason) => ({
    ...reportsOf(reports),
    reason,
    baselineAtHead: () => baselineAt("HEAD", BASELINE_FILE),
    baselineText: () => readBaseline(BASELINE_FILE),
  }),
  writeBaseline: (text) => writeBaseline(BASELINE_FILE, text),
});
