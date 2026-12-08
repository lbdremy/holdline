// phax's tests/unit/knipBaseline.test.ts at a5bbcf4, its cases on the comparison, ported onto
// holdline's knip module: `compare` and `check`, the baseline's reading, and the cases phase-04's
// phaxMerge.test.ts left (`never reads a line`, `refuses an entry without a reason or written
// twice`). phax's `passes` and `renderFailure` are `check`'s answer: `ok` and the lists the
// renderer prints (src/cli/knip.render.test.ts). The merge's case is run through `check` on two
// reports. The prune's cases are ported in phaxPrune.test.ts.
//
// Where holdline differs from phax: an entry is stale only when its issue type is reported, and a
// baseline that holds one of an unreported type is refused (`uncovered-type`); every report below
// reports the types it holds.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { KnipReport } from "../../contracts/knipReport.js";
import { entriesOf } from "./baseline.logic.js";
import type { KnipEntry } from "./baseline.logic.js";
import { compare } from "./compare.logic.js";
import { check } from "./index.js";
import type { Decision } from "./index.js";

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

const REPORTED = ["exports", "files", "types"];

const reportOf = (...findings: readonly KnipFinding[]): KnipReport => ({
  reported: REPORTED,
  findings,
  hints: [],
  hintsGiven: true,
  configLoadErrors: false,
});
const entryOf = ({ file, type, name }: KnipFinding, reason = DEBT): KnipEntry => ({
  file,
  type,
  name,
  reason,
});
const baselineOf = (...findings: readonly KnipFinding[]): string =>
  holdline.write("knip-baseline", { entries: findings.map((finding) => entryOf(finding)) });

/** `check` on `reports`, given as files, against the baseline text `baseline`. */
function checked(reports: readonly KnipReport[], baseline: string): Decision["answer"] {
  const files = new Map(
    reports.map((report, index) => [
      `report-${String(index)}.json`,
      holdline.write("knip-report", report),
    ]),
  );
  return Effect.runSync(
    check({
      reports: [...files.keys()],
      stdin: () => Effect.die(new Error("stdin is not named")),
      reportFile: (file) => Effect.succeed({ kind: "text", text: files.get(file) ?? "" } as const),
      baselineText: () => Effect.succeed(baseline),
      base: "main",
      renamesSince: () => Effect.succeed({ ok: true, renames: [] }),
      baselineAtBase: () =>
        Effect.succeed({ kind: "text", commit: "0".repeat(40), text: baseline } as const),
    }),
  ).answer;
}

const entriesIn = (text: string): readonly KnipEntry[] => {
  const read = entriesOf(text, "knip-baseline.json");
  if (!read.ok) {
    throw new Error(read.refusal.message);
  }
  return read.entries;
};

/** Why a text is refused as a baseline, and what it says. */
const refusalOf = (text: string): { readonly reason: string; readonly message: string } => {
  const read = entriesOf(text, "knip-baseline.json");
  if (read.ok) {
    throw new Error("the baseline was read");
  }
  return read.refusal;
};

