// phax's tests of its lint baseline (tests/unit/lintBaseline.test.ts at a5bbcf4), the cases about
// reading directives, reading diagnostics and the initial baseline, ported to holdline. Each keeps
// phax's title and expectations; what moved is said beside it:
// - a directive carries its directive word (`word`) where phax kept the comment's text, and the
//   parser gives each comment its line where phax counted it from the comment's offset;
//   `parseDirective` reads one comment through `directivesOf` (testing/parseDirective.ts);
// - a diagnostic is its file and rule: holdline never reads its line or message;
// - Oxlint's report comes from stdin, read by `readReport`, where phax parsed a spawned Oxlint's;
// - the initial baseline is `initialEntries` over the found counts. phax's frozen modules
//   (packages/schemas/history.lock.json) are phax's own layout, with no counterpart in a project
//   holdline holds: their case keeps its directive's own reason and drops the frozen one.
// The cases about compare and prune are ported with the commands that land them.
import { describe, expect, test } from "vitest";
import { foundCounts, initialEntries } from "../baseline/index.js";
import { holdline } from "../../contracts/holdline.js";
import { directivesOf } from "./directives.logic.js";
import type { Directive } from "./directives.logic.js";
import { occurrencesOf } from "./found.logic.js";
import { readReport } from "./report.logic.js";
import type { Diagnostic } from "./report.logic.js";
import { parseDirective } from "./testing/parseDirective.js";

const DEBT = "debt";

/** The rule an unused disable directive is counted under. */
const UNUSED_DIRECTIVE = "unused-disable-directive";

const directive = (overrides: Partial<Directive> = {}): Directive => ({
  file: "src/a.ts",
  line: 10,
  word: "oxlint-disable-next-line",
  kind: "line",
  rules: ["typescript/no-explicit-any"],
  reason: "",
  ...overrides,
});

const diagnostic = (overrides: Partial<Diagnostic> = {}): Diagnostic => ({
  file: "src/a.ts",
  rule: "typescript/no-floating-promises",
  ...overrides,
});

/** phax's `initialBaseline`, without its frozen modules. */
const initialBaseline = (
  directives: readonly Directive[],
  diagnostics: readonly Diagnostic[],
): { readonly entries: ReturnType<typeof initialEntries<"diagnostic" | Directive["kind"]>> } => ({
  entries: initialEntries(foundCounts(occurrencesOf(directives, diagnostics))),
});

describe("parseDirective", () => {
  test("reads the kind, the rules and the reason after ` -- `", () => {
    expect(
      parseDirective(
        " oxlint-disable-next-line unicorn/no-thenable, no-control-regex -- data, never awaited",
      ),
    ).toStrictEqual({
      word: "oxlint-disable-next-line",
      kind: "line",
      rules: ["unicorn/no-thenable", "no-control-regex"],
      reason: "data, never awaited",
    });
    expect(parseDirective(" eslint-disable-line no-explicit-any")).toStrictEqual({
      word: "eslint-disable-line",
      kind: "line",
      rules: ["no-explicit-any"],
      reason: "",
    });
    expect(parseDirective(" oxlint-disable typescript/no-explicit-any ")).toStrictEqual({
      word: "oxlint-disable",
      kind: "file",
      rules: ["typescript/no-explicit-any"],
      reason: "",
    });
  });

  test("is not an enable, nor a comment that only mentions a directive", () => {
    expect(parseDirective(" oxlint-enable no-explicit-any")).toBeUndefined();
    expect(parseDirective(" see oxlint-disable-next-line in the docs")).toBeUndefined();
    expect(parseDirective(" oxlint-disabled")).toBeUndefined();
  });

  test("names no rule when it silences them all", () => {
    expect(parseDirective(" eslint-disable -- whole file")?.rules).toStrictEqual([]);
  });
});

