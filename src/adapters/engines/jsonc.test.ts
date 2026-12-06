// A configuration's text as jsonc-parser reads it: its own compilerOptions with comments and
// trailing commas, and the first error of text that is not a configuration; and the edit that adds
// options to it, which keeps every byte it had.
import { describe, expect, test } from "vitest";
import { addCompilerOptions, compilerOptionsOf } from "./jsonc.js";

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

  test("reads past a byte-order mark the text starts with, as TypeScript does", () => {
    expect(compilerOptionsOf('\uFEFF{ "compilerOptions": { "strict": true } }')).toStrictEqual({
      kind: "read",
      options: { strict: true },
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

const ADD = [
  { option: "noUnusedLocals", value: true },
  { option: "allowUnusedLabels", value: false },
];

/** `lines` as the text of a file: one per line, a last line ending included. */
const textOf = (lines: readonly string[], eol = "\n"): string => `${lines.join(eol)}${eol}`;

describe("addCompilerOptions after the last property of compilerOptions", () => {
  test("after a trailing comma, which stays, the added options ending with one too", () => {
    const text = textOf([
      "{",
      "  // The project's options.",
      '  "compilerOptions": {',
      '    "strict": true, // keep',
      '    "skipLibCheck": true,',
      "  },",
      "}",
    ]);
    expect(addCompilerOptions(text, ADD)).toBe(
      textOf([
        "{",
        "  // The project's options.",
        '  "compilerOptions": {',
        '    "strict": true, // keep',
        '    "skipLibCheck": true,',
        '    "noUnusedLocals": true,',
        '    "allowUnusedLabels": false,',
        "  },",
        "}",
      ]),
    );
  });

  test("after a last property without a comma, a comma added to it and none after the new ones", () => {
    const text = textOf(["{", '  "compilerOptions": {', '    "strict": true', "  }", "}"]);
    expect(addCompilerOptions(text, ADD)).toBe(
      textOf([
        "{",
        '  "compilerOptions": {',
        '    "strict": true,',
        '    "noUnusedLocals": true,',
        '    "allowUnusedLabels": false',
        "  }",
        "}",
      ]),
    );
  });

  test("a comment on the last property's line stays on that line, with or without a comma", () => {
    const withoutComma = textOf(["{", '  "compilerOptions": {', '    "a": 1 // why', "  }", "}"]);
    expect(addCompilerOptions(withoutComma, ADD.slice(0, 1))).toBe(
      textOf([
        "{",
        '  "compilerOptions": {',
        '    "a": 1, // why',
        '    "noUnusedLocals": true',
        "  }",
        "}",
      ]),
    );
    const block = textOf(["{", '  "compilerOptions": {', '    "a": 1, /* why */', "  }", "}"]);
    expect(addCompilerOptions(block, ADD.slice(0, 1))).toBe(
      textOf([
        "{",
        '  "compilerOptions": {',
        '    "a": 1, /* why */',
        '    "noUnusedLocals": true,',
        "  }",
        "}",
      ]),
    );
  });

  test("a comment on a line of its own after the last property stays below the added ones", () => {
    const text = textOf(["{", '  "compilerOptions": {', '    "a": 1,', "    // last", "  }", "}"]);
    expect(addCompilerOptions(text, ADD.slice(0, 1))).toBe(
      textOf([
        "{",
        '  "compilerOptions": {',
        '    "a": 1,',
        '    "noUnusedLocals": true,',
        "    // last",
        "  }",
        "}",
      ]),
    );
  });

  test("with the file's own indentation, tabs and CRLF line endings included", () => {
    const text = textOf(["{", '\t"compilerOptions": {', '\t\t"a":1', "\t}", "}"], "\r\n");
    expect(addCompilerOptions(text, ADD.slice(0, 1))).toBe(
      textOf(
        ["{", '\t"compilerOptions": {', '\t\t"a":1,', '\t\t"noUnusedLocals": true', "\t}", "}"],
        "\r\n",
      ),
    );
  });

  test("in a configuration that starts with a byte-order mark, which stays its first character", () => {
    const text = `\uFEFF${textOf(["{", '  "compilerOptions": {', '    "strict": true', "  }", "}"])}`;
    expect(addCompilerOptions(text, ADD.slice(0, 1))).toBe(
      `\uFEFF${textOf([
        "{",
        '  "compilerOptions": {',
        '    "strict": true,',
        '    "noUnusedLocals": true',
        "  }",
        "}",
      ])}`,
    );
  });

  test("in a configuration written on one line, the closing brace on a line of its own", () => {
    expect(addCompilerOptions('{"compilerOptions":{"strict":true}}', ADD.slice(0, 1))).toBe(
      '{"compilerOptions":{"strict":true,\n  "noUnusedLocals": true\n}}',
    );
  });

  test("into compilerOptions that is empty, on one line or several", () => {
    expect(addCompilerOptions(textOf(["{", '  "compilerOptions": {}', "}"]), ADD)).toBe(
      textOf([
        "{",
        '  "compilerOptions": {',
        '    "noUnusedLocals": true,',
        '    "allowUnusedLabels": false',
        "  }",
        "}",
      ]),
    );
    expect(addCompilerOptions(textOf(["{", '  "compilerOptions": {', "  }", "}"]), ADD)).toBe(
      textOf([
        "{",
        '  "compilerOptions": {',
        '    "noUnusedLocals": true,',
        '    "allowUnusedLabels": false',
        "  }",
        "}",
      ]),
    );
  });
});

describe("addCompilerOptions without compilerOptions", () => {
  test("creates it after the root's last property, keeping a trailing comma", () => {
    const text = textOf(["{", '  "include": ["src"],', "}"]);
    expect(addCompilerOptions(text, ADD)).toBe(
      textOf([
        "{",
        '  "include": ["src"],',
        '  "compilerOptions": {',
        '    "noUnusedLocals": true,',
        '    "allowUnusedLabels": false',
        "  },",
        "}",
      ]),
    );
  });

  test("creates it after a last property that has no comma, adding the comma", () => {
    const text = textOf(["{", '    "extends": "./base.json" // the base', "}"]);
    expect(addCompilerOptions(text, ADD.slice(0, 1))).toBe(
      textOf([
        "{",
        '    "extends": "./base.json", // the base',
        '    "compilerOptions": {',
        '        "noUnusedLocals": true',
        "    }",
        "}",
      ]),
    );
  });

  test("creates it in an empty root", () => {
    expect(addCompilerOptions("{}\n", ADD.slice(0, 1))).toBe(
      textOf(["{", '  "compilerOptions": {', '    "noUnusedLocals": true', "  }", "}"]),
    );
  });
});

describe("addCompilerOptions leaves what is not a configuration", () => {
  test.each([
    { name: "broken text", text: '{ "compilerOptions": { "strict": true ' },
    { name: "a root that is a list", text: "[]" },
    { name: "compilerOptions that is text", text: '{ "compilerOptions": "strict" }' },
  ])("as it is: $name", ({ text }) => {
    expect(addCompilerOptions(text, ADD)).toBe(text);
  });

  test("as it is when there is nothing to add", () => {
    const text = '{ "compilerOptions": { "strict": true } }';
    expect(addCompilerOptions(text, [])).toBe(text);
  });
});
