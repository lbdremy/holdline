<!-- Generated from the samples of type-escapes/no-definite-assignment — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->

# type-escapes/no-definite-assignment

Reports a variable or a class field declared with a definite-assignment `!`.

## A class field declared with `!`

Refused:

```ts
export class Server {
  public port!: number;

  public listen(port: number): void {
    this.port = port;
  }
}
```

> `port` carries a definite-assignment ! the compiler takes on trust. Set the value where it is declared or in the constructor, or make it optional; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
export class Server {
  public port: number;

  public constructor(port: number) {
    this.port = port;
  }

  public listen(port: number): void {
    this.port = port;
  }
}
```

## A variable declared with `!`

Refused:

```ts
let ready!: boolean;

export function start(): void {
  ready = true;
}

export const isReady = (): boolean => ready;
```

> `ready!: boolean` carries a definite-assignment ! the compiler takes on trust. Set the value where it is declared or in the constructor, or make it optional; an accepted one is an oxlint-baseline.json entry, not a directive.

Written without the escape:

```ts
let ready = false;

export function start(): void {
  ready = true;
}

export const isReady = (): boolean => ready;
```

## Not reported

### An optional class field

```ts
export class Server {
  public port?: number;

  public listen(port: number): void {
    this.port = port;
  }
}
```
