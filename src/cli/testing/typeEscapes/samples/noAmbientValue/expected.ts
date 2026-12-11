// The lines no-ambient-value reports on each of its samples, sorted and 1-based, none for a
// passing sample. Each sample is named by its URL: Oxlint reads it from the disk, no code imports it.
export const expected: readonly (readonly [URL, readonly number[]])[] = [
  [new URL("./fails/declarationFile.d.ts", import.meta.url), [4, 6]],
  [new URL("./fails/declareClass.ts", import.meta.url), [3]],
  [new URL("./fails/declareConst.ts", import.meta.url), [3]],
  [new URL("./fails/declareEnum.ts", import.meta.url), [3]],
  [new URL("./fails/declareField.ts", import.meta.url), [4]],
  [new URL("./fails/declareFunction.ts", import.meta.url), [2]],
  [new URL("./fails/declareGlobal.ts", import.meta.url), [4]],
  [new URL("./fails/declareModule.ts", import.meta.url), [6]],
  [new URL("./passes/declareClass.ts", import.meta.url), []],
  [new URL("./passes/declareConst.ts", import.meta.url), []],
  [new URL("./passes/declareEnum.ts", import.meta.url), []],
  [new URL("./passes/declareField.ts", import.meta.url), []],
  [new URL("./passes/declareFunction.ts", import.meta.url), []],
  [new URL("./passes/declareGlobal.ts", import.meta.url), []],
  [new URL("./passes/declareModule.ts", import.meta.url), []],
  [new URL("./passes/moduleAugmentation.ts", import.meta.url), []],
  [new URL("./passes/typesOnly.d.ts", import.meta.url), []],
];
