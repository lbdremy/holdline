// What the code has, as the baseline counts it: directives once per rule they name, diagnostics
// whatever their severity, per file, rule and kind and never by line; the ruleless directives on
// their own; and the listed files' number against the report's.
import { describe, expect, test } from "vitest";
import { foundCounts } from "../baseline/index.js";
import { directivesOf } from "./directives.logic.js";
import { fileCountRefusal, occurrencesOf, rulelessOf } from "./found.logic.js";

/** The counts of the directives of `src/a.ts`'s comments and of `diagnostics`, without reasons. */
function countsOf(
  comments: readonly { readonly value: string; readonly line: number }[],
  diagnostics: readonly { readonly file: string; readonly rule: string }[] = [],
): readonly (readonly [string, string, string, number])[] {
  return foundCounts(occurrencesOf(directivesOf("src/a.ts", comments), diagnostics)).map(
    ({ file, rule, kind, count }) => [file, rule, kind, count] as const,
  );
}

describe("the found counts of directives", () => {
  test("count each directive once per rule it names, under line or file", () => {
    expect(
      countsOf([
        { value: " eslint-disable-line no-console", line: 1 },
        { value: " oxlint-disable no-debugger, no-alert", line: 2 },
        { value: " oxlint-disable-next-line typescript/no-explicit-any", line: 3 },
      ]),
    ).toStrictEqual([
      ["src/a.ts", "no-alert", "file", 1],
      ["src/a.ts", "no-console", "line", 1],
      ["src/a.ts", "no-debugger", "file", 1],
      ["src/a.ts", "typescript/no-explicit-any", "line", 1],
    ]);
  });

  test("count per file, rule and kind, never by line", () => {
    expect(
      countsOf([
        { value: " oxlint-disable-next-line no-console", line: 1 },
        { value: " eslint-disable-line no-console", line: 40 },
        { value: " eslint-disable no-console", line: 80 },
      ]),
    ).toStrictEqual([
      ["src/a.ts", "no-console", "file", 1],
      ["src/a.ts", "no-console", "line", 2],
    ]);
  });

  test("count nothing for a directive that names no rule", () => {
    expect(countsOf([{ value: " oxlint-disable-next-line", line: 1 }])).toStrictEqual([]);
  });
});

describe("the found counts of diagnostics", () => {
  test("count every diagnostic per file and rule, under diagnostic", () => {
    expect(
      countsOf(
        [],
        [
          { file: "src/core/parse.ts", rule: "typescript/no-explicit-any" },
          { file: "src/core/parse.ts", rule: "typescript/no-explicit-any" },
          { file: "src/core/parse.ts", rule: "no-console" },
          { file: "src/a.ts", rule: "typescript/no-explicit-any" },
        ],
      ),
    ).toStrictEqual([
      ["src/a.ts", "typescript/no-explicit-any", "diagnostic", 1],
      ["src/core/parse.ts", "no-console", "diagnostic", 1],
      ["src/core/parse.ts", "typescript/no-explicit-any", "diagnostic", 2],
    ]);
  });

  test("never mix with the directives of the same rule", () => {
    expect(
      countsOf(
        [{ value: " oxlint-disable-next-line no-console", line: 1 }],
        [{ file: "src/a.ts", rule: "no-console" }],
      ),
    ).toStrictEqual([
      ["src/a.ts", "no-console", "diagnostic", 1],
      ["src/a.ts", "no-console", "line", 1],
    ]);
  });
});

describe("rulelessOf", () => {
  test("lists each directive that names no rule by file and line, with its directive", () => {
    const directives = [
      ...directivesOf("src/b.ts", [{ value: " eslint-disable", line: 2 }]),
      ...directivesOf("src/a.ts", [
        { value: " oxlint-disable-next-line -- why", line: 14 },
        { value: " oxlint-disable-next-line no-console", line: 3 },
        { value: " eslint-disable-line", line: 7 },
      ]),
    ];
    expect(rulelessOf(directives)).toStrictEqual([
      { file: "src/a.ts", line: 7, directive: "eslint-disable-line" },
      { file: "src/a.ts", line: 14, directive: "oxlint-disable-next-line" },
      { file: "src/b.ts", line: 2, directive: "eslint-disable" },
    ]);
  });
});

describe("fileCountRefusal", () => {
  test.each([
    { files: 163, refused: true },
    { files: 164, refused: false },
    { files: 165, refused: true },
  ])("with Oxlint's $files files against 164 listed, refuses: $refused", ({ files, refused }) => {
    expect(fileCountRefusal(files, 164) !== undefined).toBe(refused);
  });

  test("names both numbers", () => {
    expect(fileCountRefusal(118, 164)).toStrictEqual({
      reason: "file-count",
      message:
        "Oxlint linted 118 files; holdline reads the directives of 164. Lint the whole project (`oxlint -f json .`).",
    });
  });
});
