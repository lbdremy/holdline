<!-- Generated from the samples of type-escapes/no-assertion-function — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->

# type-escapes/no-assertion-function

Reports an assertion function written with a body.

## An arrow function asserting its argument

Refused:

```ts
export const assertPresent = (value: string | undefined): asserts value => {
  if (value === undefined) {
    throw new TypeError("The value is absent.");
  }
};
```

> `asserts value` makes an assertion function the compiler takes on trust. Return the decoded value instead (`Schema.decodeUnknownSync(Fact)(value)`) and use it; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export const present = (value: string | undefined): string => {
  if (value === undefined) {
    throw new TypeError("The value is absent.");
  }
  return value;
};
```

## A function declaration

Refused:

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function assertFact(u: unknown): asserts u is Fact {
  if (!Schema.is(FactShape)(u)) {
    throw new TypeError("Not a fact.");
  }
}
```

> `asserts u is Fact` makes an assertion function the compiler takes on trust. Return the decoded value instead (`Schema.decodeUnknownSync(Fact)(value)`) and use it; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export function decodeFact(u: unknown): Fact {
  return Schema.decodeUnknownSync(FactShape)(u);
}
```

## A method asserting `this`

Refused:

```ts
export class Connection {
  public readonly socket: string | undefined;

  public constructor(socket?: string) {
    this.socket = socket;
  }

  public check(): asserts this {
    if (this.socket === undefined) {
      throw new Error("The connection is closed.");
    }
  }
}
```

> `asserts this` makes an assertion function the compiler takes on trust. Return the decoded value instead (`Schema.decodeUnknownSync(Fact)(value)`) and use it; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export class Connection {
  public readonly socket: string | undefined;

  public constructor(socket?: string) {
    this.socket = socket;
  }

  public check(): string {
    if (this.socket === undefined) {
      throw new Error("The connection is closed.");
    }
    return this.socket;
  }
}
```

## Not reported

### A signature without a body: a function type and an interface member

```ts
import { Schema } from "effect";

const FactShape = Schema.Struct({ id: Schema.String });

export type Fact = typeof FactShape.Type;

export type Assert = (u: unknown) => asserts u is Fact;

export interface Checker {
  readonly assert: (u: unknown) => asserts u is Fact;
}
```
