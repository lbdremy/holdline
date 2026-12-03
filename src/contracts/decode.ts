// Reading a document's text: JSON first, then its stamp, then the shape the stamp names, and the
// first field that does not match, named by its path and by what it must be. Nothing here throws
// on any text: a parse function answers every text with a value.
import { Predicate, Result, SchemaIssue } from "effect";
import type { Schema } from "effect";
import { failed } from "./failure.js";
import type {
  Failed,
  ReadAsCurrent,
  ReadAsUpgraded,
  ReadResult,
  WrittenResult,
} from "./failure.js";
import { compareStamps, readStampUrl } from "./stamp.js";
import type { StampReading } from "./stamp.js";

const SCHEMA_KEY = "$schema";
const COMMENT_KEY = "$comment";

/** A decoder: a document's body, or a whole report, to a value or Effect's refusal. */
type Decode<T> = (input: unknown) => Result.Result<T, Schema.SchemaError>;

/** A text read as JSON, or a document's body. */
interface Json {
  readonly ok: true;
  readonly value: unknown;
}

/** The text as JSON, or the `not-json` failure. */
function parseJson(text: string): Json | Failed {
  try {
    const value: unknown = JSON.parse(text);
    return { ok: true, value };
  } catch (error) {
    const reason = error instanceof Error && error.message !== "" ? error.message : "unreadable";
    return failed({ kind: "not-json", message: `The text is not JSON: ${reason}.` });
  }
}

/** The first field of a document that does not match its shape: its path (`entries[1].file`, `""`
 *  for the document itself), and what it must be, in Effect's words but for a missing key. */
interface Mismatch {
  readonly path: string;
  readonly expected: string;
}

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1({
  leafHook: (issue) =>
    issue instanceof SchemaIssue.MissingKey
      ? "Expected a value, and the key is missing"
      : SchemaIssue.defaultLeafHook(issue),
});

/** A path as a document's author types it: `entries[1].file`; `""` for the document itself. */
function renderPath(path: readonly (PropertyKey | { readonly key: PropertyKey })[]): string {
  return path
    .map((segment) => (typeof segment === "object" ? segment.key : segment))
    .map((key, index) => {
      if (typeof key === "number") {
        return `[${String(key)}]`;
      }
      const name = typeof key === "symbol" ? key.toString() : key;
      return index === 0 ? name : `.${name}`;
    })
    .join("");
}

/** `where` (a format, with its stamp when it has one) does not match its shape at `mismatch`. */
function invalid(where: string, mismatch: Mismatch): Failed {
  const at = mismatch.path === "" ? "the document" : mismatch.path;
  return failed({
    kind: "invalid",
    message: `${where} does not match its shape at ${at}: ${mismatch.expected}.`,
    path: mismatch.path,
    expected: mismatch.expected,
  });
}

/** `read()`, or, when it throws, the `invalid` failure that names `where` and what was thrown: a
 *  defect in a decoder, or input nested deeper than the stack, is a failure like any other. */
export function guard<R>(where: string, read: () => R | Failed): R | Failed {
  try {
    return read();
  } catch (error) {
    const reason =
      error instanceof Error && error.message !== "" ? error.message : "an unexpected error";
    return invalid(where, { path: "", expected: `a document holdline can read (${reason})` });
  }
}

/** A JSON value, named for a message. */
function describe(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value === null) {
    return "null";
  }
  return Array.isArray(value) ? "an array" : "an object";
}

export function unknownFormat(found: string, message: string): Failed {
  return failed({ kind: "unknown-format", message, found });
}

/** A document whose `$schema` reads as a holdline stamp URL. */
interface Stamped {
  readonly ok: true;
  readonly document: Readonly<Record<PropertyKey, unknown>>;
  readonly url: string;
  readonly reading: StampReading;
}

/** Steps 1 to 3 of reading a written document, up to the stamp it carries: the format it names is
 *  the caller's to check. */
export function readStamp(text: string): Stamped | Failed {
  const json = parseJson(text);
  if (!json.ok) {
    return json;
  }
  const { value } = json;
  if (!Predicate.isObject(value) || !Object.hasOwn(value, SCHEMA_KEY)) {
    const what = Predicate.isObject(value) ? "has no $schema" : `is ${describe(value)}`;
    return failed({
      kind: "unstamped",
      message: `The document ${what}: no $schema names its format.`,
      found: null,
    });
  }
  const url = value[SCHEMA_KEY];
  const reading = typeof url === "string" ? readStampUrl(url) : null;
  if (typeof url !== "string" || reading === null) {
    const found = typeof url === "string" ? url : describe(url);
    return unknownFormat(
      found,
      `The $schema ${describe(url)} is not the stamp URL of a holdline format.`,
    );
  }
  return { ok: true, document: value, url, reading };
}

/** A frozen shape, as reading needs it: its stamp, and its decoder followed by its upgrade. */
interface FrozenReader<U> {
  readonly stamp: string;
  readonly decode: Decode<U>;
}

