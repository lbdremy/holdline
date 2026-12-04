// phax's tests of its lint baseline (tests/unit/lintBaseline.test.ts at a5bbcf4), the cases about
// compare, ported to holdline. Each keeps phax's title and expectations; what moved is said here:
// - phax's `compare` reads directives and diagnostics; holdline's reads their found counts, and the
//   ruleless directives are listed beside it, as `check` puts them together;
// - phax's `unaccepted` and `accepted` are holdline's `past` and `baseline`; a stale item carries
//   its entry's count as `baseline`;
// - holdline answers counts, not occurrences: phax's lines, "[gives no reason]" and advice texts
//   (`renderFailure`) are not part of the answer. The lines and the `holdline oxlint prune` advice
//   are src/cli/oxlint.render.ts, tested by the process tests;
// - phax's case on a count going down also prunes: that half is ported with `prune`;
// - phax's parseBaseline throws; holdline's format fails with a path, and a repeated entry is
//   found by `repeatedKeys`.
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { compare, foundCounts, initialEntries, repeatedKeys } from "../baseline/index.js";
import type { Entry } from "../baseline/index.js";
import type { Directive } from "./directives.logic.js";
import { occurrencesOf, rulelessOf } from "./found.logic.js";
import type { OxlintKind } from "./found.logic.js";
import type { Diagnostic } from "./report.logic.js";

const DEBT = "debt";

/** The rule an unused disable directive is counted under. */
const UNUSED_DIRECTIVE = "unused-disable-directive";

const directive = (overrides: Partial<Directive> = {}): Directive => ({
  file: "src/a.ts",
  line: 10,
  word: "oxlint-disable-next-line",
  kind: "line",
  rules: ["typescript/no-explicit-any"],
  reason: "",
  ...overrides,
});

const diagnostic = (overrides: Partial<Diagnostic> = {}): Diagnostic => ({
  file: "src/a.ts",
  rule: "typescript/no-floating-promises",
  ...overrides,
});

const NONE: readonly Entry<OxlintKind>[] = [];

const initialBaseline = (
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
): readonly Entry<OxlintKind>[] =>
  initialEntries(foundCounts(occurrencesOf(directives, diagnostics)));

/** phax's `compare`: the comparison of the counts, and the ruleless directives. */
const comparisonOf = (
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
  entries: readonly Entry<OxlintKind>[],
): ReturnType<typeof compare<OxlintKind>> & {
  readonly ruleless: ReturnType<typeof rulelessOf>;
} => ({
  ...compare(foundCounts(occurrencesOf(directives, diagnostics)), entries),
  ruleless: rulelessOf(directives),
});

const passes = (comparison: ReturnType<typeof comparisonOf>): boolean =>
  [comparison.past, comparison.stale, comparison.unreasoned, comparison.ruleless].every(
    (list) => list.length === 0,
  );

describe("compare", () => {
  test("passes on what the baseline holds", () => {
    const baseline = initialBaseline([directive()], [diagnostic()]);
    expect(passes(comparisonOf([directive()], [diagnostic()], baseline))).toBe(true);
  });

  test("fails on a new directive, even with a reason", () => {
    const comparison = comparisonOf([directive({ reason: "a test" })], [], NONE);
    expect(passes(comparison)).toBe(false);
    expect(comparison.past).toMatchObject([
      { kind: "line", file: "src/a.ts", rule: "typescript/no-explicit-any", found: 1, baseline: 0 },
    ]);
  });

  test("fails on a directive without reason the baseline does not hold, and says it gives none", () => {
    const comparison = comparisonOf([directive()], [], NONE);
    expect(passes(comparison)).toBe(false);
    expect(comparison.past).toMatchObject([{ file: "src/a.ts", kind: "line" }]);
  });

  test("holds a directive without reason the baseline accepts as debt", () => {
    const baseline = initialBaseline([directive()], []);
    expect(baseline).toMatchObject([{ reason: DEBT }]);
    expect(passes(comparisonOf([directive()], [], baseline))).toBe(true);
  });

  test("fails on a new diagnostic, a floating promise among them", () => {
    expect(comparisonOf([], [diagnostic()], NONE).past).toMatchObject([
      { kind: "diagnostic", rule: "typescript/no-floating-promises", found: 1, baseline: 0 },
    ]);
  });

  test("fails on an unused directive", () => {
    const unused = diagnostic({ rule: UNUSED_DIRECTIVE });
    const baseline = initialBaseline([directive()], []);
    const comparison = comparisonOf([directive()], [unused], baseline);
    expect(passes(comparison)).toBe(false);
    expect(comparison.past).toMatchObject([{ kind: "diagnostic", rule: UNUSED_DIRECTIVE }]);
  });

  test("fails on a stale entry", () => {
    const baseline = initialBaseline([directive()], [diagnostic()]);
    const comparison = comparisonOf([], [diagnostic()], baseline);
    expect(passes(comparison)).toBe(false);
    expect(comparison.stale).toMatchObject([
      { kind: "line", rule: "typescript/no-explicit-any", found: 0 },
    ]);
  });

  test("fails when a count goes up", () => {
    const baseline = initialBaseline([directive()], []);
    const comparison = comparisonOf([directive(), directive({ line: 30 })], [], baseline);
    expect(comparison.past).toMatchObject([{ found: 2, baseline: 1 }]);
  });

  test("holds a count that goes down as stale until it is pruned", () => {
    const baseline = initialBaseline([], [diagnostic(), diagnostic()]);
    const comparison = comparisonOf([], [diagnostic()], baseline);
    expect(comparison.past).toStrictEqual([]);
    expect(comparison.stale).toMatchObject([{ baseline: 2, found: 1 }]);
  });

  test("never reads the line", () => {
    const baseline = initialBaseline([directive({ line: 3 })], [diagnostic()]);
    expect(passes(comparisonOf([directive({ line: 300 })], [diagnostic()], baseline))).toBe(true);
  });

  test("tells a line directive from a whole-file one", () => {
    const baseline = initialBaseline([directive()], []);
    expect(passes(comparisonOf([directive({ kind: "file" })], [], baseline))).toBe(false);
  });

  test("fails on an entry with an empty reason", () => {
    const baseline: readonly Entry<OxlintKind>[] = [
      { kind: "line", file: "src/a.ts", rule: "typescript/no-explicit-any", count: 1, reason: " " },
    ];
    const comparison = comparisonOf([directive()], [], baseline);
    expect(comparison.unreasoned).toHaveLength(1);
    expect(passes(comparison)).toBe(false);
  });

  test("fails on a directive that names no rule, whatever the baseline holds", () => {
    const comparison = comparisonOf([directive({ rules: [], word: "eslint-disable" })], [], NONE);
    expect(comparison.ruleless).toHaveLength(1);
    expect(passes(comparison)).toBe(false);
  });
});

describe("the baseline file", () => {
  test("refuses an entry without a count, of another kind, or repeated", () => {
    const entry = { kind: "line" as const, file: "src/a.ts", rule: "r", count: 1, reason: DEBT };
    const written = holdline.write("oxlint-baseline", { entries: [entry] });
    const read = (from: string, to: string): unknown =>
      holdline.parse["oxlint-baseline"](written.replace(from, to));
    expect(read('"count": 1', '"count": 0')).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "entries[0].count" },
    });
    expect(read('"kind": "line"', '"kind": "range"')).toMatchObject({
      ok: false,
      failure: { kind: "invalid", path: "entries[0].kind" },
    });
    expect(repeatedKeys([entry, entry])).toStrictEqual([
      { file: "src/a.ts", rule: "r", kind: "line" },
    ]);
  });
});
