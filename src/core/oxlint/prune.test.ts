// The `prune` use case, on plain inputs: the order of its refusals, each asking nothing after it
// and writing nothing, and the baseline it writes otherwise.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { prune } from "./index.js";
import type { BaselineAtBase, Decision, Stdin } from "./index.js";

type Entry = Parameters<typeof holdline.write<"oxlint-baseline">>[1]["entries"][number];

/** What the inputs were asked, in order. */
type Asked = "stdin" | "listed" | "baselineAtBase" | "comments";

/** A project as the inputs answer it. */
interface Project {
  readonly stdin?: Stdin;
  readonly committed: BaselineAtBase;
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

const committed = (text: string): BaselineAtBase => ({ kind: "text", text });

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
      at: { kind: "missing" as const },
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
    const ran = run({ committed: at });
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
});
