// One of each type escape, which each rule of the plugin reports exactly once.
// It is not a sample of a rule: the samples' check leaves it out.
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export const isFact = (value: unknown): value is Fact => Schema.is(FactShape)(value);

export function assertFact(value: unknown): asserts value is Fact {
  Schema.decodeUnknownSync(FactShape)(value);
}

export declare const typeEscapesProbeRename: (from: string) => string;

let ready!: boolean;

export function start(): void {
  ready = true;
}

export const isReady = (): boolean => ready;
