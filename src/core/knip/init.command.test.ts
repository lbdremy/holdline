// The `init` use case, on plain inputs: the order of its refusals, each asking nothing after it,
// and the answer and the baseline's text when it writes one.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { Stdin } from "../baseline/index.js";
import { init } from "./index.js";
import type { Decision, InitInputs } from "./index.js";

/** What the inputs were asked, in order. */
type Asked = "stdin" | "baselineExists";

const reportOf = (
  findings: readonly (readonly [string, string, string])[],
  hints: readonly (readonly [string, string])[] = [],
): Stdin => ({
  kind: "text",
  text: holdline.write("knip-report", {
    reported: ["dependencies", "exports", "files"],
    findings: findings.map(([file, type, name]) => ({ file, type, name })),
    hints: hints.map(([type, identifier]) => ({ type, identifier })),
    hintsGiven: true,
    configLoadErrors: false,
  }),
});

/** `init` run with stdin holding `stdin`, the baseline existing or not, and what it asked. */
function run(stdin: Stdin, exists = false): Decision & { readonly asked: readonly Asked[] } {
  const asked: Asked[] = [];
  const answer = <T>(name: Asked, value: T): Effect.Effect<T> =>
    Effect.sync(() => {
      asked.push(name);
      return value;
    });
  const inputs: InitInputs = {
    reports: [],
    stdin: () => answer("stdin", stdin),
    reportFile: () => Effect.die(new Error("no file is named")),
    baselineExists: () => answer("baselineExists", exists),
  };
  return { ...Effect.runSync(init(inputs)), asked };
}

const FINDINGS = [
  ["src/b.ts", "exports", "unusedB"],
  ["package.json", "dependencies", "left-pad"],
  ["src/orphan.ts", "files", "src/orphan.ts"],
] as const;

describe("init refuses, in order, asking nothing after a refusal", () => {
  test("a report it cannot read, before the baseline", () => {
    expect(run({ kind: "terminal" }, true)).toMatchObject({
      answer: { command: "init", ok: false, refused: { reason: "stdin-terminal" }, hints: [] },
      write: null,
      asked: ["stdin"],
    });
  });

  test("reports whose runs gave no hint, before the hints and the baseline", () => {
    const unseen: Stdin = {
      kind: "text",
      text: holdline.write("knip-report", {
        reported: ["exports"],
        findings: [],
        hints: [],
        hintsGiven: false,
        configLoadErrors: false,
      }),
    };
    expect(run(unseen, true)).toMatchObject({
      answer: { command: "init", ok: false, refused: { reason: "hints-unseen" }, hints: [] },
      write: null,
      asked: ["stdin"],
    });
  });

  test("a configuration hint, listing every hint, before the baseline", () => {
    const hinted = reportOf(FINDINGS, [
      ["entry-empty", "src/nope.ts"],
      ["entry-redundant", "src/index.ts"],
    ]);
    expect(run(hinted, true)).toStrictEqual({
      answer: {
        tool: "knip",
        command: "init",
        ok: false,
        refused: {
          reason: "config-hints",
          message:
            "Knip gave a configuration hint, so it is not reading the project as configured; holdline writes no baseline from it.",
        },
        past: [],
        stale: [],
        unreasoned: [],
        hints: [
          { type: "entry-empty", identifier: "src/nope.ts" },
          { type: "entry-redundant", identifier: "src/index.ts" },
        ],
      },
      write: null,
      asked: ["stdin"],
    });
  });

  test("an existing baseline, naming prune", () => {
    expect(run(reportOf(FINDINGS), true)).toMatchObject({
      answer: {
        ok: false,
        refused: {
          reason: "baseline-exists",
          message:
            "knip-baseline.json exists; `init` writes it once. Run `holdline knip prune` to lower it.",
        },
      },
      write: null,
      asked: ["stdin", "baselineExists"],
    });
  });
});

describe("init without a baseline", () => {
  test("writes one debt entry per finding, ordered, and answers what it wrote", () => {
    const { answer, write } = run(reportOf(FINDINGS));
    expect(answer).toStrictEqual({
      tool: "knip",
      command: "init",
      ok: true,
      past: [],
      stale: [],
      unreasoned: [],
      hints: [],
      written: { file: "knip-baseline.json", entries: 3, debt: 3 },
    });
    expect(write).toBe(
      holdline.write("knip-baseline", {
        entries: [
          { file: "package.json", type: "dependencies", name: "left-pad", reason: "debt" },
          { file: "src/b.ts", type: "exports", name: "unusedB", reason: "debt" },
          { file: "src/orphan.ts", type: "files", name: "src/orphan.ts", reason: "debt" },
        ],
      }),
    );
  });

  test("writes an empty baseline from a report with no finding", () => {
    const { answer, write } = run(reportOf([]));
    expect(answer).toMatchObject({ ok: true, written: { entries: 0, debt: 0 } });
    expect(write).toBe(holdline.write("knip-baseline", { entries: [] }));
  });
});
