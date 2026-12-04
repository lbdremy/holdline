// phax's tests of its lint baseline (tests/unit/lintBaseline.test.ts at a5bbcf4), the cases about
// prune, ported to holdline. Each keeps phax's title and expectations; what moved is said here:
// - phax's `prune` reads directives and diagnostics and answers a baseline; holdline's reads their
//   found counts and answers the entries, beside what it lowered and dropped;
// - phax's `passes` is a `compare` with nothing past, stale or without a reason (these cases have
//   no ruleless directive);
// - "holds a count that goes down as stale until it is pruned" has its compare half in
//   phaxCompare.test.ts; its prune half is here.
// phax's runner (scripts/lint-baseline.ts) prunes the working copy and exits with the comparison.
// No case of phax's covers that; holdline's `prune` reads the base and exits 0 instead.
import { describe, expect, test } from "vitest";
import { compare, foundCounts, initialEntries, prune } from "../baseline/index.js";
import type { Entry } from "../baseline/index.js";
import type { Directive } from "./directives.logic.js";
import { occurrencesOf } from "./found.logic.js";
import type { OxlintKind } from "./found.logic.js";
import type { Diagnostic } from "./report.logic.js";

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

const countsOf = (
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
): ReturnType<typeof foundCounts<OxlintKind>> =>
  foundCounts(occurrencesOf(directives, diagnostics));

const initialBaseline = (
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
): readonly Entry<OxlintKind>[] => initialEntries(countsOf(directives, diagnostics));

const pruned = (
  baseline: readonly Entry<OxlintKind>[],
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
): readonly Entry<OxlintKind>[] => prune(countsOf(directives, diagnostics), baseline).entries;

const passes = (
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
  entries: readonly Entry<OxlintKind>[],
): boolean => {
  const { past, stale, unreasoned } = compare(countsOf(directives, diagnostics), entries);
  return [past, stale, unreasoned].every((list) => list.length === 0);
};

describe("compare", () => {
  test("holds a count that goes down as stale until it is pruned", () => {
    const baseline = initialBaseline([], [diagnostic(), diagnostic()]);
    const lowered = pruned(baseline, [], [diagnostic()]);
    expect(lowered).toMatchObject([{ count: 1 }]);
    expect(passes([], [diagnostic()], lowered)).toBe(true);
  });
});

describe("prune", () => {
  test("never adds an entry nor raises a count", () => {
    const baseline = initialBaseline([directive()], []);
    const more = [directive(), directive({ line: 30 }), directive({ file: "src/new.ts" })];
    const lowered = pruned(baseline, more, [diagnostic()]);
    expect(lowered).toStrictEqual(baseline);
    expect(passes(more, [diagnostic()], lowered)).toBe(false);
  });

  test("drops an entry nothing matches any more", () => {
    const baseline = initialBaseline([directive()], [diagnostic()]);
    expect(pruned(baseline, [], [diagnostic()])).toMatchObject([{ kind: "diagnostic" }]);
  });
});
