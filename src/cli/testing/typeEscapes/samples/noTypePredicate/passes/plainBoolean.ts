// A function returning a plain boolean.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function hasId(fact: Fact): boolean {
  return fact.id !== "";
}
