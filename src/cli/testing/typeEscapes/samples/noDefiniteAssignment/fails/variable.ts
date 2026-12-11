// A variable declared with `!`.
// The compiler lets it be read before anything sets it.
let ready!: boolean;

export function start(): void {
  ready = true;
}

export const isReady = (): boolean => ready;