/** What reading a written document needs of its format. */
interface WrittenReader<N extends string, C, U> {
  readonly name: N;
  readonly stamp: string;
  readonly comment: string | null;
  readonly decode: Decode<C>;
  readonly frozen: readonly FrozenReader<U>[];
}

/** The document without its stamp, nor a baseline's `$comment`, which may hold any string. */
function bodyOf(stamped: Stamped, baseline: boolean, where: string): Json | Failed {
  const { document } = stamped;
  if (
    baseline &&
    Object.hasOwn(document, COMMENT_KEY) &&
    typeof document[COMMENT_KEY] !== "string"
  ) {
    return invalid(where, { path: COMMENT_KEY, expected: "Expected string" });
  }
  const dropped = new Set(baseline ? [SCHEMA_KEY, COMMENT_KEY] : [SCHEMA_KEY]);
  const value = Object.fromEntries(Object.entries(document).filter(([key]) => !dropped.has(key)));
  return { ok: true, value };
}

/** Decodes `input` with `decode`, and answers what `onValue` makes of its value. */
function decodeWith<T, R>(
  decode: Decode<T>,
  input: unknown,
  read: { readonly where: string; readonly onValue: (value: T) => R },
): R | Failed {
  const decoded = decode(input);
  if (Result.isSuccess(decoded)) {
    return read.onValue(decoded.success);
  }
  const [first] = formatIssue(decoded.failure.issue).issues;
  return invalid(
    read.where,
    first === undefined
      ? { path: "", expected: "Expected a document of its shape" }
      : { path: renderPath(first.path ?? []), expected: first.message },
  );
}

/** Steps 4 and 7: a stamp above the current stamp, or one that names none of the format's shapes. */
function refuseStamp<N extends string, C, U>(
  format: WrittenReader<N, C, U>,
  stamp: string,
): Failed | null {
  const { name } = format;
  const order = compareStamps(stamp, format.stamp);
  if (order > 0) {
    return failed({
      kind: "newer-release",
      message: `${name} is stamped ${stamp}; this holdline reads ${name} up to ${format.stamp}. Upgrade holdline.`,
      format: name,
      stamp,
      current: format.stamp,
    });
  }
  if (order === 0 || format.frozen.some((shape) => shape.stamp === stamp)) {
    return null;
  }
  const known = [format.stamp, ...format.frozen.map((shape) => shape.stamp)].join(", ");
  return failed({
    kind: "unknown-stamp",
    message: `${name} is stamped ${stamp}, a stamp no holdline release gave ${name}; this holdline reads ${name} at ${known}.`,
    format: name,
    stamp,
  });
}

/** Steps 4 to 8: the stamp against the format's shapes, then the shape it names. */
function readAtStamp<N extends string, C, U>(
  format: WrittenReader<N, C, U>,
  stamped: Stamped,
): WrittenResult<N, C, U> {
  const { name } = format;
  const { stamp } = stamped.reading;
  const refused = refuseStamp(format, stamp);
  if (refused !== null) {
    return refused;
  }
  const where = `${name} ${stamp}`;
  const body = bodyOf(stamped, format.comment !== null, where);
  if (!body.ok) {
    return body;
  }
  const frozen = format.frozen.find((shape) => shape.stamp === stamp);
  if (frozen === undefined) {
    return decodeWith(format.decode, body.value, {
      where,
      onValue: (value): ReadAsCurrent<N, C> => ({
        ok: true,
        format: name,
        stamp,
        upgradedFrom: null,
        value,
      }),
    });
  }
  return decodeWith(frozen.decode, body.value, {
    where,
    onValue: (value): ReadAsUpgraded<N, U> => ({
      ok: true,
      format: name,
      stamp: format.stamp,
      upgradedFrom: stamp,
      value,
    }),
  });
}

/** A written format's parse function: the steps of `parseDocument`, for this format alone. */
export function readWritten<N extends string, C, U>(
  format: WrittenReader<N, C, U>,
  text: string,
): WrittenResult<N, C, U> {
  return guard(format.name, () => {
    const stamped = readStamp(text);
    if (!stamped.ok) {
      return stamped;
    }
    if (stamped.reading.format !== format.name) {
      return unknownFormat(
        stamped.url,
        `Expected a ${format.name} document, but its $schema is "${stamped.url}".`,
      );
    }
    return readAtStamp(format, stamped);
  });
}

/** A read format's parse function: the whole document against its shape, with no `$schema`. */
export function readReport<N extends string, V>(
  name: N,
  decode: Decode<V>,
  text: string,
): ReadResult<N, V> {
  return guard(name, () => {
    const json = parseJson(text);
    if (!json.ok) {
      return json;
    }
    return decodeWith(decode, json.value, {
      where: name,
      onValue: (value) => ({ ok: true, format: name, value }) as const,
    });
  });
}
