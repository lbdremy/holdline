// A signature without a body: a function type and an interface member.
// It writes no assertion the compiler trusts; the function that implements it does.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export type Assert = (u: unknown) => asserts u is Fact;

export interface Checker {
  readonly assert: (u: unknown) => asserts u is Fact;
}
