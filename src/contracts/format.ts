// A format's definition, and the format `defineFormats` builds from it. A written format holdline
// writes and stamps: its current shape and stamp, the `$comment` of a baseline, and its frozen
// shapes, each with the upgrade that reads it into the current shape. A read format is a tool's
// report, never stamped: its one shape and the tool versions it accepts.
import type { Result, Schema } from "effect";
import type { ReadResult, WrittenResult } from "./failure.js";

/** The fact an upgraded value does not know: the frozen shape it was read from did not carry it.
 *  A symbol, so no JSON document decodes to it, whatever a shape accepts. */
export const unknownFact: unique symbol = Symbol.for("holdline.unknown-fact");

export type UnknownFact = typeof unknownFact;

/** Whether `value` is the unknown marker. The arrow writes no predicate of its own: the compiler
 *  infers one from its body and checks it against the annotation. */
export const isUnknownFact: (value: unknown) => value is UnknownFact = (value) =>
  value === unknownFact;

/** A shape: an Effect Schema whose value is `T`, decoded and encoded with no service. */
export type Shape<T> = Schema.ConstraintCodec<T, unknown>;

/** A frozen shape as its format's definition names it: the stamp it was released at, its shape
 *  (the schema its frozen module exports), and the upgrade from its value to the current shape's,
 *  which puts the unknown marker on each fact the frozen shape did not carry. The upgrade is the one
 *  the module of the next stamp exports, beside the shape it reads into, so that the history lock
 *  pins it with that module once the next stamp is released. */
export interface FrozenDefinition<F extends Shape<unknown>, U> {
  readonly stamp: string;
  readonly shape: F;
  readonly upgrade: (value: F["Type"]) => U;
}

/** A frozen shape bound to its upgrade: `decode` reads a document's body in the frozen shape and
 *  upgrades it. `shape` and `upgrade` are the definition's, kept for the history lock's check, which
 *  holds each to the one its module exports. */
export interface FrozenShape<U> {
  readonly stamp: string;
  readonly shape: unknown;
  readonly upgrade: (value: never) => U;
  readonly decode: (body: unknown) => Result.Result<U, Schema.SchemaError>;
}

/** A written format's definition: `stamp` its current stamp, `shape` its document's body (every key
 *  but `$schema` and `$comment`), `comment` the `$comment` of a baseline (`null` for any other
 *  format), `frozen` its older shapes. */
export interface WrittenDefinition<N extends string, S extends Shape<unknown>, U> {
  readonly name: N;
  readonly stamp: string;
  readonly shape: S;
  readonly comment: string | null;
  readonly frozen: readonly FrozenShape<U>[];
}

/** A read format's definition: `accepts` names the tool versions whose report its shape reads. */
export interface ReadDefinition<N extends string, S extends Shape<unknown>> {
  readonly name: N;
  readonly shape: S;
  readonly accepts: string;
}

/** The values of a written format: its current shape's, and the one its frozen shapes upgrade to. */
export interface WrittenValues {
  readonly current: unknown;
  readonly upgraded: unknown;
}

/** A written format: its parse function, carrying its definition and its stamp URL. Its name is
 *  `format`, as in the results: a function's own `name` cannot be set. */
export interface WrittenFormat<N extends string, T extends WrittenValues> {
  (text: string): WrittenResult<N, T["current"], T["upgraded"]>;
  readonly kind: "written";
  readonly format: N;
  readonly stamp: string;
  readonly url: string;
  readonly shape: Shape<T["current"]>;
  readonly comment: string | null;
  readonly frozen: readonly FrozenShape<T["upgraded"]>[];
}

/** A read format: its parse function, carrying its definition; its name is `format`. */
export interface ReadFormat<N extends string, V> {
  (text: string): ReadResult<N, V>;
  readonly kind: "read";
  readonly format: N;
  readonly shape: Shape<V>;
  readonly accepts: string;
}

/** What a reader learns of a format without parsing: its name and kind, and the stamp and stamp
 *  URL of a written format's current shape, or the tool versions a read format accepts. */
export type FormatDescriptor =
  | {
      readonly kind: "written";
      readonly name: string;
      readonly stamp: string;
      readonly url: string;
    }
  | { readonly kind: "read"; readonly name: string; readonly accepts: string };