describe("directivesOf", () => {
  // The comment's line comes from the parser (src/adapters/engines/comments.ts); its text is its word.
  test("gives each directive its line and its text", () => {
    const comments = [{ value: " oxlint-disable-next-line no-explicit-any -- test", line: 3 }];
    expect(directivesOf("src/b.ts", comments)).toStrictEqual([
      {
        file: "src/b.ts",
        line: 3,
        word: "oxlint-disable-next-line",
        kind: "line",
        rules: ["no-explicit-any"],
        reason: "test",
      },
    ]);
  });
});

describe("parseReport and diagnosticsOf", () => {
  // Read from stdin; a diagnostic is its file and rule.
  test("names a diagnostic by its file and rule, an unused directive by one rule", () => {
    const read = readReport(
      {
        kind: "text",
        text: JSON.stringify({
          number_of_files: 2,
          diagnostics: [
            {
              message: "Unsafe type assertion",
              code: "typescript(no-unsafe-type-assertion)",
              filename: "src/a.ts",
              labels: [{ span: { line: 4 } }],
            },
            { message: "debugger", code: "eslint(no-debugger)", filename: "src/b.ts", labels: [] },
            {
              message: "Unused eslint-disable directive (no problems were reported).",
              filename: "src/c.ts",
              labels: [{ span: { line: 9 } }],
            },
          ],
        }),
      },
      "check",
    );
    expect(read).toStrictEqual({
      ok: true,
      report: {
        diagnostics: [
          { file: "src/a.ts", rule: "typescript/no-unsafe-type-assertion" },
          { file: "src/b.ts", rule: "no-debugger" },
          { file: "src/c.ts", rule: UNUSED_DIRECTIVE },
        ],
        numberOfFiles: 2,
      },
    });
  });

  // phax's `undefined` is a refusal, with its reason.
  test("is no report when oxlint printed something else", () => {
    expect(
      readReport({ kind: "text", text: "Failed to find type-aware linter executable" }, "check"),
    ).toMatchObject({ ok: false, refusal: { reason: "not-json" } });
    expect(
      readReport(
        { kind: "text", text: JSON.stringify({ diagnostics: [{}], number_of_files: 1 }) },
        "check",
      ),
    ).toMatchObject({ ok: false, refusal: { reason: "report-invalid" } });
  });
});

describe("compare", () => {
  // The initial baseline's half of phax's case; the comparison's half lands with `check`.
  test("holds a directive without reason the baseline accepts as debt", () => {
    const baseline = initialBaseline([directive()], []);
    expect(baseline.entries).toStrictEqual([
      {
        kind: "line",
        file: "src/a.ts",
        rule: "typescript/no-explicit-any",
        count: 1,
        reason: DEBT,
      },
    ]);
  });
});

describe("initialBaseline", () => {
  // holdline has no frozen modules: the frozen module's entries carry `debt`.
  test("takes the directive's own reason, and the frozen one in a frozen module", () => {
    const baseline = initialBaseline(
      [
        directive({ reason: "given/when/then data", rules: ["unicorn/no-thenable"] }),
        directive({ file: "src/schemas/history/x.ts", rules: ["no-control-regex"] }),
      ],
      [diagnostic({ file: "src/schemas/history/x.ts", rule: UNUSED_DIRECTIVE })],
    );
    expect(baseline.entries.map(({ file, kind, reason }) => [file, kind, reason])).toStrictEqual([
      ["src/a.ts", "line", "given/when/then data"],
      ["src/schemas/history/x.ts", "line", DEBT],
      ["src/schemas/history/x.ts", "diagnostic", DEBT],
    ]);
  });
});

describe("the baseline file", () => {
  // phax's renderBaseline and parseBaseline are holdline's oxlint-baseline format.
  test("reads back what it writes", () => {
    const baseline = initialBaseline([directive()], [diagnostic(), diagnostic()]);
    const read = holdline.parseDocument(holdline.write("oxlint-baseline", baseline));
    expect(read).toMatchObject({ ok: true, format: "oxlint-baseline" });
    expect(read).toHaveProperty("value", baseline);
  });
});
