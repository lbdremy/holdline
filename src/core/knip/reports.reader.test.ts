// The reports a Knip command reads, through fake ports that record each read: stdin only with no
// `--report` or with `--report -`, at most once, and the files in the order given, every report
// read before any is merged, the first refusal ending the reads.
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { holdline } from "../../contracts/holdline.js";
import type { Stdin } from "../baseline/index.js";
import type { ReportFile, ReportsInputs } from "./index.js";
import { readReports } from "./reports.reader.js";

/** What `readReports` answers. */
type ReportsRead = Effect.Success<ReturnType<typeof readReports>>;

const report = (findings: readonly string[], hints: readonly string[] = []): string =>
  holdline.write("knip-report", {
    reported: ["exports"],
    findings: findings.map((name) => ({ file: "src/b.ts", type: "exports", name })),
    hints: hints.map((identifier) => ({ type: "entry-empty", identifier })),
    hintsGiven: true,
    configLoadErrors: false,
  });

/** The reads of a call naming `reports`, stdin holding `stdin` and the files `files`. */
function run(
  reports: readonly string[],
  given: {
    readonly stdin?: Stdin;
    readonly files?: Readonly<Record<string, ReportFile>>;
  } = {},
): { readonly read: ReportsRead; readonly asked: readonly string[] } {
  const asked: string[] = [];
  const inputs: ReportsInputs = {
    reports,
    stdin: () =>
      Effect.sync(() => {
        asked.push("stdin");
        return given.stdin ?? { kind: "text", text: report(["fromStdin"]) };
      }),
    reportFile: (file) =>
      Effect.sync(() => {
        asked.push(file);
        return given.files?.[file] ?? { kind: "missing" };
      }),
  };
  return { read: Effect.runSync(readReports(inputs, "init")), asked };
}

const FILES: Readonly<Record<string, ReportFile>> = {
  "a.json": { kind: "text", text: report(["shared", "onlyA"], ["src/nope.ts"]) },
  "b.json": { kind: "text", text: report(["shared", "onlyB"], ["src/nope.ts"]) },
};

describe("readReports", () => {
  test("with no --report, reads stdin alone", () => {
    const { read, asked } = run([], { files: FILES });
    expect(asked).toStrictEqual(["stdin"]);
    expect(read).toMatchObject({ ok: true, report: { findings: [{ name: "fromStdin" }] } });
  });

  test("with files alone, never reads stdin, and reads them in the order given", () => {
    expect(run(["b.json", "a.json"], { files: FILES }).asked).toStrictEqual(["b.json", "a.json"]);
  });

  test("reads stdin where --report - stands among the files", () => {
    expect(run(["b.json", "-", "a.json"], { files: FILES }).asked).toStrictEqual([
      "b.json",
      "stdin",
      "a.json",
    ]);
  });

  test("reads stdin at most once, even named twice", () => {
    expect(run(["-", "a.json", "-"], { files: FILES }).asked).toStrictEqual(["stdin", "a.json"]);
  });

  test("merges the reports: each finding and hint once", () => {
    const { read } = run(["a.json", "-", "b.json"], { files: FILES });
    expect(read).toStrictEqual({
      ok: true,
      report: {
        reported: ["exports"],
        findings: ["fromStdin", "onlyA", "onlyB", "shared"].map((name) => ({
          file: "src/b.ts",
          type: "exports",
          name,
        })),
        hints: [{ type: "entry-empty", identifier: "src/nope.ts" }],
        hintsGiven: true,
        configLoadErrors: false,
      },
    });
  });

  test("refuses reports none of whose runs gave Knip's hints, after reading them all", () => {
    const unseen = (name: string): ReportFile => ({
      kind: "text",
      text: holdline.write("knip-report", {
        reported: ["exports"],
        findings: [{ file: "src/b.ts", type: "exports", name }],
        hints: [],
        hintsGiven: false,
        configLoadErrors: false,
      }),
    });
    const files = { "a.json": unseen("onlyA"), "b.json": unseen("onlyB") };
    const { read, asked } = run(["a.json", "b.json"], { files });
    expect(asked).toStrictEqual(["a.json", "b.json"]);
    expect(read).toStrictEqual({
      ok: false,
      refusal: {
        reason: "hints-unseen",
        message:
          "no report given had Knip's configuration hints: Knip gives none in a `--production` run or with `--no-config-hints`, so a hint would pass unseen. Give the default run's report with `--report`: run `knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json`, then `holdline knip init --report reports/knip-default.json --report -`.",
      },
    });
    const withDefault = run(["a.json", "-"], { files });
    expect(withDefault.read).toMatchObject({
      ok: true,
      report: { hintsGiven: true, configLoadErrors: false },
    });
  });

  test("refuses the first report it cannot read, naming it, and reads nothing after it", () => {
    const files = { ...FILES, "broken.json": { kind: "text" as const, text: "{oops" } };
    const { read, asked } = run(["a.json", "broken.json", "-", "missing.json"], { files });
    expect(asked).toStrictEqual(["a.json", "broken.json"]);
    expect(read).toMatchObject({ ok: false, refusal: { reason: "not-json" } });
    expect(JSON.stringify(read)).toContain('"message":"broken.json is not JSON');
  });

  test("refuses a terminal on stdin after the files before it are read", () => {
    const { read, asked } = run(["a.json", "-"], { files: FILES, stdin: { kind: "terminal" } });
    expect(asked).toStrictEqual(["a.json", "stdin"]);
    expect(read).toMatchObject({ ok: false, refusal: { reason: "stdin-terminal" } });
  });
});
