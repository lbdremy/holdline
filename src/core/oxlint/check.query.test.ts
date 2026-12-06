// The `check` use case, on plain inputs: the order of its refusals, each asking nothing after it,
// and the one answer it gives otherwise.
import { Effect } from "effect";
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { check } from "./index.js";
import type { Stdin } from "../baseline/index.js";
import type { Decision, FileComments } from "./index.js";

type CheckInputs = Parameters<typeof check>[0];
type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "listed" | "baselineText" | "comments";

/** A project as the inputs answer it. */
interface Project {
  readonly stdin?: Stdin;
  readonly baseline: string | null;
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