describe("compare", () => {
  test("passes when every finding is in the baseline and every entry is found", () => {
    const answer = checked(
      [reportOf(unusedExport, unusedType)],
      baselineOf(unusedType, unusedExport),
    );
    expect(answer.ok).toBe(true);
    expect([answer.past, answer.stale, answer.unreasoned, answer.hints]).toStrictEqual([
      [],
      [],
      [],
      [],
    ]);
  });

  test("fails on a finding the baseline does not hold", () => {
    const answer = checked([reportOf(unusedExport, unusedType)], baselineOf(unusedExport));
    expect(answer.ok).toBe(false);
    expect(answer.past).toStrictEqual([unusedType]);
  });

  test("fails on an entry no finding matches any more", () => {
    const answer = checked([reportOf(unusedExport)], baselineOf(unusedExport, unusedFile));
    expect(answer.ok).toBe(false);
    expect(answer.stale).toStrictEqual([entryOf(unusedFile)]);
  });

  test("fails on an entry whose reason is empty", () => {
    const entries = [entryOf(unusedExport, "  ")];
    const comparison = compare(reportOf(unusedExport), entries);
    expect(comparison.unreasoned).toStrictEqual(entries);
    const answer = checked([reportOf(unusedExport)], holdline.write("knip-baseline", { entries }));
    expect(answer.ok).toBe(false);
  });

  test("fails on a configuration hint, which no baseline holds", () => {
    const report: KnipReport = {
      ...reportOf(unusedExport),
      hints: [{ type: "ignoreDependencies", identifier: "esbuild" }],
    };
    const answer = checked([report], baselineOf(unusedExport));
    expect(answer.ok).toBe(false);
    expect(answer.hints).toStrictEqual([{ type: "ignoreDependencies", identifier: "esbuild" }]);
  });

  test("names a finding by its type, file and symbol: one of another type or file is another finding", () => {
    const sameNameOtherType: KnipFinding = { ...unusedExport, type: "types" };
    const sameNameOtherFile: KnipFinding = { ...unusedExport, file: "src/domain/other.ts" };
    const comparison = compare(
      reportOf(sameNameOtherType, sameNameOtherFile),
      entriesIn(baselineOf(unusedExport)),
    );
    expect(comparison.past).toHaveLength(2);
    expect(comparison.stale).toHaveLength(1);
  });

  test("never reads a line: a finding that moved still matches, and an entry with a line is refused", () => {
    // A decided difference from phax (maintainer decision, 2026-12-08): phax ignored a line an
    // entry carried, and every holdline baseline refuses an unknown key. So such an entry is
    // refused, naming the key, where phax dropped it. A report keeps no line.
    const text = JSON.stringify({
      $schema: holdline.parse["knip-baseline"].url,
      entries: [{ ...unusedExport, line: 12, reason: DEBT }],
    });
    expect(refusalOf(text).reason).toBe("baseline-unreadable");
    expect(refusalOf(text).message).toContain("entries[0].line");
    const entries = entriesIn(baselineOf(unusedExport));
    const comparison = compare(reportOf({ ...unusedExport }), entries);
    expect([comparison.past, comparison.stale]).toStrictEqual([[], []]);
    expect(baselineOf(unusedExport)).not.toContain(`"line"`);
  });
});

describe("mergeReports", () => {
  test("counts once a finding both the default and the production run report", () => {
    // phax's production run carried the hint; Knip's production run gives none, so here the
    // default run carries it.
    const defaultRun: KnipReport = {
      ...reportOf(unusedExport, unusedType),
      hints: [{ type: "ignoreBinaries", identifier: "vibe" }],
    };
    const productionRun: KnipReport = {
      ...reportOf({ ...unusedExport }, unusedFile),
      hintsGiven: false,
      configLoadErrors: false,
    };
    const answer = checked(
      [defaultRun, productionRun],
      baselineOf(unusedExport, unusedType, unusedFile),
    );
    expect(answer.past).toStrictEqual([]);
    expect(answer.baseline).toStrictEqual({ entries: 3, debt: 3 });
    expect(answer.hints).toStrictEqual([{ type: "ignoreBinaries", identifier: "vibe" }]);
    expect(answer.ok).toBe(false);
    const withoutHint = checked(
      [{ ...defaultRun, hints: [] }, productionRun],
      baselineOf(unusedExport, unusedType, unusedFile),
    );
    expect(withoutHint.ok).toBe(true);
  });
});

describe("the baseline file", () => {
  test("refuses an entry without a reason and an entry written twice", () => {
    const noReason = JSON.stringify({
      $schema: holdline.parse["knip-baseline"].url,
      entries: [{ type: "exports", file: "a.ts", name: "a" }],
    });
    expect(refusalOf(noReason).reason).toBe("baseline-unreadable");
    expect(refusalOf(noReason).message).toContain("reason");
    const entry = entryOf(unusedExport);
    const twice = holdline.write("knip-baseline", { entries: [entry, entry] });
    expect(refusalOf(twice).reason).toBe("duplicate-entries");
  });
});
