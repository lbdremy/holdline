// Oxlint's report as stdin carries it: every input that is no report is refused with its own reason,
// never read as zero findings; a report is read into its diagnostics' file and rule.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { readReport } from "./report.logic.js";
import type { Stdin } from "../baseline/index.js";

const text = (piped: string): Stdin => ({ kind: "text", text: piped });

const RECORDED = readFileSync(
  path.join(import.meta.dirname, "../../contracts/testing/oxlintReports/1.95.0.json"),
  "utf8",
);

describe("readReport refuses what is no report", () => {
  test.each([
    { input: "a terminal", stdin: { kind: "terminal" } as const, reason: "stdin-terminal" },
    { input: "an empty text", stdin: text(""), reason: "stdin-empty" },
    { input: "white space", stdin: text(" \n\t"), reason: "stdin-empty" },
    { input: "{oops", stdin: text("{oops"), reason: "not-json" },
    { input: "Oxlint's own error", stdin: text("Failed to find tsgolint"), reason: "not-json" },
    { input: "Knip-like JSON", stdin: text('{"files":[]}'), reason: "not-oxlint-report" },
    { input: "a JSON array", stdin: text("[]"), reason: "not-oxlint-report" },
    { input: "a JSON number", stdin: text("3"), reason: "not-oxlint-report" },
    { input: "null", stdin: text("null"), reason: "not-oxlint-report" },
    {
      input: "a report without its number of files",
      stdin: text('{"diagnostics":[]}'),
      reason: "report-invalid",
    },
    {
      input: "a report without its diagnostics",
      stdin: text('{"number_of_files":2}'),
      reason: "report-invalid",
    },
  ])("$input, as $reason", ({ stdin, reason }) => {
    expect(readReport(stdin, "check")).toMatchObject({ ok: false, refusal: { reason } });
  });

  test("names the command to pipe the report into", () => {
    expect(readReport(text(""), "prune")).toStrictEqual({
      ok: false,
      refusal: {
        reason: "stdin-empty",
        message: "no Oxlint report on stdin: pipe `oxlint -f json .` into `holdline oxlint prune`",
      },
    });
  });

  test.each([
    {
      moved: "number_of_files renamed files_count",
      report: RECORDED.replace('"number_of_files"', '"files_count"'),
      path: "`number_of_files`",
    },
    {
      moved: "a first diagnostic whose filename is a number",
      report: RECORDED.replace('"filename": "a.ts"', '"filename": 7'),
      path: "`diagnostics[0].filename`",
    },
  ])("names the path of $moved and the Oxlint versions accepted", ({ report, path: at }) => {
    const read = readReport(text(report), "init");
    expect(read).toMatchObject({ ok: false, refusal: { reason: "report-invalid" } });
    expect(read).toHaveProperty("refusal.message", expect.stringContaining(at));
    expect(read).toHaveProperty(
      "refusal.message",
      expect.stringContaining("holdline reads the report of Oxlint 1.93.0 to 1.96.0."),
    );
  });
});

describe("readReport's sentence for a moved field", () => {
  test("names the field, what holdline reads there and the releases it reads", () => {
    const report = RECORDED.replace('"number_of_files"', '"files_count"');
    expect(readReport(text(report), "check")).toHaveProperty(
      "refusal.message",
      "Oxlint's report does not hold `number_of_files` as holdline reads it: expected a value, and the key is missing. holdline reads the report of Oxlint 1.93.0 to 1.96.0.",
    );
  });
});

describe("readReport reads a report", () => {
  test("into its diagnostics' file and rule, and its number of files", () => {
    expect(readReport(text(RECORDED), "check")).toStrictEqual({
      ok: true,
      report: {
        diagnostics: [
          { file: "a.ts", rule: "no-debugger" },
          { file: "b.ts", rule: "use-isnan" },
        ],
        numberOfFiles: 2,
      },
    });
  });

  test("whatever the diagnostics' severity, and with no diagnostic", () => {
    const report = JSON.stringify({
      diagnostics: [
        { filename: "a.ts", code: "eslint(no-console)", severity: "warning", message: "m" },
        { filename: "a.ts", code: "eslint(no-console)", severity: "error", message: "m" },
        { filename: "a.ts", code: "eslint(no-console)", severity: "advice", message: "m" },
      ],
      number_of_files: 1,
    });
    expect(readReport(text(report), "check")).toMatchObject({
      ok: true,
      report: { diagnostics: { length: 3 } },
    });
    expect(readReport(text('{"diagnostics":[],"number_of_files":0}'), "init")).toStrictEqual({
      ok: true,
      report: { diagnostics: [], numberOfFiles: 0 },
    });
  });
});

/** The one diagnostic `readReport` reads from a report holding `diagnostic`. */
const readOne = (diagnostic: Readonly<Record<string, unknown>>): unknown =>
  readReport(text(JSON.stringify({ diagnostics: [diagnostic], number_of_files: 1 })), "check");

describe("a diagnostic's rule", () => {
  test.each([
    { code: "eslint(no-console)", rule: "no-console" },
    { code: "typescript(no-explicit-any)", rule: "typescript/no-explicit-any" },
    { code: "unicorn(no-null)", rule: "unicorn/no-null" },
    { code: "@scope/plugin(a-rule)", rule: "@scope/plugin/a-rule" },
    { code: "a-code-without-plugin", rule: "a-code-without-plugin" },
  ])("spells $code as $rule", ({ code, rule }) => {
    expect(readOne({ filename: "a.ts", code, message: "m" })).toHaveProperty("report.diagnostics", [
      { file: "a.ts", rule },
    ]);
  });

  test.each([
    { message: "Unused oxlint-disable directive (no problems were reported).", code: undefined },
    { message: "Unused eslint-disable directive", code: "" },
  ])("is the unused directive for $message without a code", ({ message, code }) => {
    expect(readOne({ filename: "a.ts", code, message })).toHaveProperty("report.diagnostics", [
      { file: "a.ts", rule: "unused-disable-directive" },
    ]);
  });

  test("is no rule for any other diagnostic without a code", () => {
    expect(readOne({ filename: "a.ts", message: "Something else" })).toHaveProperty(
      "report.diagnostics",
      [{ file: "a.ts", rule: "(no rule)" }],
    );
  });
});

describe("a diagnostic's file", () => {
  test.each([
    { filename: "src/a.ts", file: "src/a.ts" },
    { filename: "./src/a.ts", file: "src/a.ts" },
    { filename: String.raw`src\cli\a.ts`, file: "src/cli/a.ts" },
  ])("reads $filename as $file", ({ filename, file }) => {
    expect(readOne({ filename, code: "eslint(no-console)", message: "m" })).toHaveProperty(
      "report.diagnostics",
      [{ file, rule: "no-console" }],
    );
  });
});
