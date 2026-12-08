// The `check` use case, on plain inputs: the order of its refusals, each asking nothing after it,
// and the one answer it gives otherwise.
import { Effect } from "effect";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { check } from "./index.js";
import type { BaselineAtBase, Stdin } from "../baseline/index.js";
import type { Decision, FileComments } from "./index.js";

type CheckInputs = Parameters<typeof check>[0];
type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "listed" | "baselineText" | "baselineAtBase" | "comments";

/** The commit the base `main` resolves to in these tests. */
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

/** A project as the inputs answer it. */
interface Project {
  readonly stdin?: Stdin;
  readonly baseline: string | null;
  /** The baseline at the base `main`: the working one, committed there, unless given. */
  readonly atBase?: BaselineAtBase;
  readonly comments?: readonly FileComments[];
}

const diagnostic = (code = "eslint(no-console)"): unknown => ({
  filename: "src/a.ts",
  code,
  message: "m",
});

const report = (diagnostics: readonly unknown[] = [], files = 1): Stdin => ({
  kind: "text",
  text: JSON.stringify({ diagnostics, number_of_files: files }),
});

const entry = (rule: string, count: number, reason = "debt"): Entry => ({
  file: "src/a.ts",
  rule,
  kind: "diagnostic",
  count,
  reason,
});

const baselineOf = (...entries: readonly Entry[]): string =>
  holdline.write("oxlint-baseline", { entries });

/** The base `main` holding `text` as its baseline, or none. */
const committedWith = (text: string | null): BaselineAtBase =>
  text === null ? { kind: "missing", commit: COMMIT } : { kind: "text", commit: COMMIT, text };

/** `check` run on `project`, and what it asked. */
function run(project: Project): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const inputs: CheckInputs = {
    stdin: () => answer("stdin", project.stdin ?? report()),
    listed: () => answer("listed", { ok: true as const, files: ["src/a.ts"] }),
    baselineText: () => answer("baselineText", project.baseline),
    base: "main",
    baselineAtBase: () =>
      answer("baselineAtBase", project.atBase ?? committedWith(project.baseline)),
    renamesSince: () => Effect.succeed({ ok: true, renames: [] }),
    comments: () => answer("comments", project.comments ?? []),
  };
  return { ...Effect.runSync(check(inputs)), asked };
}

describe("check refuses, in order, asking nothing after a refusal", () => {
  test.each([
    { stdin: report([], 2), reason: "file-count", asked: ["stdin", "listed"] },
    { stdin: { kind: "terminal" as const }, reason: "stdin-terminal", asked: ["stdin"] },
  ])("$reason, before the baseline", ({ stdin, reason, asked }) => {
    expect(run({ stdin, baseline: null })).toMatchObject({
      answer: { refused: { reason } },
      write: null,
      asked,
    });
  });

  test.each([
    { baseline: null, reason: "no-baseline", names: "`holdline oxlint init`" },
    { baseline: "{oops", reason: "baseline-unreadable", names: "not-json" },
    {
      baseline: baselineOf(entry("no-console", 1), entry("no-console", 2)),
      reason: "duplicate-entries",
      names: "src/a.ts no-console diagnostic",
    },
  ])("$reason, before reading any comment", ({ baseline, reason, names }) => {
    const ran = run({ baseline });
    expect(ran).toMatchObject({
      answer: { command: "check", ok: false, refused: { reason } },
      write: null,
      asked: ["stdin", "listed", "baselineText"],
    });
    expect(ran).toHaveProperty("answer.refused.message", expect.stringContaining(names));
  });

  const WORKING = baselineOf(entry("no-console", 1));
  test.each([
    {
      name: "a base that names no commit",
      atBase: { kind: "unresolved" } as const,
      reason: "base-unresolved",
      names: ["`main`", "--base"],
    },
    {
      name: "an unreadable baseline at the base",
      atBase: { kind: "text", commit: COMMIT, text: "{oops" } as const,
      reason: "baseline-unreadable",
      names: ["oxlint-baseline.json at `main`", "not-json"],
    },
    {
      name: "a repeated entry at the base",
      atBase: {
        kind: "text",
        commit: COMMIT,
        text: baselineOf(entry("no-console", 1), entry("no-console", 2)),
      } as const,
      reason: "duplicate-entries",
      names: ["oxlint-baseline.json at `main`", "src/a.ts no-console diagnostic"],
    },
  ])("$name: $reason, before reading any comment", ({ atBase, reason, names }) => {
    const ran = run({ baseline: WORKING, atBase });
    expect(ran).toMatchObject({
      answer: { command: "check", ok: false, refused: { reason } },
      write: null,
      asked: ["stdin", "listed", "baselineText", "baselineAtBase"],
    });
    for (const name of names) {
      expect(ran).toHaveProperty("answer.refused.message", expect.stringContaining(name));
    }
  });
});

