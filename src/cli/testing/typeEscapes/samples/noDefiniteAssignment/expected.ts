// The lines no-definite-assignment reports on each of its samples, sorted and 1-based, none for a
// passing sample. Each sample is named by its URL: Oxlint reads it from the disk, no code imports it.
export const expected: readonly (readonly [URL, readonly number[]])[] = [
  [new URL("./fails/field.ts", import.meta.url), [3]],
  [new URL("./fails/variable.ts", import.meta.url), [3]],
  [new URL("./passes/field.ts", import.meta.url), []],
  [new URL("./passes/optionalField.ts", import.meta.url), []],
  [new URL("./passes/variable.ts", import.meta.url), []],
];
