// The format `tsconfig-resolved`: the configuration `tsc --showConfig -p <config>` prints, read and
// never written, so never stamped. holdline reads its `compilerOptions`: each option of the
// strictest set, `strict`, `declaration` and `composite` as a boolean when set, and every other
// option kept as it is, so that the core reads every boolean option the pipe sets. Every other
// top-level field is ignored. `accepts` names the tsc releases whose output is recorded under
// src/contracts/testing/tsconfigResolved/, the lowest to the highest.
import { Schema } from "effect";
import type { ReadDefinition } from "./format.js";

const Flag = Schema.optionalKey(Schema.Boolean);

/** The options holdline judges or reads to judge, each a boolean when the configuration sets it. */
const JudgedOptions = Schema.Struct({
  strict: Flag,
  noImplicitAny: Flag,
  strictNullChecks: Flag,
  strictFunctionTypes: Flag,
  strictBindCallApply: Flag,
  strictPropertyInitialization: Flag,
  strictBuiltinIteratorReturn: Flag,
  useUnknownInCatchVariables: Flag,
  alwaysStrict: Flag,
  noUncheckedIndexedAccess: Flag,
  exactOptionalPropertyTypes: Flag,
  noPropertyAccessFromIndexSignature: Flag,
  noImplicitOverride: Flag,
  noImplicitReturns: Flag,
  noFallthroughCasesInSwitch: Flag,
  noUnusedLocals: Flag,
  noUnusedParameters: Flag,
  allowUnreachableCode: Flag,
  allowUnusedLabels: Flag,
  verbatimModuleSyntax: Flag,
  isolatedModules: Flag,
  erasableSyntaxOnly: Flag,
  noUncheckedSideEffectImports: Flag,
  forceConsistentCasingInFileNames: Flag,
  skipLibCheck: Flag,
  isolatedDeclarations: Flag,
  declaration: Flag,
  composite: Flag,
});

const TsconfigResolvedShape = Schema.Struct({
  compilerOptions: Schema.StructWithRest(JudgedOptions, [
    Schema.Record(Schema.String, Schema.Unknown),
  ]),
});

/** The definition `holdline.ts` registers. */
export const tsconfigResolved: ReadDefinition<"tsconfig-resolved", typeof TsconfigResolvedShape> = {
  name: "tsconfig-resolved",
  shape: TsconfigResolvedShape,
  accepts: "tsc 7.0.2",
};
