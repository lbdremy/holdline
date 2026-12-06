// A TypeScript configuration's text as jsonc-parser reads it, with comments and trailing commas, as
// TypeScript does: the root object's own `compilerOptions`, `extends` not followed; and the edit
// that adds options to it, which only inserts text. This is the only module that imports
// jsonc-parser.
import { Result, Schema } from "effect";
import { applyEdits, parse, parseTree, printParseErrorCode } from "jsonc-parser";
import type { Edit, ParseError } from "jsonc-parser";
import type { NamedConfig } from "../../core/tsconfig/index.js";

/** An option to add to `compilerOptions`, at the value it takes. */
interface Addition {
  readonly option: string;
  readonly value: boolean;
}

/** An object with named keys, whatever they hold. */
const Options = Schema.Record(Schema.String, Schema.Unknown);
const Root = Schema.Struct({ compilerOptions: Schema.optionalKey(Options) });

const decodeObject = Schema.decodeUnknownResult(Options);
const decodeRoot = Schema.decodeUnknownResult(Root);

/** A configuration's text read, or why it is not a configuration. */
type Read = Exclude<NamedConfig, { readonly kind: "missing" }>;

const unreadable = (message: string): Read => ({ kind: "unreadable", message });

/** The byte-order mark a file may start with, which TypeScript reads past and jsonc-parser does
 *  not. */
const BOM = "\uFEFF";

/** `text` without the byte-order mark it starts with, if it does. */
const withoutBom = (text: string): string => (text.startsWith(BOM) ? text.slice(BOM.length) : text);

/** The `compilerOptions` of a configuration's `text` (an empty object when it has none), or why it
 *  cannot be read: the first parse error and its offset, a root that is not an object, or
 *  `compilerOptions` that is not one. A byte-order mark the text starts with is read past, as
 *  TypeScript does; an offset counts from after it. */
export function compilerOptionsOf(text: string): Read {
  const errors: ParseError[] = [];
  const root: unknown = parse(withoutBom(text), errors, {
    allowTrailingComma: true,
    disallowComments: false,
    allowEmptyContent: false,
  });
  const [first] = errors;
  if (first !== undefined) {
    return unreadable(`${printParseErrorCode(first.error)} at offset ${String(first.offset)}`);
  }
  if (Result.isFailure(decodeObject(root))) {
    return unreadable("its root is not an object");
  }
  const decoded = decodeRoot(root);
  if (Result.isFailure(decoded)) {
    return unreadable("its compilerOptions is not an object");
  }
  return { kind: "read", options: decoded.success.compilerOptions ?? {} };
}

/** A node of the tree jsonc-parser parses, as far as the edit reads it: an object's properties are
 *  its children, a property's children are its key and its value. */
interface Tree {
  readonly type: string;
  readonly value?: unknown;
  readonly offset: number;
  readonly length: number;
  readonly children?: readonly Tree[];
}

/** One level of indentation, when the file shows none to copy. */
const INDENT = "  ";

/** The line ending the text starts with: its first one's. */
function eolOf(text: string): string {
  const at = text.indexOf("\n");
  return at > 0 && text.charAt(at - 1) === "\r" ? "\r\n" : "\n";
}

/** The start of the line holding `offset`. */
const lineStart = (text: string, offset: number): number => text.lastIndexOf("\n", offset - 1) + 1;

/** The whitespace the line holding `offset` starts with. */
function lineIndent(text: string, offset: number): string {
  return /^[ \t]*/u.exec(text.slice(lineStart(text, offset), offset))?.[0] ?? "";
}

/** Whether only whitespace comes before `offset` on its line. */
const startsLine = (text: string, offset: number): boolean =>
  text.slice(lineStart(text, offset), offset).trim() === "";

/** The indentation of `object`'s members: the last one that starts its line shows it, else one
 *  level in from `closeIndent`, the indentation of the line that holds the object's key. */
function memberIndent(text: string, object: Tree, closeIndent: string): string {
  const starting = object.children?.findLast((member) => startsLine(text, member.offset));
  return starting === undefined ? `${closeIndent}${INDENT}` : lineIndent(text, starting.offset);
}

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

/** Where and how new members of an object are written. */
interface Layout {
  readonly members: readonly string[];
  readonly indent: string;
  readonly closeIndent: string;
  readonly eol: string;
}

/** The edits that append `layout.members` to `object`, each on a line of its own at
 *  `layout.indent`. Only text is inserted: after the last member's line, comments included, with a
 *  comma between members and one after the last when the file has a trailing comma. */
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

/** The edits that add `additions` to the root's `compilerOptions`, or create it. */
function additionEdits(text: string, root: Tree, additions: readonly Addition[]): readonly Edit[] {
  const eol = eolOf(text);
  const rootClose = lineIndent(text, root.offset);
  const rootIndent = memberIndent(text, root, rootClose);
  const declared = additions.map(
    ({ option, value }) => `${JSON.stringify(option)}: ${String(value)}`,
  );
  const property = root.children?.find(
    ({ children }) => children?.[0]?.value === "compilerOptions",
  );
  const options = property?.children?.[1];
  if (property === undefined || options === undefined) {
    const unit =
      rootIndent.length > rootClose.length && rootIndent.startsWith(rootClose)
        ? rootIndent.slice(rootClose.length)
        : INDENT;
    const inner = declared.map((member) => `${rootIndent}${unit}${member}`).join(`,${eol}`);
    const created = `"compilerOptions": {${eol}${inner}${eol}${rootIndent}}`;
    const layout = { members: [created], indent: rootIndent, closeIndent: rootClose, eol };
    return appendEdits(text, root, layout);
  }
  if (options.type !== "object") {
    return [];
  }
  const closeIndent = lineIndent(text, property.offset);
  const indent = memberIndent(text, options, closeIndent);
  return appendEdits(text, options, { members: declared, indent, closeIndent, eol });
}

/** `text` with `additions` added to its `compilerOptions`, each at the value given, after the
 *  last property and in the order given; `compilerOptions` is created, after the root's last
 *  property, when the root has none. Every byte of `text` stays, in order: the edit only inserts.
 *  A trailing comma the file has stays, and the added options end with one too; a comment on the
 *  last property's line stays on that line. The indentation and the line ending are the file's.
 *  A byte-order mark the text starts with stays its first character. Text that is not a
 *  configuration is returned as it is. */
export function addCompilerOptions(text: string, additions: readonly Addition[]): string {
  const body = withoutBom(text);
  const mark = text.slice(0, text.length - body.length);
  const errors: ParseError[] = [];
  const root = parseTree(body, errors, { allowTrailingComma: true, disallowComments: false });
  if (additions.length === 0 || errors.length > 0 || root?.type !== "object") {
    return text;
  }
  return `${mark}${applyEdits(body, [...additionEdits(body, root, additions)])}`;
}
