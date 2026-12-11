// A decoder's own predicate.
// The schema writes the predicate, and checks what it claims.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export const isFact = Schema.is(FactShape);
