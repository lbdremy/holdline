// The lines no-assertion-function reports on each of its samples, sorted and 1-based, none for a
// passing sample. Each sample is named by its URL: Oxlint reads it from the disk, no code imports it.
export const expected: readonly (readonly [URL, readonly number[]])[] = [
  [new URL("./fails/arrow.ts", import.meta.url), [2]],
  [new URL("./fails/functionDeclaration.ts", import.meta.url), [9]],
  [new URL("./fails/method.ts", import.meta.url), [9]],
  [new URL("./passes/arrow.ts", import.meta.url), []],
  [new URL("./passes/bodylessSignature.ts", import.meta.url), []],
  [new URL("./passes/functionDeclaration.ts", import.meta.url), []],
  [new URL("./passes/method.ts", import.meta.url), []],
];
