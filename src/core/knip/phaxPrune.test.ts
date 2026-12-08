// phax's tests/unit/knipBaseline.test.ts at a5bbcf4, its `prune` cases, ported onto holdline's
// `pruned`. Each keeps phax's title and expectations. What moved: phax's `prune(baseline, report)`
// is `pruned(base, head, report)` with HEAD holding the same entries, and answers `entries` beside
// `dropped`; phax's `passes(compare(...))` is `compare(...)` listing nothing past, stale or
// unreasoned. The reports below report the types they hold. The spec's own behaviours (the base,
// the overwrite, the exit) have their cases in prune.command.test.ts and knipPrune.test.ts.
import { describe, expect, test } from "vitest";
import type { KnipReport } from "../../contracts/knipReport.js";
import type { KnipEntry } from "./baseline.logic.js";
import { compare } from "./compare.logic.js";
import { pruned } from "./prune.logic.js";

type KnipFinding = KnipReport["findings"][number];

const DEBT = "debt";

const unusedExport: KnipFinding = {
  type: "exports",
  file: "src/domain/state.ts",
  name: "initialState",
};
const unusedType: KnipFinding = { type: "types", file: "src/domain/events.ts", name: "EventKind" };
const unusedFile: KnipFinding = {
  type: "files",
  file: "src/app/finalReview.ts",
  name: "src/app/finalReview.ts",
};

const reportOf = (...findings: readonly KnipFinding[]): KnipReport => ({
  reported: ["exports", "files", "types"],
  findings,
  hints: [],
  hintsGiven: true,
  configLoadErrors: false,
});
const baselineOf = (...findings: readonly KnipFinding[]): readonly KnipEntry[] =>
  findings.map(({ file, type, name }) => ({ file, type, name, reason: DEBT }));

describe("prune", () => {
  test("drops the entries nothing matches and keeps the others with their reason", () => {
    const baseline: readonly KnipEntry[] = [
      { ...unusedExport, reason: "test support" },
      { ...unusedFile, reason: DEBT },
    ];
    expect(pruned(baseline, baseline, reportOf(unusedExport)).entries).toStrictEqual([
      { ...unusedExport, reason: "test support" },
    ]);
  });

  test("never adds an entry for a finding the baseline does not hold", () => {
    const baseline = baselineOf(unusedExport);
    const { entries } = pruned(baseline, baseline, reportOf(unusedExport, unusedType, unusedFile));
    expect(entries).toStrictEqual(baselineOf(unusedExport));
    const comparison = compare(reportOf(unusedExport, unusedType), entries);
    expect(comparison.past).toStrictEqual([unusedType]);
  });
});
