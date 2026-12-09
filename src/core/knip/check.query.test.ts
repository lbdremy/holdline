// The `check` use case, on plain inputs: the order of its refusals, each asking nothing after it,
// and the one answer it gives otherwise, writing nothing.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { BaselineAtBase, NoGit } from "../baseline/index.js";
import { check } from "./index.js";
import type { CheckInputs, Decision } from "./index.js";

type Asked = "stdin" | "baselineText" | "baselineAtBase";

/** The commit the base `main` resolves to in these tests. */
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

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

/** `check` on the report `stdin` against the baseline text `baselineText`, with `atBase` the
 *  baseline at the base `main`: none at that commit unless given; or, given why git does not
 *  answer, no base at all. */
function run(
  stdin: string,
  baselineText: string | null,
  atBase?: BaselineAtBase | NoGit,
): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const inputs: CheckInputs = {
    reports: [],
    stdin: () =>
      Effect.sync(() => {
        asked.push("stdin");
        return { kind: "text", text: stdin } as const;
      }),
    reportFile: () => Effect.die(new Error("no file is named")),
    baselineText: () =>
      Effect.sync(() => {
        asked.push("baselineText");
        return baselineText;
      }),
    base: typeof atBase === "string" ? { none: atBase } : "main",
    renamesSince: () => Effect.succeed({ ok: true, renames: [] }),
    baselineAtBase: () =>
      Effect.sync(() => {
        asked.push("baselineAtBase");
        if (atBase !== undefined && typeof atBase !== "string") {
          return atBase;
        }
        return baselineText === null
          ? { kind: "missing", commit: COMMIT }
          : { kind: "text", commit: COMMIT, text: baselineText };
      }),
  };
  return { ...Effect.runSync(check(inputs)), asked };
}

describe("check", () => {
  test("compares with no base, and says why, when the call names none without git", () => {
    const decision = run(report([["src/a.ts", "exports", "a"]]), baseline([]), "not-a-repository");
    expect(decision).toMatchObject({
      answer: { ok: false, noBase: "not-a-repository", past: [{ name: "a" }] },
      asked: ["stdin", "baselineText"],
    });
    expect(Object.keys(decision.answer)).not.toContain("base");
    expect(Object.keys(decision.answer)).not.toContain("grown");
  });

  test("refuses a report it cannot read before asking for the baseline", () => {
    expect(run("{oops", null)).toMatchObject({
      answer: { ok: false, refused: { reason: "not-json" } },
      write: null,
      asked: ["stdin"],
    });
  });

  test("refuses reports whose runs gave no hint, before asking for the baseline", () => {
    const unseen = report([]).replace('"hintsGiven": true', '"hintsGiven": false');
    const decision = run(unseen, null);
    expect(decision).toMatchObject({
      answer: { ok: false, refused: { reason: "hints-unseen" } },
      write: null,
      asked: ["stdin"],
    });
    expect(decision.answer.refused?.message).toContain(
      "knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json",
    );
  });

  test("refuses a missing baseline, naming init", () => {
    const decision = run(report([]), null);
    expect(decision).toMatchObject({
      answer: { refused: { reason: "no-baseline" } },
      asked: ["stdin", "baselineText"],
    });
    expect(decision.answer.refused?.message).toContain("holdline knip init");
  });

  test("refuses an entry of a type no report reports", () => {
    expect(
      run(report([]), baseline([["package.json", "devDependencies", "vitest", "debt"]])),
    ).toMatchObject({
      answer: { refused: { reason: "uncovered-type" } },
      asked: ["stdin", "baselineText"],
    });
  });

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
      names: ["knip-baseline.json at `main`", "not-json"],
    },
    {
      name: "a repeated entry at the base",
      atBase: {
        kind: "text",
        commit: COMMIT,
        text: baseline([
          ["a.ts", "exports", "x", "debt"],
          ["a.ts", "exports", "x", "other"],
        ]),
      } as const,
      reason: "duplicate-entries",
      names: ["knip-baseline.json at `main`", "a.ts exports x"],
    },
  ])("refuses $name, after every other refusal", ({ atBase, reason, names }) => {
    const decision = run(report([]), baseline([]), atBase);
    expect(decision).toMatchObject({
      answer: { ok: false, refused: { reason } },
      write: null,
      asked: ["stdin", "baselineText", "baselineAtBase"],
    });
    for (const name of names) {
      expect(decision.answer.refused?.message).toContain(name);
    }
  });

  test("passes with the baseline's counts, naming its base, and writes nothing", () => {
    expect(
      run(report([["a.ts", "exports", "x"]]), baseline([["a.ts", "exports", "x", "debt"]])),
    ).toMatchObject({
      answer: {
        ok: true,
        baseline: { entries: 1, debt: 1 },
        base: { ref: "main", commit: COMMIT },
      },
      write: null,
      asked: ["stdin", "baselineText", "baselineAtBase"],
    });
  });

  test("names its base on a failing answer", () => {
    expect(run(report([["a.ts", "exports", "x"]]), baseline([]))).toMatchObject({
      answer: { ok: false, base: { ref: "main", commit: COMMIT } },
    });
  });

  test("lists a new entry and relabelled debt as grown, a missing file at the base being empty", () => {
    const now = baseline([
      ["a.ts", "exports", "old", "kept"],
      ["b.ts", "exports", "new", "debt"],
    ]);
    const reported = report([
      ["a.ts", "exports", "old"],
      ["b.ts", "exports", "new"],
    ]);
    const atBase = {
      kind: "text",
      commit: COMMIT,
      text: baseline([["a.ts", "exports", "old", "debt"]]),
    } as const;
    expect(run(reported, now, atBase).answer).toMatchObject({
      ok: false,
      grown: [
        { file: "a.ts", name: "old", growth: "debt-relabelled" },
        { file: "b.ts", name: "new", growth: "new-entry" },
      ],
    });
    expect(run(reported, now).answer.grown).toStrictEqual([]);
    expect(
      run(reported, now, { kind: "missing", commit: COMMIT }).answer.grown?.map(
        ({ growth }) => growth,
      ),
    ).toStrictEqual(["new-entry", "new-entry"]);
  });

  test("never fails on lowering", () => {
    const atBase = {
      kind: "text",
      commit: COMMIT,
      text: baseline([
        ["a.ts", "exports", "x", "kept"],
        ["b.ts", "exports", "y", "debt"],
      ]),
    } as const;
    expect(
      run(report([["a.ts", "exports", "x"]]), baseline([["a.ts", "exports", "x", "debt"]]), atBase)
        .answer,
    ).toMatchObject({ ok: true, grown: [] });
  });

  test("fails on a hint whatever the baseline holds", () => {
    expect(run(report([], [["entry-empty", "src/nope.ts"]]), baseline([]))).toMatchObject({
      answer: { ok: false, hints: [{ type: "entry-empty", identifier: "src/nope.ts" }] },
      write: null,
    });
  });

  test("lists past, stale and unreasoned together", () => {
    const decision = run(
      report([["new.ts", "exports", "n"]]),
      baseline([
        ["gone.ts", "exports", "g", "debt"],
        ["blank.ts", "files", "blank.ts", " "],
      ]),
    );
    expect(decision.answer).toMatchObject({
      past: [{ file: "new.ts" }],
      stale: [{ file: "blank.ts" }, { file: "gone.ts" }],
      unreasoned: [{ file: "blank.ts" }],
    });
  });
});