describe("check names its base", () => {
  test("on a passing answer, after reading the comments last", () => {
    const ran = run({ baseline: baselineOf() });
    expect(ran.answer).toMatchObject({ ok: true, base: { ref: "main", commit: COMMIT } });
    expect(ran.asked).toStrictEqual([
      "stdin",
      "listed",
      "baselineText",
      "baselineAtBase",
      "comments",
    ]);
  });

  test("on a failing answer", () => {
    const ran = run({ stdin: report([diagnostic()]), baseline: baselineOf() });
    expect(ran.answer).toMatchObject({ ok: false, base: { ref: "main", commit: COMMIT } });
  });

  test("a baseline missing at the base is an empty one", () => {
    const ran = run({
      baseline: baselineOf(),
      atBase: { kind: "missing", commit: COMMIT },
    });
    expect(ran.answer).toMatchObject({ ok: true, base: { ref: "main", commit: COMMIT } });
  });
});

describe("check compares", () => {
  test("two diagnostics against an entry of 2 pass, and a third is past", () => {
    const baseline = baselineOf(entry("no-console", 2));
    expect(run({ stdin: report([diagnostic(), diagnostic()]), baseline }).answer).toMatchObject({
      ok: true,
      past: [],
      baseline: { entries: 1, debt: 1 },
    });
    const third = report([diagnostic(), diagnostic(), diagnostic()]);
    expect(run({ stdin: third, baseline }).answer.past).toStrictEqual([
      { file: "src/a.ts", rule: "no-console", kind: "diagnostic", baseline: 2, found: 3 },
    ]);
  });

  test("lists every failure in one answer, and writes nothing", () => {
    const ran = run({
      stdin: report([diagnostic()]),
      baseline: baselineOf(entry("no-alert", 1, " ")),
      comments: [{ file: "src/a.ts", comments: [{ value: " eslint-disable", line: 14 }] }],
    });
    expect(ran.write).toBeNull();
    expect(ran.answer).toMatchObject({
      ok: false,
      past: [{ rule: "no-console", baseline: 0, found: 1 }],
      stale: [{ rule: "no-alert", baseline: 1, found: 0 }],
      unreasoned: [{ rule: "no-alert" }],
      ruleless: [{ file: "src/a.ts", line: 14, directive: "eslint-disable" }],
      baseline: { entries: 1, debt: 0 },
    });
  });

  test("answers the same whatever the order of the entries and the diagnostics", () => {
    const entries = [entry("no-alert", 1), entry("no-console", 1), entry("no-eval", 2, "")];
    const diagnostics = ["no-console", "no-console", "no-eval", "no-var"].map((rule) =>
      diagnostic(`eslint(${rule})`),
    );
    const answerFor = (some: readonly Entry[], found: readonly unknown[]): Decision["answer"] =>
      run({ stdin: report(found), baseline: baselineOf(...some) }).answer;
    const expected = answerFor(entries, diagnostics);
    const shuffled = <T>(items: readonly T[]): fc.Arbitrary<T[]> =>
      fc.shuffledSubarray([...items], { minLength: items.length });
    fc.assert(
      fc.property(shuffled(entries), shuffled(diagnostics), (some, found) => {
        expect(answerFor(some, found)).toStrictEqual(expected);
      }),
      { seed: 20_261_204 },
    );
  });
});

describe("check lists what grew since the base", () => {
  const base = baselineOf(entry("no-alert", 2), entry("no-eval", 1), entry("no-var", 1, "kept"));
  const runWith = (...working: readonly Entry[]): Decision["answer"] =>
    run({
      stdin: report([diagnostic("eslint(no-alert)")]),
      baseline: baselineOf(...working),
      atBase: committedWith(base),
    }).answer;

  test("a higher count, relabelled debt and a new entry, ordered, each with the base's count", () => {
    const answer = runWith(
      entry("no-var", 1, "kept"),
      entry("no-eval", 1, "kept on purpose"),
      entry("no-alert", 3),
      entry("no-await", 1),
    );
    expect(answer.ok).toBe(false);
    expect(answer.grown).toStrictEqual([
      {
        file: "src/a.ts",
        rule: "no-alert",
        kind: "diagnostic",
        growth: "higher-count",
        base: 2,
        count: 3,
      },
      {
        file: "src/a.ts",
        rule: "no-await",
        kind: "diagnostic",
        growth: "new-entry",
        base: 0,
        count: 1,
      },
      {
        file: "src/a.ts",
        rule: "no-eval",
        kind: "diagnostic",
        growth: "debt-relabelled",
        base: 1,
        count: 1,
      },
    ]);
  });

  test("a count raised and debt relabelled on one entry is listed twice, higher-count first", () => {
    const answer = runWith(entry("no-eval", 2, "kept"));
    expect(answer.grown?.map(({ growth }) => growth)).toStrictEqual([
      "higher-count",
      "debt-relabelled",
    ]);
  });

  test("lowering is free: a count lowered, an entry removed, a reason set to debt or reworded", () => {
    const answer = runWith(entry("no-alert", 1), entry("no-var", 1, "reworded"));
    expect(answer.grown).toStrictEqual([]);
    expect(answer.past).toStrictEqual([]);
  });

  test("a base without a baseline holds every entry as new", () => {
    const answer = run({
      baseline: baselineOf(entry("no-alert", 1)),
      atBase: committedWith(null),
    }).answer;
    expect(answer.grown).toMatchObject([
      { rule: "no-alert", growth: "new-entry", base: 0, count: 1 },
    ]);
    expect(answer.ok).toBe(false);
  });
});
