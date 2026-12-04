// The disable directives among a file's comments: each form's kind, the rules it names, its reason,
// and the comments that are none.
import { describe, expect, test } from "vitest";
import { directivesOf } from "./directives.logic.js";
import { parseDirective } from "./testing/parseDirective.js";

describe("a comment read as a directive", () => {
  test.each([
    {
      value: " oxlint-disable-next-line no-console",
      word: "oxlint-disable-next-line",
      kind: "line",
    },
    {
      value: " eslint-disable-next-line no-console",
      word: "eslint-disable-next-line",
      kind: "line",
    },
    { value: " oxlint-disable-line no-console", word: "oxlint-disable-line", kind: "line" },
    { value: " eslint-disable-line no-console", word: "eslint-disable-line", kind: "line" },
    { value: " oxlint-disable no-console ", word: "oxlint-disable", kind: "file" },
    { value: "eslint-disable no-console", word: "eslint-disable", kind: "file" },
  ])("reads $word as kind $kind", ({ value, word, kind }) => {
    expect(parseDirective(value)).toStrictEqual({ word, kind, rules: ["no-console"], reason: "" });
  });

  test("reads every rule it names, comma-separated, and its reason after ` -- `", () => {
    expect(
      parseDirective(
        " oxlint-disable no-debugger, no-alert,typescript/no-explicit-any -- a reason, with commas -- and dashes",
      ),
    ).toStrictEqual({
      word: "oxlint-disable",
      kind: "file",
      rules: ["no-debugger", "no-alert", "typescript/no-explicit-any"],
      reason: "a reason, with commas -- and dashes",
    });
  });

  test("reads `eslint/<rule>` as `<rule>`, and keeps any other plugin", () => {
    expect(
      parseDirective(" oxlint-disable eslint/no-console, no-alert, typescript/no-explicit-any"),
    ).toHaveProperty("rules", ["no-console", "no-alert", "typescript/no-explicit-any"]);
  });

  test("reads a block comment written on several lines", () => {
    expect(
      parseDirective("\n  eslint-disable-next-line\n    no-console,\n    no-alert\n"),
    ).toStrictEqual({
      word: "eslint-disable-next-line",
      kind: "line",
      rules: ["no-console", "no-alert"],
      reason: "",
    });
  });

  test.each([
    { value: " oxlint-disable-next-line", word: "oxlint-disable-next-line" },
    { value: " eslint-disable -- the whole file", word: "eslint-disable" },
    { value: " oxlint-disable-line , ", word: "oxlint-disable-line" },
  ])("names no rule in $value", ({ value, word }) => {
    expect(parseDirective(value)).toMatchObject({ word, rules: [] });
  });

  test.each([
    " oxlint-enable no-console",
    " eslint-enable",
    " see oxlint-disable-next-line in the docs",
    " oxlint-disabled",
    " tslint:disable",
    " a comment",
  ])("is no directive: %j", (value) => {
    expect(parseDirective(value)).toBeUndefined();
  });
});

describe("directivesOf", () => {
  test("keeps each directive with its file and line, in order, and drops other comments", () => {
    expect(
      directivesOf("src/a.ts", [
        { value: " a comment", line: 1 },
        { value: " oxlint-disable-next-line no-console -- logged", line: 3 },
        { value: " eslint-disable", line: 9 },
      ]),
    ).toStrictEqual([
      {
        file: "src/a.ts",
        line: 3,
        word: "oxlint-disable-next-line",
        kind: "line",
        rules: ["no-console"],
        reason: "logged",
      },
      { file: "src/a.ts", line: 9, word: "eslint-disable", kind: "file", rules: [], reason: "" },
    ]);
  });
});
