// A function declaration.
// The predicate is written by hand: the compiler checks neither its body nor its callers.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function isFact(value: unknown): value is Fact {
  return Schema.is(FactShape)(value);
}
