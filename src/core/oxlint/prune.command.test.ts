// The `prune` use case, on plain inputs: the order of its refusals, each asking nothing after it
// and writing nothing, and the baseline it writes otherwise.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { prune } from "./index.js";
import type { BaselineAtBase, Stdin } from "../baseline/index.js";
import type { Decision } from "./index.js";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "listed" | "baselineAtBase" | "baselineAtHead" | "comments";

/** A project as the inputs answer it. */
interface Project {
  readonly stdin?: Stdin;
  readonly committed: BaselineAtBase;
  /** The baseline at HEAD: the base's unless given. */
  readonly head?: BaselineAtBase;
}

const diagnostic = (code: string): unknown => ({ filename: "src/a.ts", code, message: "m" });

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

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const committed = (text: string): BaselineAtBase => ({ kind: "text", commit: COMMIT, text });

/** `prune` run on `project` from the base `main`, and what it asked. */
function run(project: Project): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const decision = Effect.runSync(
    prune({
      base: "main",
      stdin: () => answer("stdin", project.stdin ?? report()),
      listed: () => answer("listed", { ok: true as const, files: ["src/a.ts"] }),
      baselineAtBase: () => answer("baselineAtBase", project.committed),
      baselineAtHead: () => answer("baselineAtHead", project.head ?? project.committed),
      comments: () =>
        answer("comments", [
          { file: "src/a.ts", comments: [{ value: " eslint-disable", line: 1 }] },
        ]),
    }),
  );
  return { ...decision, asked };
}

describe("prune refuses, in order, writing nothing and asking nothing after a refusal", () => {
  test.each([
    { stdin: report([], 2), reason: "file-count", asked: ["stdin", "listed"] },
    { stdin: { kind: "text" as const, text: "" }, reason: "stdin-empty", asked: ["stdin"] },
  ])("$reason, before the base", ({ stdin, reason, asked }) => {
    expect(run({ stdin, committed: { kind: "unresolved" } })).toMatchObject({
      answer: { command: "prune", ok: false, refused: { reason } },
      write: null,
      asked,
    });
  });

  test.each([
    {
      at: { kind: "unresolved" as const },
      reason: "base-unresolved",
      names: ["`main`", "`holdline oxlint init`"],
    },
    {
      at: { kind: "missing" as const, commit: COMMIT },
      reason: "no-baseline",
      names: ["oxlint-baseline.json", "`main`", "`holdline oxlint init`"],
    },
    {
      at: committed("{oops"),
      reason: "baseline-unreadable",
      names: ["oxlint-baseline.json at `main`", "not-json"],
    },
    {
      at: committed(baselineOf(entry("no-console", 1), entry("no-console", 2))),
      reason: "duplicate-entries",
      names: ["src/a.ts no-console diagnostic"],
    },
  ])("$reason, before reading any comment", ({ at, reason, names }) => {
    const ran = run({ committed: at, head: committed(baselineOf()) });
    expect(ran).toMatchObject({
      answer: { command: "prune", ok: false, refused: { reason } },
      write: null,
      asked: ["stdin", "listed", "baselineAtBase"],
    });
    for (const name of names) {
      expect(ran).toHaveProperty("answer.refused.message", expect.stringContaining(name));
    }
  });
});

describe("prune refuses a HEAD it cannot cap the result with, after the base", () => {
  test.each([
    {
      head: { kind: "missing" as const, commit: COMMIT },
      reason: "no-baseline",
      names: ["oxlint-baseline.json committed at `HEAD`", "caps", "`main`"],
    },
    {
      head: { kind: "unresolved" as const },
      reason: "no-baseline",
      names: ["oxlint-baseline.json committed at `HEAD`", "caps", "`main`"],
    },
    {
      head: committed("{oops"),
      reason: "baseline-unreadable",
      names: ["oxlint-baseline.json at `HEAD`", "not-json"],
    },
    {
      head: committed(baselineOf(entry("no-console", 1), entry("no-console", 2))),
      reason: "duplicate-entries",
      names: ["oxlint-baseline.json at `HEAD`", "src/a.ts no-console diagnostic"],
    },
  ])("$reason at HEAD, before reading any comment", ({ head, reason, names }) => {
    const ran = run({ committed: committed(baselineOf(entry("no-console", 1))), head });
    expect(ran).toMatchObject({
      answer: { command: "prune", ok: false, refused: { reason } },
      write: null,
      asked: ["stdin", "listed", "baselineAtBase", "baselineAtHead"],
    });
    for (const name of names) {
      expect(ran).toHaveProperty("answer.refused.message", expect.stringContaining(name));
    }
  });
});

describe("prune lowers", () => {
  test("writes the base's entries lowered, and reports nothing past or ruleless", () => {
    const base = baselineOf(entry("no-alert", 2), entry("no-console", 3, "why"));
    const ran = run({
      stdin: report([diagnostic("eslint(no-console)"), diagnostic("eslint(no-var)")]),
      committed: committed(base),
    });
    expect(ran.write).toBe(baselineOf(entry("no-console", 1, "why")));
    const key = { file: "src/a.ts", kind: "diagnostic" };
    expect(ran.answer).toStrictEqual({
      tool: "oxlint",
      command: "prune",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      ruleless: [],
      baseline: { entries: 2, debt: 1 },
      pruned: {
        base: "main",
        lowered: [{ ...key, rule: "no-console", baseline: 3, found: 1 }],
        dropped: [{ ...key, rule: "no-alert", baseline: 2, found: 0 }],
      },
    });
  });

  test("writes the base's entries as they are when nothing is stale", () => {
    const base = baselineOf(entry("no-console", 1, " "));
    const ran = run({
      stdin: report([diagnostic("eslint(no-console)")]),
      committed: committed(base),
    });
    expect(ran.write).toBe(base);
    expect(ran.answer).toMatchObject({ ok: true, pruned: { lowered: [], dropped: [] } });
  });

  test("caps each entry by HEAD's count, and keeps dropped what HEAD no longer has", () => {
    const base = baselineOf(
      entry("no-alert", 1, "kept"),
      entry("no-console", 3, "why"),
      entry("no-debugger", 2),
    );
    const head = baselineOf(entry("no-console", 2, "why"), entry("no-var", 4));
    const ran = run({
      stdin: report(
        ["no-alert", "no-console", "no-console", "no-console", "no-debugger", "no-var"].map(
          (rule) => diagnostic(`eslint(${rule})`),
        ),
      ),
      committed: committed(base),
      head: committed(head),
    });
    expect(ran.write).toBe(baselineOf(entry("no-console", 2, "why")));
    const key = { file: "src/a.ts", kind: "diagnostic" };
    expect(ran.answer).toMatchObject({
      ok: true,
      baseline: { entries: 3, debt: 1 },
      pruned: {
        base: "main",
        lowered: [{ ...key, rule: "no-console", baseline: 3, found: 2 }],
        dropped: [
          { ...key, rule: "no-alert", baseline: 1, found: 0 },
          { ...key, rule: "no-debugger", baseline: 2, found: 0 },
        ],
      },
    });
    expect(ran.asked).toStrictEqual([
      "stdin",
      "listed",
      "baselineAtBase",
      "baselineAtHead",
      "comments",
    ]);
  });
});
