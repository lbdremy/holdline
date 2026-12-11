// A text of JSON with comments and trailing commas as jsonc-parser reads it: its value, its tree,
// and the append that adds members to an object or an array of it, keeping the file's layout and
// only inserting text. jsonc.ts edits a TypeScript configuration with it, and the wiring of the
// type-escapes plugin an Oxlint one. This is the only module that imports jsonc-parser.
import { Result, Schema } from "effect";
import { applyEdits, parse, parseTree, printParseErrorCode } from "jsonc-parser";
import type { Edit, ParseError } from "jsonc-parser";

/** An object with named keys, whatever they hold. */
const decodeObject = Schema.decodeUnknownResult(Schema.Record(Schema.String, Schema.Unknown));

/** The byte-order mark a file may start with, which TypeScript reads past and jsonc-parser does
 *  not. */
const BOM = "\uFEFF";

/** `text` without the byte-order mark it starts with, if it does. */
export const withoutBom = (text: string): string =>
  text.startsWith(BOM) ? text.slice(BOM.length) : text;

/** A text read: its value and whether that is an object, or its first parse error with the
 *  error's offset. */
type Parsed =
  | { readonly ok: true; readonly value: unknown; readonly isObject: boolean }
  | { readonly ok: false; readonly message: string };

/** `text` read as JSON with comments and trailing commas, past a byte-order mark it starts with;
 *  an offset counts from after it. */
export function readJsonc(text: string): Parsed {
  const errors: ParseError[] = [];
  const value: unknown = parse(withoutBom(text), errors, {
    allowTrailingComma: true,
    disallowComments: false,
    allowEmptyContent: false,
  });
  const [first] = errors;
  if (first !== undefined) {
    const message = `${printParseErrorCode(first.error)} at offset ${String(first.offset)}`;
    return { ok: false, message };
  }
  return { ok: true, value, isObject: Result.isSuccess(decodeObject(value)) };
}

/** A node of the tree jsonc-parser parses, as far as an edit reads it: an object's properties are
 *  its children, a property's children are its key and its value, an array's are its elements. */
export interface Tree {
  readonly type: string;
  readonly value?: unknown;
  readonly offset: number;
  readonly length: number;
  readonly children?: readonly Tree[];
}

/** The root object of `text`'s tree, or `undefined` when the text is broken or its root is not an
 *  object. */
export function objectTreeOf(text: string): Tree | undefined {
  const errors: ParseError[] = [];
  const root = parseTree(text, errors, { allowTrailingComma: true, disallowComments: false });
  return errors.length === 0 && root?.type === "object" ? root : undefined;
}

/** One level of indentation, when the file shows none to copy. */
const INDENT = "  ";

/** The line ending the text starts with: its first one's. */
export function eolOf(text: string): string {
  const at = text.indexOf("\n");
  return at > 0 && text.charAt(at - 1) === "\r" ? "\r\n" : "\n";
}

/** The start of the line holding `offset`. */
const lineStart = (text: string, offset: number): number => text.lastIndexOf("\n", offset - 1) + 1;

/** The whitespace the line holding `offset` starts with. */
export function lineIndent(text: string, offset: number): string {
  return /^[ \t]*/u.exec(text.slice(lineStart(text, offset), offset))?.[0] ?? "";
}

/** Whether only whitespace comes before `offset` on its line. */
const startsLine = (text: string, offset: number): boolean =>
  text.slice(lineStart(text, offset), offset).trim() === "";

/** The indentation of `object`'s members: the last one that starts its line shows it, else one
 *  level in from `closeIndent`, the indentation of the line that holds the object's key. */
export function memberIndent(text: string, object: Tree, closeIndent: string): string {
  const starting = object.children?.findLast((member) => startsLine(text, member.offset));
  return starting === undefined ? `${closeIndent}${INDENT}` : lineIndent(text, starting.offset);
}

/** One level of the file's indentation: what a member of the root adds to the root's own line. */
export const indentUnit = (rootClose: string, rootIndent: string): string =>
  rootIndent.length > rootClose.length && rootIndent.startsWith(rootClose)
    ? rootIndent.slice(rootClose.length)
    : INDENT;

/** What follows the last member's value on its line: whether a comma does, where new members go
 *  (after the comma and the comments that share the line), and whether the closing brace is on
 *  that line too. */
interface Trailing {
  readonly comma: boolean;
  readonly anchor: number;
  readonly closesLine: boolean;
}

/** The trailing text of the member whose value ends at `from`: spaces, one comma, line comments
 *  and block comments that stay on the line. */
function trailingOf(text: string, from: number): Trailing {
  let at = from;
  let anchor = from;
  let comma = false;
  while (at < text.length) {
    const char = text.charAt(at);
    if (char === " " || char === "\t") {
      at += 1;
    } else if (char === "," && !comma) {
      comma = true;
      at += 1;
      anchor = at;
    } else if (text.startsWith("//", at)) {
      const lineBreak = text.slice(at).search(/[\r\n]/u);
      at = lineBreak === -1 ? text.length : at + lineBreak;
      anchor = at;
    } else if (text.startsWith("/*", at)) {
      const close = text.indexOf("*/", at + 2);
      const end = close === -1 ? text.length : close + 2;
      if (text.slice(at, end).includes("\n")) {
        return { comma, anchor, closesLine: false };
      }
      at = end;
      anchor = end;
    } else {
      return { comma, anchor, closesLine: char !== "\n" && char !== "\r" };
    }
  }
  return { comma, anchor, closesLine: false };
}

/** Where and how new members of an object or an array are written. */
interface Layout {
  readonly members: readonly string[];
  readonly indent: string;
  readonly closeIndent: string;
  readonly eol: string;
}

/** The edits that append `layout.members` to `object`. */
function appendEdits(text: string, object: Tree, layout: Layout): readonly Edit[] {
  const { members, indent, closeIndent, eol } = layout;
  const body = members.map((member) => `${indent}${member}`).join(`,${eol}`);
  const last = object.children?.at(-1);
  if (last === undefined) {
    const emptyInside = text.slice(object.offset + 1, object.offset + object.length - 1);
    const closing = emptyInside.includes("\n") ? "" : `${eol}${closeIndent}`;
    return [{ offset: object.offset + 1, length: 0, content: `${eol}${body}${closing}` }];
  }
  const valueEnd = last.offset + last.length;
  const { comma, anchor, closesLine } = trailingOf(text, valueEnd);
  const block = `${eol}${body}${comma ? "," : ""}${closesLine ? `${eol}${closeIndent}` : ""}`;
  if (comma) {
    return [{ offset: anchor, length: 0, content: block }];
  }
  if (anchor === valueEnd) {
    return [{ offset: valueEnd, length: 0, content: `,${block}` }];
  }
  return [
    { offset: valueEnd, length: 0, content: "," },
    { offset: anchor, length: 0, content: block },
  ];
}

/** `text` with `layout.members` appended to `object`, a node of its tree, each on a line of its own
 *  at `layout.indent`. Only text is inserted: after the last member's line, comments included, with
 *  a comma between members and one after the last when the file has a trailing comma. */
export const appended = (text: string, object: Tree, layout: Layout): string =>
  applyEdits(text, [...appendEdits(text, object, layout)]);
