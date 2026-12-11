// An inferred predicate.
// The compiler infers `value is Fact` from the decoder the body calls, and checks it.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export const facts = (values: readonly unknown[]): Fact[] =>
  values.filter((value) => Schema.is(FactShape)(value));
