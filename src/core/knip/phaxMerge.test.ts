// phax's tests/unit/knipBaseline.test.ts at a5bbcf4, its cases on naming, merging, the first
// baseline and reading the reporter's output, ported onto holdline's knip module. phax spawned Knip
// and read one unstamped line per run; holdline reads the stamped `knip-report`s it is given, with
// their reported types, so each report below is one holdline's reporter writes. The comparison's
// cases are ported in phaxCompare.test.ts, the prune's in phaxPrune.test.ts.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { KnipReport } from "../../contracts/knipReport.js";
import { initialEntries, merged } from "./findings.logic.js";
import { init } from "./index.js";
import type { Decision } from "./index.js";
import { readReport } from "./report.logic.js";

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

/** `init` on the reports given as files, with no baseline yet. */
function initOn(reports: readonly KnipReport[]): Decision {
  const files = new Map(
    reports.map((report, index) => [
      `report-${String(index)}.json`,
      holdline.write("knip-report", report),
    ]),
  );
  return Effect.runSync(
    init({
      reports: [...files.keys()],
      stdin: () => Effect.die(new Error("stdin is not named")),
      reportFile: (file) => Effect.succeed({ kind: "text", text: files.get(file) ?? "" }),
      baselineExists: () => Effect.succeed(false),
    }),
  );
}

describe("compare (naming)", () => {
  test("names a finding by its type, file and symbol: one of another type or file is another finding", () => {
    const sameNameOtherType: KnipFinding = { ...unusedExport, type: "types" };
    const sameNameOtherFile: KnipFinding = { ...unusedExport, file: "src/domain/other.ts" };
    const { findings } = merged([
      reportOf(sameNameOtherType, sameNameOtherFile),
      reportOf(unusedExport),
    ]);
    expect(findings).toHaveLength(3);
    expect(initialEntries(findings)).toHaveLength(3);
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
      reported: REPORTED,
      findings: [{ ...unusedExport }, unusedFile],
      hints: [],
      hintsGiven: false,
      configLoadErrors: false,
    };
    const both = merged([defaultRun, productionRun]);
    expect(both.findings).toHaveLength(3);
    expect(both.hints).toStrictEqual([{ type: "ignoreBinaries", identifier: "vibe" }]);
    // phax's check failed on the hint; holdline's `init` refuses it, and writes the three findings
    // once the hint is gone.
    expect(initOn([defaultRun, productionRun]).answer).toMatchObject({
      ok: false,
      refused: { reason: "config-hints" },
      hints: [{ type: "ignoreBinaries", identifier: "vibe" }],
    });
    expect(initOn([{ ...defaultRun, hints: [] }, productionRun]).answer).toMatchObject({
      ok: true,
      written: { entries: 3, debt: 3 },
    });
  });
});

describe("the baseline file", () => {
  test("is written first from every finding, each as debt, and read back as written", () => {
    const entries = initialEntries([unusedType, unusedExport, unusedFile]);
    expect(entries.every((entry) => entry.reason === DEBT)).toBe(true);
    const read = holdline.parse["knip-baseline"](holdline.write("knip-baseline", { entries }));
    expect(read).toMatchObject({
      ok: true,
      value: {
        entries: [unusedFile, unusedType, unusedExport].map(({ file, type, name }) => ({
          file,
          type,
          name,
          reason: DEBT,
        })),
      },
    });
  });
});

describe("the reporter's line", () => {
  test("is read as a report when its findings and hints are well formed", () => {
    const line = holdline.write("knip-report", {
      reported: ["exports"],
      findings: [{ type: "exports", file: "src/a.ts", name: "a" }],
      hints: [{ type: "ignoreDependencies", identifier: "esbuild" }],
      hintsGiven: true,
      configLoadErrors: false,
    });
    expect(readReport({ kind: "stdin" }, { kind: "text", text: line }, "check")).toStrictEqual({
      ok: true,
      report: {
        reported: ["exports"],
        findings: [{ type: "exports", file: "src/a.ts", name: "a" }],
        hints: [{ type: "ignoreDependencies", identifier: "esbuild" }],
        hintsGiven: true,
        configLoadErrors: false,
      },
    });
  });

  test("is refused when a finding lacks a field or the lists are missing", () => {
    const stamped = (body: object): { readonly kind: "text"; readonly text: string } => ({
      kind: "text",
      text: JSON.stringify({ $schema: holdline.parse["knip-report"].url, ...body }),
    });
    const lacking = readReport(
      { kind: "stdin" },
      stamped({ reported: [], findings: [{ type: "exports", file: "src/a.ts" }], hints: [] }),
      "check",
    );
    expect(lacking).toMatchObject({ ok: false, refusal: { reason: "report-invalid" } });
    expect(JSON.stringify(lacking)).toContain("at findings[0].name");
    const listless = readReport(
      { kind: "stdin" },
      stamped({ reported: [], findings: [] }),
      "check",
    );
    expect(listless).toMatchObject({ ok: false, refusal: { reason: "report-invalid" } });
    expect(JSON.stringify(listless)).toContain("at hints");
  });
});
