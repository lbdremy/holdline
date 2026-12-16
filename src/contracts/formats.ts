// The factory behind every stamped format: `defineFormats` turns the definitions of written and
// read formats into the formats' descriptors, `parseDocument`, a parse function per format, the
// writer that stamps a document and each format's JSON Schema. The door builds it from holdline's
// own formats (holdline.ts); the tests build theirs from fixture formats.
//
// The definitions are given through the kit `define` receives, which builds each format: a format
// is its parse function, carrying its definition, so the registry's `parse` is the formats by name,
// and each keeps its own value types with no cast.
import { Predicate, Result, Schema } from "effect";
import { guard, readReport, readStamp, readWritten, unknownFormat } from "./decode.js";
import type { ReadAsCurrent, ReadAsUpgraded, Failed } from "./failure.js";
import { isUnknownFact } from "./format.js";
import type {
  FormatDescriptor,
  FrozenDefinition,
  FrozenShape,
  ReadDefinition,
  ReadFormat,
  Shape,
  WrittenDefinition,
  WrittenFormat,
  WrittenValues,
} from "./format.js";
import { readJsonSchema, writtenJsonSchema } from "./jsonSchema.js";
import { compareStamps, isFormatName, isStamp, stampUrl } from "./stamp.js";

// A written document is holdline's own: a key its shape does not name is refused. A report is a
// tool's: holdline reads the fields it needs and ignores the others.
const WRITTEN = { onExcessProperty: "error" } as const;
const REPORT = { onExcessProperty: "ignore" } as const;

const SCHEMA_KEY = "$schema";
const COMMENT_KEY = "$comment";

/** Refuses a name the stamp URL grammar does not carry. */
function refuseName(name: string): void {
  if (!isFormatName(name)) {
    throw new Error(
      `"${name}" is not a format's name: lower case, a letter first, then letters, digits and -.`,
    );
  }
}

/** Refuses a written format's stamp that is not X.Y.Z, and a frozen stamp that is not a stamp
 *  below the current stamp or is given twice. */
function refuseStamps(name: string, stamp: string, frozen: readonly string[]): void {
  if (!isStamp(stamp)) {
    throw new Error(`${name}: its stamp "${stamp}" is not X.Y.Z.`);
  }
  for (const [index, older] of frozen.entries()) {
    if (!isStamp(older) || compareStamps(older, stamp) >= 0) {
      throw new Error(
        `${name}: the frozen stamp "${older}" is not a stamp below its current stamp ${stamp}.`,
      );
    }
    if (frozen.indexOf(older) !== index) {
      throw new Error(`${name}: the frozen stamp ${older} is given twice.`);
    }
  }
}

/** What `defineFormats` hands its definitions: a constructor per kind of format, and the one that
 *  binds a frozen shape to its upgrade. */
interface FormatKit {
  readonly written: <const N extends string, S extends Shape<unknown>, U = never>(
    definition: WrittenDefinition<N, S, U>,
  ) => WrittenFormat<N, { readonly current: S["Type"]; readonly upgraded: U }>;
  readonly read: <const N extends string, S extends Shape<unknown>>(
    definition: ReadDefinition<N, S>,
  ) => ReadFormat<N, S["Type"]>;
  readonly frozen: <F extends Shape<unknown>, U>(
    definition: FrozenDefinition<F, U>,
  ) => FrozenShape<U>;
}

const formatKit: FormatKit = {
  written: (definition) => {
    const { name, stamp, comment, frozen, shape } = definition;
    refuseName(name);
    refuseStamps(
      name,
      stamp,
      frozen.map((older) => older.stamp),
    );
    const reader = {
      name,
      stamp,
      comment,
      decode: Schema.decodeUnknownResult(shape, WRITTEN),
      frozen,
    };
    return Object.assign((text: string) => readWritten(reader, text), {
      kind: "written" as const,
      format: name,
      stamp,
      url: stampUrl(name, stamp),
      shape,
      comment,
      frozen,
    });
  },
  read: (definition) => {
    const { name, shape, accepts } = definition;
    refuseName(name);
    const decode = Schema.decodeUnknownResult(shape, REPORT);
    return Object.assign((text: string) => readReport(name, decode, text), {
      kind: "read" as const,
      format: name,
      shape,
      accepts,
    });
  },
  frozen: (definition) => {
    const { stamp, shape, upgrade } = definition;
    const decode = Schema.decodeUnknownResult(shape, WRITTEN);
    return { stamp, shape, upgrade, decode: (body) => Result.map(decode(body), upgrade) };
  },
};

/** The written formats, by name: `MW` maps each name to its values. */
export type WrittenFormats<MW extends Record<string, WrittenValues>> = {
  readonly [K in keyof MW]: WrittenFormat<K & string, MW[K]>;
};

/** The read formats, by name: `MR` maps each name to its value. */
export type ReadFormats<MR extends Record<string, unknown>> = {
  readonly [K in keyof MR]: ReadFormat<K & string, MR[K]>;
};
/** What `parseDocument` answers: a value of one written format, or a failure. */
export type DocumentResult<MW extends Record<string, WrittenValues>> =
  | {
      readonly [K in keyof MW & string]:
        | ReadAsCurrent<K, MW[K]["current"]>
        | ReadAsUpgraded<K, MW[K]["upgraded"]>;
    }[keyof MW & string]
  | Failed;

