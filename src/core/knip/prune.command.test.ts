// The `prune` use case, on plain inputs: the order of its refusals, each asking nothing after it
// and writing nothing, and the baseline it writes otherwise.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { BaselineAtBase } from "../baseline/index.js";
import { prune } from "./index.js";
import type { Decision } from "./index.js";

type Asked = "stdin" | "baselineAtBase" | "baselineAtHead";

const report = (
  findings: readonly (readonly [string, string, string])[],
  hints: readonly (readonly [string, string])[] = [],
  reported = ["exports", "files"],
): string =>
  holdline.write("knip-report", {
    reported,
    findings: findings.map(([file, type, name]) => ({ file, type, name })),
    hints: hints.map(([type, identifier]) => ({ type, identifier })),
    hintsGiven: true,
    configLoadErrors: false,
  });

const baseline = (entries: readonly (readonly [string, string, string, string])[]): string =>
  holdline.write("knip-baseline", {
    entries: entries.map(([file, type, name, reason]) => ({ file, type, name, reason })),
  });

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const committed = (text: string): BaselineAtBase => ({ kind: "text", commit: COMMIT, text });

const HELD = baseline([
  ["a.ts", "exports", "x", "why"],
  ["b.ts", "exports", "y", "debt"],
]);

interface Project {
  readonly stdin?: string;
  readonly base: BaselineAtBase;
  readonly head?: BaselineAtBase;
}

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
      reports: [],
      stdin: () => answer("stdin", { kind: "text", text: project.stdin ?? report([]) } as const),
      reportFile: () => Effect.die(new Error("no file is named")),
      baselineAtBase: () => answer("baselineAtBase", project.base),
      baselineAtHead: () => answer("baselineAtHead", project.head ?? project.base),
    }),
  );
  return { ...decision, asked };
}

describe("prune refuses, in order, writing nothing and asking nothing after a refusal", () => {
  test("a report it cannot read, before the base", () => {
    expect(run({ stdin: "{oops", base: committed(HELD) })).toMatchObject({
      answer: { command: "prune", ok: false, refused: { reason: "not-json" } },
      write: null,
      asked: ["stdin"],
    });
  });

  test("reports whose runs gave no hint, before the hints and the base", () => {
    const unseen = report([]).replace('"hintsGiven": true', '"hintsGiven": false');
    expect(run({ stdin: unseen, base: committed(HELD) })).toMatchObject({
      answer: { command: "prune", ok: false, refused: { reason: "hints-unseen" }, hints: [] },
      write: null,
      asked: ["stdin"],
    });
  });

  test("a hint, listing it, before the base", () => {
    expect(
      run({ stdin: report([], [["entry-empty", "src/nope.ts"]]), base: committed(HELD) }),
    ).toMatchObject({
      answer: {
        refused: { reason: "config-hints" },
        hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
      },
      write: null,
      asked: ["stdin"],
    });
  });

  test.each([
    { base: { kind: "unresolved" as const }, reason: "base-unresolved" },
    { base: { kind: "missing" as const, commit: COMMIT }, reason: "no-baseline" },
  ])("a base that is $reason, before HEAD", ({ base, reason }) => {
    const decision = run({ base });
    expect(decision).toMatchObject({
      answer: { refused: { reason } },
      write: null,
      asked: ["stdin", "baselineAtBase"],
    });
    expect(decision.answer.refused?.message).toContain("holdline knip init");
  });

  test("a base baseline it cannot read, before HEAD", () => {
    expect(run({ base: committed("{oops") })).toMatchObject({
      answer: { refused: { reason: "baseline-unreadable" } },
      asked: ["stdin", "baselineAtBase"],
    });
  });

  test("a base baseline with an entry twice", () => {
    const twice = baseline([
      ["a.ts", "exports", "x", "debt"],
      ["a.ts", "exports", "x", "other"],
    ]);
    expect(run({ base: committed(twice) })).toMatchObject({
      answer: { refused: { reason: "duplicate-entries" } },
    });
  });

  test("no baseline at HEAD, then one it cannot read", () => {
    expect(run({ base: committed(HELD), head: { kind: "missing", commit: COMMIT } })).toMatchObject(
      {
        answer: { refused: { reason: "no-baseline" } },
        write: null,
        asked: ["stdin", "baselineAtBase", "baselineAtHead"],
      },
    );
    expect(run({ base: committed(HELD), head: committed("{oops") })).toMatchObject({
      answer: { refused: { reason: "baseline-unreadable" } },
      write: null,
    });
  });

  test("an entry of a type no report reports", () => {
    const decision = run({
      base: committed(baseline([["package.json", "devDependencies", "vitest", "debt"]])),
    });
    expect(decision).toMatchObject({
      answer: { refused: { reason: "uncovered-type" } },
      write: null,
    });
  });

  test("not an entry of an unreported type that HEAD no longer holds", () => {
    const base = baseline([["package.json", "devDependencies", "vitest", "debt"]]);
    expect(run({ base: committed(base), head: committed(baseline([])) })).toMatchObject({
      answer: { ok: true },
      write: baseline([]),
    });
  });
});

describe("prune answers", () => {
  test("the entries kept, the stale one dropped with its reason, past and stale empty", () => {
    const decision = run({
      stdin: report([
        ["a.ts", "exports", "x"],
        ["new.ts", "exports", "n"],
      ]),
      base: committed(HELD),
    });
    expect(decision.answer).toMatchObject({
      command: "prune",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      hints: [],
      baseline: { entries: 2, debt: 1 },
      pruned: { base: "main", dropped: [{ file: "b.ts", name: "y", reason: "debt" }] },
    });
    expect(decision.write).toBe(baseline([["a.ts", "exports", "x", "why"]]));
  });
});
