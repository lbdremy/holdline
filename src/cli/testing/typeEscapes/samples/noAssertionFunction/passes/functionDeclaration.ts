// A function returning the decoded value.
// The caller uses what the decoder returns, which the schema checked.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function decodeFact(u: unknown): Fact {
  return Schema.decodeUnknownSync(FactShape)(u);
}
