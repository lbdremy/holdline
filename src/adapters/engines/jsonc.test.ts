// A configuration's text as jsonc-parser reads it: its own compilerOptions with comments and
// trailing commas, and the first error of text that is not a configuration.
import { describe, expect, test } from "vitest";
import { compilerOptionsOf } from "./jsonc.js";

describe("compilerOptionsOf", () => {
  test("reads compilerOptions through comments and trailing commas, extends not followed", () => {
    const text = [
      "{",
      "  // The project's options.",
      '  "extends": "./base.json",',
      '  "compilerOptions": {',
      '    "strict": true, /* a block */',
      '    "skipLibCheck": true, // a dependency\'s types fail',
      '    "outDir": "./dist",',
      "  },",
      "}",
    ].join("\n");
    expect(compilerOptionsOf(text)).toStrictEqual({
      kind: "read",
      options: { strict: true, skipLibCheck: true, outDir: "./dist" },
    });
  });

  test("reads no option from a configuration without compilerOptions", () => {
    expect(compilerOptionsOf('{ "extends": "./tsconfig.json" }')).toStrictEqual({
      kind: "read",
      options: {},
    });
  });

  test.each([
    {
      name: "broken text",
      text: '{ "compilerOptions": { "strict": true ',
      message: "CloseBraceExpected at offset 38",
    },
    { name: "a missing comma", text: '{ "a": 1 "b": 2 }', message: "CommaExpected at offset 9" },
    { name: "empty text", text: "", message: "ValueExpected at offset 0" },
    { name: "a root that is a list", text: "[]", message: "its root is not an object" },
    {
      name: "compilerOptions that is text",
      text: '{ "compilerOptions": "strict" }',
      message: "its compilerOptions is not an object",
    },
  ])("refuses $name, naming why", ({ text, message }) => {
    expect(compilerOptionsOf(text)).toStrictEqual({ kind: "unreadable", message });
  });
});
