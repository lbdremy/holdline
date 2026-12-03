// A format's JSON Schema, as an editor or a validator reads it: draft-07, which they widely read,
// derived from the format's current shape. A written format's is named by its stamp URL and states
// the stamp the document carries; a read format's names the tool versions holdline accepts.
import { Equal, JsonSchema, Predicate } from "effect";

/** A format's JSON Schema: a plain JSON object. */
type FormatJsonSchema = Readonly<Record<string, unknown>>;

/** Effect's JSON form of a number's non-finite values, which no shape's decoder reads as one. */
const NON_FINITE = { type: "string", enum: ["Infinity", "-Infinity", "NaN"] };

/** `JSON.parse`'s reviver that drops the non-finite strings from every `anyOf`. Effect describes
 *  the JSON codec of a shape; holdline decodes with the shape itself, where a number is a number. */
function decoderShaped(_key: string, node: unknown): unknown {
  if (!Predicate.isObject(node)) {
    return node;
  }
  const { anyOf, ...rest } = node;
  if (!Array.isArray(anyOf)) {
    return node;
  }
  const members: readonly unknown[] = anyOf;
  const kept = members.filter((member) => !Equal.equals(member, NON_FINITE));
  if (kept.length === members.length) {
    return node;
  }
  const [only] = kept;
  return kept.length === 1 && Predicate.isObject(only)
    ? { ...only, ...rest }
    : { ...rest, anyOf: kept };
}

/** What Effect derived, as plain JSON in the form holdline's decoders read. */
function plain(derived: unknown): FormatJsonSchema {
  const revived: unknown = JSON.parse(JSON.stringify(derived), decoderShaped);
  return Predicate.isObject(revived) ? revived : {};
}

/** What Effect derives from a shape. The caller asks it with the options the shape's documents are
 *  decoded with, so that a key the decoder refuses is refused by the JSON Schema too. */
type Derive = () => JsonSchema.Document<"draft-2020-12">;

/** The root of the derived schema in draft-07, and the definitions its `$ref`s name. */
function draft07(derive: Derive): {
  readonly root: FormatJsonSchema;
  readonly definitions: FormatJsonSchema;
} {
  const document = JsonSchema.toDocumentDraft07(derive());
  return { root: plain(document.schema), definitions: plain(document.definitions) };
}

/** `schema`, with the definitions its `$ref`s name when there are any. */
function withDefinitions(
  schema: FormatJsonSchema,
  definitions: FormatJsonSchema,
): FormatJsonSchema {
  return Object.keys(definitions).length === 0 ? schema : { ...schema, definitions };
}

/**
 * A written format's JSON Schema: `$id` is its stamp URL, and its properties are the body's, after
 * `$schema` (that URL, required) and a baseline's `$comment`. A current shape that is not an object
 * with named properties is a defect.
 */
export function writtenJsonSchema(
  written: { readonly format: string; readonly url: string; readonly comment: string | null },
  derive: Derive,
): FormatJsonSchema {
  const { format, url, comment } = written;
  const { root, definitions } = draft07(derive);
  const { type, properties, required } = root;
  if (type !== "object" || !Predicate.isObject(properties)) {
    throw new Error(`${format}: its current shape must be an object with named properties.`);
  }
  const named: readonly unknown[] = Array.isArray(required) ? required : [];
  // Spread twice: first for its place at the head of the file, then to win over the shape's own.
  const head = {
    $schema: JsonSchema.META_SCHEMA_URI_DRAFT_07,
    $id: url,
    title: `holdline ${format}`,
  };
  return withDefinitions(
    {
      ...head,
      ...root,
      ...head,
      properties: {
        $schema: { type: "string", const: url },
        ...(comment === null ? {} : { $comment: { type: "string" } }),
        ...properties,
      },
      required: ["$schema", ...named],
    },
    definitions,
  );
}

/** A read format's JSON Schema: the fields holdline reads, others allowed, and no `$id`, since a
 *  report carries no stamp; its `description` quotes the tool versions the format accepts. */
export function readJsonSchema(
  read: { readonly format: string; readonly accepts: string },
  derive: Derive,
): FormatJsonSchema {
  const { format, accepts } = read;
  const { root, definitions } = draft07(derive);
  const head = {
    $schema: JsonSchema.META_SCHEMA_URI_DRAFT_07,
    title: `holdline ${format}`,
    description: `A report holdline reads and never writes, so it carries no stamp. Accepts: ${accepts}.`,
  };
  return withDefinitions({ ...head, ...root, ...head }, definitions);
}