/** The descriptors of the formats, written first, each in the order defined; a format registered
 *  under another name than its own, and two formats of one name, are refused. */
function describeFormats(
  written: Readonly<
    Record<string, { readonly format: string; readonly stamp: string; readonly url: string }>
  >,
  read: Readonly<Record<string, { readonly format: string; readonly accepts: string }>>,
): readonly FormatDescriptor[] {
  for (const [key, { format }] of [...Object.entries(written), ...Object.entries(read)]) {
    if (format !== key) {
      throw new Error(`The format ${format} is registered under another name, ${key}.`);
    }
    if (Object.hasOwn(written, key) && Object.hasOwn(read, key)) {
      throw new Error(`Two formats are named ${key}.`);
    }
  }
  return [
    ...Object.values(written).map(({ format, stamp, url }): FormatDescriptor => ({
      kind: "written",
      name: format,
      stamp,
      url,
    })),
    ...Object.values(read).map(({ format, accepts }): FormatDescriptor => ({
      kind: "read",
      name: format,
      accepts,
    })),
  ];
}

/** Writes a value of a written format's shape: `$schema` first, a baseline's `$comment` second,
 *  then the body, two spaces of indent and a final newline. A value its shape refuses, or that holds
 *  the unknown marker, is a defect. */
export function writeDocument<C>(
  written: { readonly format: string; readonly url: string; readonly comment: string | null },
  encode: (value: C) => Result.Result<unknown, Schema.SchemaError>,
  value: C,
): string {
  const { format } = written;
  const encoded = encode(value);
  if (Result.isFailure(encoded)) {
    throw new Error(`${format}: write is given a value its current shape refuses.`, {
      cause: encoded.failure,
    });
  }
  const body = encoded.success;
  if (
    !Predicate.isObject(body) ||
    Object.hasOwn(body, SCHEMA_KEY) ||
    Object.hasOwn(body, COMMENT_KEY)
  ) {
    throw new Error(
      `${format}: its current shape must encode to a JSON object without $schema or $comment.`,
    );
  }
  const document = {
    [SCHEMA_KEY]: written.url,
    ...(written.comment === null ? {} : { [COMMENT_KEY]: written.comment }),
    ...body,
  };
  const refuseUnknown = (key: string, field: unknown): unknown => {
    if (isUnknownFact(field)) {
      throw new Error(`${format}: write is given the unknown marker at ${key}.`);
    }
    return field;
  };
  return `${JSON.stringify(document, refuseUnknown, 2)}\n`;
}

/** `key`, typed as a key of `object`, when it is an own key of it. The type is the one the compiler
 *  gives the variable of a `for…in`. */
function findOwnKey<T extends object>(
  object: T,
  key: string,
): Extract<keyof T, string> | undefined {
  for (const name in object) {
    if (name === key && Object.hasOwn(object, name)) {
      return name;
    }
  }
  return undefined;
}

type DefineFormats = <MW extends Record<string, WrittenValues>, MR extends Record<string, unknown>>(
  define: (kit: FormatKit) => {
    readonly written: WrittenFormats<MW>;
    readonly read: ReadFormats<MR>;
  },
) => {
  readonly formats: readonly FormatDescriptor[];
  readonly parseDocument: (text: string) => DocumentResult<MW>;
  readonly parse: WrittenFormats<MW> & ReadFormats<MR>;
  readonly write: <K extends keyof MW & string>(name: K, value: MW[K]["current"]) => string;
  readonly jsonSchemas: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
};

/**
 * Builds the formats `define` returns from the kit: their descriptors, `parseDocument` (a written
 * document, its format named by its `$schema`), a parse function per format, by name, the writer
 * of a written format's current shape, and the JSON Schema of every format's current shape, by
 * name. A format registered under another name than its own, two formats of one name, a name or a
 * stamp the grammar refuses, a frozen stamp not below its format's current stamp, and a written
 * current shape that is not an object with named properties, or that admits `undefined` (a key
 * declared with `Schema.optional` rather than `Schema.optionalKey`), are defects, refused here.
 */
export const defineFormats: DefineFormats = (define) => {
  const { written, read } = define(formatKit);
  const formats = describeFormats(written, read);
  const jsonSchemas = Object.fromEntries([
    ...Object.entries<WrittenFormat<string, WrittenValues>>(written).map(
      ([name, format]) =>
        [
          name,
          writtenJsonSchema(format, () => Schema.toJsonSchemaDocument(format.shape, WRITTEN)),
        ] as const,
    ),
    ...Object.entries<ReadFormat<string, unknown>>(read).map(
      ([name, format]) =>
        [
          name,
          readJsonSchema(format, () => Schema.toJsonSchemaDocument(format.shape, REPORT)),
        ] as const,
    ),
  ]);
  return {
    formats,
    parseDocument: (text) =>
      guard("The document", () => {
        const stamped = readStamp(text);
        if (!stamped.ok) {
          return stamped;
        }
        const { format } = stamped.reading;
        const name = findOwnKey(written, format);
        if (name === undefined) {
          return unknownFormat(
            stamped.url,
            `The $schema "${stamped.url}" names ${format}, a format this holdline does not write.`,
          );
        }
        return written[name](text);
      }),
    parse: { ...written, ...read },
    write: (name, value): string => {
      const format = written[name];
      return writeDocument(format, Schema.encodeUnknownResult(format.shape, WRITTEN), value);
    },
    jsonSchemas,
  };
};
