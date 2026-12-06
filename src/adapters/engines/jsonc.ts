// A TypeScript configuration's text as jsonc-parser reads it, with comments and trailing commas, as
// TypeScript does: the root object's own `compilerOptions`, `extends` not followed. This is the
// only module that imports jsonc-parser.
import { Result, Schema } from "effect";
import { parse, printParseErrorCode } from "jsonc-parser";
import type { ParseError } from "jsonc-parser";
import type { NamedConfig } from "../../core/tsconfig/index.js";

/** An object with named keys, whatever they hold. */
const Options = Schema.Record(Schema.String, Schema.Unknown);
const Root = Schema.Struct({ compilerOptions: Schema.optionalKey(Options) });

const decodeObject = Schema.decodeUnknownResult(Options);
const decodeRoot = Schema.decodeUnknownResult(Root);

/** A configuration's text read, or why it is not a configuration. */
type Read = Exclude<NamedConfig, { readonly kind: "missing" }>;

const unreadable = (message: string): Read => ({ kind: "unreadable", message });

/** The `compilerOptions` of a configuration's `text` (an empty object when it has none), or why it
 *  cannot be read: the first parse error and its offset, a root that is not an object, or
 *  `compilerOptions` that is not one. */
export function compilerOptionsOf(text: string): Read {
  const errors: ParseError[] = [];
  const root: unknown = parse(text, errors, {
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
