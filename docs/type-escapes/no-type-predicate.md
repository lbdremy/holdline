<!-- Generated from the samples of type-escapes/no-type-predicate — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->

# type-escapes/no-type-predicate

Reports a type predicate written on a function with a body.

## An arrow function

Refused:

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export const isFact = (value: unknown): value is Fact =>
  typeof value === "object" && value !== null && "id" in value;
```

> `value is Fact` is a type predicate the compiler takes on trust. Decode instead (`const isFact = Schema.is(Fact)`), or let the compiler infer it; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export const facts = (values: readonly unknown[]): Fact[] =>
  values.filter((value) => Schema.is(FactShape)(value));
```

## A filter callback

Refused:

```ts
export const presentIds = (ids: readonly (number | undefined)[]): number[] =>
  ids.filter((id): id is number => id !== undefined);
```

> `id is number` is a type predicate the compiler takes on trust. Decode instead (`const isFact = Schema.is(Fact)`), or let the compiler infer it; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export const presentIds = (ids: readonly (number | undefined)[]): number[] =>
  ids.filter((id) => id !== undefined);
```

## A function declaration

Refused:

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function isFact(value: unknown): value is Fact {
  return Schema.is(FactShape)(value);
}
```

> `value is Fact` is a type predicate the compiler takes on trust. Decode instead (`const isFact = Schema.is(Fact)`), or let the compiler infer it; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export const isFact = Schema.is(FactShape);
```

## A method returning `this is T`

Refused:

```ts
export interface Circle {
  readonly kind: "circle";
  readonly radius: number;
}

export interface Square {
  readonly kind: "square";
  readonly side: number;
}

export interface Round {
  readonly shape: Circle;
}

export class Figure {
  public readonly shape: Circle | Square;

  public constructor(shape: Circle | Square) {
    this.shape = shape;
  }

  public isRound(): this is Round {
    return this.shape.kind === "circle";
  }
}
```

> `this is Round` is a type predicate the compiler takes on trust. Decode instead (`const isFact = Schema.is(Fact)`), or let the compiler infer it; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export interface Circle {
  readonly kind: "circle";
  readonly radius: number;
}

export interface Square {
  readonly kind: "square";
  readonly side: number;
}

export class Figure {
  public readonly shape: Circle | Square;

  public constructor(shape: Circle | Square) {
    this.shape = shape;
  }

  public radius(): number | undefined {
    return this.shape.kind === "circle" ? this.shape.radius : undefined;
  }
}
```

## Not reported

### A signature without a body: a function type, an interface member, an abstract method

```ts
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
```

### A function returning a plain boolean

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function hasId(fact: Fact): boolean {
  return fact.id !== "";
}
```
