// A signature without a body: a function type, an interface member, an abstract method.
// It writes no predicate the compiler trusts; the function that implements it does.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export type Guard = (u: unknown) => u is Fact;

export interface Decoder {
  readonly is: (u: unknown) => u is Fact;
}

export abstract class Check {
  public abstract is(u: unknown): u is Fact;
}
