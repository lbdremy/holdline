// An arrow function.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export const isFact = (value: unknown): value is Fact =>
  typeof value === "object" && value !== null && "id" in value;
