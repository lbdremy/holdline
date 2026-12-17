<!-- Generated from the samples of type-escapes/no-ambient-value — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->

# type-escapes/no-ambient-value

Reports a value declared without being defined: `declare`, or in a declaration file.

## A value of a declaration file

Refused:

```ts
export const typeEscapesSampleId: string;

export function typeEscapesSampleSpawn(): void;
```

> `typeEscapesSampleId: string` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

> `typeEscapesSampleSpawn` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

No escape-free form: a declaration file defines nothing; define and export the values in a module instead.

## A declared class

Refused:

```ts
export declare class Client {
  public send(message: string): void;
}
```

> `Client` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export class Client {
  public readonly sent: string[] = [];

  public send(message: string): void {
    this.sent.push(message);
  }
}
```

## A declared constant

Refused:

```ts
export declare const rename: (from: string) => string;
```

> `rename: (from: string) => string` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export const rename = (from: string): string => from.toLowerCase();
```

## A declared enum

Refused:

```ts
export declare enum Level {
  Low = "low",
  High = "high",
}
```

> `Level` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export const Level = Object.freeze({ Low: "low", High: "high" });
// Where the enum named the type, write LevelValue.
export type LevelValue = (typeof Level)[keyof typeof Level];
```

## A declared class field

Refused:

```ts
export class Entry {
  declare public readonly id: string;
}
```

> `id` is a declared field the compiler takes on trust: nothing sets it. Set it in the constructor or where it is declared; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export class Entry {
  public readonly id: string;

  public constructor(id: string) {
    this.id = id;
  }
}
```

## A declared function

Refused:

```ts
export declare function spawn(): void;
```

> `spawn` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export function spawn(): string {
  return "spawned";
}
```

## A value declared in `declare global`

Refused:

```ts
declare global {
  const typeEscapesSampleFlag: boolean;
}

export const flagged = (): boolean => typeEscapesSampleFlag;
```

> `typeEscapesSampleFlag: boolean` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export const typeEscapesSampleFlag = false;

export const flagged = (): boolean => typeEscapesSampleFlag;
```

## A value declared in a module augmentation

Refused:

```ts
import type { TaskMeta } from "vitest";

declare module "vitest" {
  export const typeEscapesSampleSuite: string;
}

export type SuiteMeta = TaskMeta;
```

> `typeEscapesSampleSuite: string` is an ambient value the compiler takes on trust: nothing checks it exists at run time. Import it from the module that defines it, or define it here; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export const typeEscapesSampleSuite = "type-escapes";
```

## Not reported

### A module augmentation of types only

```ts
import type { TaskMeta } from "vitest";

declare module "vitest" {
  interface TaskMeta {
    typeEscapesSampleFact?: boolean;
  }
}

export type SampleMeta = TaskMeta;
```

### A declaration file of types only

```ts
export type Id = string;

export interface Entry {
  readonly id: Id;
}
```
