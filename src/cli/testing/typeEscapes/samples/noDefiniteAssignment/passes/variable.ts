// A variable set where it is declared.
let ready = false;

export function start(): void {
  ready = true;
}

export const isReady = (): boolean => ready;
