// A function declaration.
// The assertion is written by hand: the compiler narrows every caller on its word.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function assertFact(u: unknown): asserts u is Fact {
  if (!Schema.is(FactShape)(u)) {
    throw new TypeError("Not a fact.");
  }
}
