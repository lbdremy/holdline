// The `check` use case, on plain inputs: the order of its refusals, each asking nothing after it,
// and the one answer it gives otherwise, writing nothing.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import { check } from "./index.js";
import type { CheckInputs, Decision } from "./index.js";

type Asked = "stdin" | "baselineText";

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

function run(
  stdin: string,
  baselineText: string | null,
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
  };
  return { ...Effect.runSync(check(inputs)), asked };
}

describe("check", () => {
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
      "knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json",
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
    });
  });

  test("passes with the baseline's counts and writes nothing", () => {
    expect(
      run(report([["a.ts", "exports", "x"]]), baseline([["a.ts", "exports", "x", "debt"]])),
    ).toMatchObject({
      answer: { ok: true, baseline: { entries: 1, debt: 1 } },
      write: null,
    });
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
