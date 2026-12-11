// A TypeScript configuration's text, read with comments and trailing commas, as TypeScript does:
// the root object's own `compilerOptions`, `extends` not followed; and the edit that adds options
// to it, which only inserts text. The text is read and appended to through jsoncText.ts.
import { Result, Schema } from "effect";
import type { NamedConfig } from "../../core/tsconfig/index.js";
import {
  appended,
  eolOf,
  indentUnit,
  lineIndent,
  memberIndent,
  objectTreeOf,
  readJsonc,
  withoutBom,
} from "./jsoncText.js";
import type { Tree } from "./jsoncText.js";

/** An option to add to `compilerOptions`, at the value it takes. */
interface Addition {
  readonly option: string;
  readonly value: boolean;
}

/** An object with named keys, whatever they hold. */
const Options = Schema.Record(Schema.String, Schema.Unknown);
const Root = Schema.Struct({ compilerOptions: Schema.optionalKey(Options) });

const decodeRoot = Schema.decodeUnknownResult(Root);

/** A configuration's text read, or why it is not a configuration. */
type Read = Exclude<NamedConfig, { readonly kind: "missing" }>;

const unreadable = (message: string): Read => ({ kind: "unreadable", message });

/** The `compilerOptions` of a configuration's `text` (an empty object when it has none), or why it
 *  cannot be read: the first parse error and its offset, a root that is not an object, or
 *  `compilerOptions` that is not one. A byte-order mark the text starts with is read past, as
 *  TypeScript does; an offset counts from after it. */
export function compilerOptionsOf(text: string): Read {
  const parsed = readJsonc(text);
  if (!parsed.ok) {
    return unreadable(parsed.message);
  }
  if (!parsed.isObject) {
    return unreadable("its root is not an object");
  }
  const decoded = decodeRoot(parsed.value);
  if (Result.isFailure(decoded)) {
    return unreadable("its compilerOptions is not an object");
  }
  return { kind: "read", options: decoded.success.compilerOptions ?? {} };
}

/** `text` with `additions` added to the root's `compilerOptions`, or with it created. */
function withAdditions(text: string, root: Tree, additions: readonly Addition[]): string {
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
    const unit = indentUnit(rootClose, rootIndent);
    const inner = declared.map((member) => `${rootIndent}${unit}${member}`).join(`,${eol}`);
    const created = `"compilerOptions": {${eol}${inner}${eol}${rootIndent}}`;
    const layout = { members: [created], indent: rootIndent, closeIndent: rootClose, eol };
    return appended(text, root, layout);
  }
  if (options.type !== "object") {
    return text;
  }
  const closeIndent = lineIndent(text, property.offset);
  const indent = memberIndent(text, options, closeIndent);
  return appended(text, options, { members: declared, indent, closeIndent, eol });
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
  const root = objectTreeOf(body);
  if (additions.length === 0 || root === undefined) {
    return text;
  }
  return `${mark}${withAdditions(body, root, additions)}`;
}
