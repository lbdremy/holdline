// The edit that adds options to a configuration, on configurations drawn from a generator written
// by hand (a byte-order mark, comments, trailing commas, indentation, line endings, a missing
// compilerOptions): the text it had stays, in order, and the result reads as the original with the
// added options last.
import * as fc from "fast-check";
import { parse } from "jsonc-parser";
import { describe, expect, test } from "vitest";
import { addCompilerOptions, compilerOptionsOf } from "./jsonc.js";

/** An option the generated configuration may already set. */
const EXISTING: readonly (readonly [string, unknown])[] = [
  ["strict", true],
  ["skipLibCheck", true],
  ["declaration", false],
  ["target", "es2022"],
];

/** An option the edit may add: none of the ones above. */
const ADDITIONS = [
  { option: "noUncheckedIndexedAccess", value: true },
  { option: "noUnusedLocals", value: true },
  { option: "allowUnreachableCode", value: false },
  { option: "erasableSyntaxOnly", value: true },
];

/** The byte-order mark a file may start with. */
const BOM = "\uFEFF";

/** A configuration's layout, as a hand-written file varies it. */
interface Layout {
  readonly eol: string;
  readonly indent: string;
  readonly colon: string;
  readonly trailingComma: boolean;
  readonly finalNewline: boolean;
  readonly header: string;
  readonly hasOptions: boolean;
  readonly hasExtends: boolean;
  readonly hasInclude: boolean;
  readonly comments: readonly string[];
  readonly existing: readonly (readonly [string, unknown])[];
  readonly additions: readonly { readonly option: string; readonly value: boolean }[];
}

const layouts: fc.Arbitrary<Layout> = fc.record({
  eol: fc.constantFrom("\n", "\r\n"),
  indent: fc.constantFrom("  ", "    ", "\t"),
  colon: fc.constantFrom(": ", ":"),
  trailingComma: fc.boolean(),
  finalNewline: fc.boolean(),
  header: fc.constantFrom(
    "",
    "// The project's options.",
    "/* The project's options. */",
    BOM,
    `${BOM}// The project's options.`,
  ),
  hasOptions: fc.boolean(),
  hasExtends: fc.boolean(),
  hasInclude: fc.boolean(),
  comments: fc.array(fc.constantFrom("", " // note", " /* note */"), {
    minLength: 8,
    maxLength: 8,
  }),
  existing: fc.subarray([...EXISTING]),
  additions: fc.subarray(ADDITIONS, { minLength: 1 }),
});

/** The comment after the member at `at`, in the layout's list. */
const noteAt = (comments: readonly string[], at: number): string => comments[at] ?? "";

/** The text of the configuration `layout` describes: its root's members, each followed by a comma
 *  but the last (which has one when `trailingComma`), a comment after some. */
function configOf(layout: Layout): string {
  const { eol, indent, colon, comments, trailingComma } = layout;
  const options = layout.existing.map(([name, value], at) => {
    const comma = at < layout.existing.length - 1 || trailingComma ? "," : "";
    return `${indent}${indent}"${name}"${colon}${JSON.stringify(value)}${comma}${noteAt(comments, at)}`;
  });
  const optionsLines =
    options.length === 0
      ? [`${indent}"compilerOptions"${colon}{}`]
      : [`${indent}"compilerOptions"${colon}{`, ...options, `${indent}}`];
  const members = [
    ...(layout.hasExtends ? [[`${indent}"extends"${colon}"./base.json"`]] : []),
    ...(layout.hasOptions ? [optionsLines] : []),
    ...(layout.hasInclude ? [[`${indent}"include"${colon}["src"]`]] : []),
  ].map((lines, at, all) => {
    const comma = at < all.length - 1 || trailingComma ? "," : "";
    const last = lines.length - 1;
    return lines.map((line, row) =>
      row === last ? `${line}${comma}${noteAt(comments, 7 - at)}` : line,
    );
  });
  const open = layout.header === BOM ? `${BOM}{` : "{";
  const header = layout.header === "" || layout.header === BOM ? [] : [layout.header];
  const lines = [...header, open, ...members.flat(), "}"];
  return `${lines.join(eol)}${layout.finalNewline ? eol : ""}`;
}

/** Whether every character of `small` is in `big`, in order. */
function isSubsequence(small: string, big: string): boolean {
  let at = 0;
  for (const char of big) {
    if (char === small.charAt(at)) {
      at += 1;
    }
  }
  return at === small.length;
}

/** The options a configuration's text sets, in its order; none for text that is not one. */
function optionsIn(text: string): Readonly<Record<string, unknown>> {
  const read = compilerOptionsOf(text);
  return read.kind === "read" ? read.options : {};
}

/** What matches a line ending other than `eol`. */
const strayLineEnding = (eol: string): RegExp => (eol === "\n" ? /\r/u : /(?<!\r)\n/u);

/** What jsonc-parser reads of `text`, comments and trailing commas allowed, past a leading
 *  byte-order mark. */
const valueOf = (text: string): unknown =>
  parse(text.startsWith(BOM) ? text.slice(BOM.length) : text, [], { allowTrailingComma: true });

/** The root's members other than compilerOptions, as the layout writes them. */
const restOf = (layout: Layout): Readonly<Record<string, unknown>> => ({
  ...(layout.hasExtends ? { extends: "./base.json" } : {}),
  ...(layout.hasInclude ? { include: ["src"] } : {}),
});

describe("addCompilerOptions on configurations drawn from a hand-written generator", () => {
  test("keeps the original text as a subsequence", () => {
    fc.assert(
      fc.property(layouts, (layout) => {
        const text = configOf(layout);
        expect(isSubsequence(text, addCompilerOptions(text, layout.additions))).toBe(true);
      }),
      { seed: 20_261_206, numRuns: 400 },
    );
  });

  test("reads as the original options with the added ones last, in the order given", () => {
    fc.assert(
      fc.property(layouts, (layout) => {
        const text = configOf(layout);
        const result = addCompilerOptions(text, layout.additions);
        const added = Object.fromEntries(
          layout.additions.map(({ option, value }) => [option, value]),
        );
        expect(optionsIn(result)).toStrictEqual({ ...optionsIn(text), ...added });
        expect(Object.keys(optionsIn(result)).slice(-layout.additions.length)).toStrictEqual(
          layout.additions.map(({ option }) => option),
        );
        expect(valueOf(result)).toMatchObject(restOf(layout));
      }),
      { seed: 20_261_207, numRuns: 400 },
    );
  });

  test("keeps a byte-order mark the file starts with as its first character", () => {
    fc.assert(
      fc.property(layouts, (layout) => {
        const text = configOf(layout);
        const result = addCompilerOptions(text, layout.additions);
        expect(result.startsWith(BOM)).toBe(text.startsWith(BOM));
      }),
      { seed: 20_261_209, numRuns: 200 },
    );
  });

  test("ends every line as the file's first one does", () => {
    fc.assert(
      fc.property(layouts, (layout) => {
        const result = addCompilerOptions(configOf(layout), layout.additions);
        expect(strayLineEnding(layout.eol).test(result)).toBe(false);
      }),
      { seed: 20_261_208, numRuns: 200 },
    );
  });
});
