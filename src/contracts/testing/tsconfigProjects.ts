// The fixture projects whose `tsc --showConfig` output is recorded under tsconfigResolved/<release>/,
// as text: each a record from a file's path to its content, with a source file so that tsc finds an
// input. They are written in a temporary folder by the tests, never in the repository.

/** What a project needs beside its configurations: one source file for tsc to find. */
const SOURCE = { "src/index.ts": "export const one = 1;\n" };

/** holdline's own tsconfig.json, byte for byte as committed on 3 December 2026. */
const HOLDLINE_OWN = `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2023"],
    "types": ["node"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "noImplicitReturns": true,
    "useUnknownInCatchVariables": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noPropertyAccessFromIndexSignature": true,
    "noUncheckedSideEffectImports": true,
    "allowUnreachableCode": false,
    "allowUnusedLabels": false,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "src/**/*.test.ts", "src/**/testing/**"]
}
`;

/** A configuration setting `strict: true` and every other option of the strictest set at its
 *  strictest, emitting declarations. */
const STRICTEST = `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noPropertyAccessFromIndexSignature": true,
    "noImplicitOverride": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "allowUnreachableCode": false,
    "allowUnusedLabels": false,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "erasableSyntaxOnly": true,
    "noUncheckedSideEffectImports": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": false,
    "declaration": true,
    "isolatedDeclarations": true
  },
  "include": ["src"]
}
`;

/** A configuration beneath the strictest one, turning `noUnusedLocals` off. */
const WEAKENED = `{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "noUnusedLocals": false
  }
}
`;

/** A recorded project: its files, and the configuration whose resolved form is recorded. */
interface RecordedProject {
  readonly files: Readonly<Record<string, string>>;
  readonly config: string;
}

/** The recorded projects, by the name of their recording. */
export const tsconfigProjects = {
  holdlineOwn: { files: { ...SOURCE, "tsconfig.json": HOLDLINE_OWN }, config: "tsconfig.json" },
  strictest: { files: { ...SOURCE, "tsconfig.json": STRICTEST }, config: "tsconfig.json" },
  weakenedBeneath: {
    files: { ...SOURCE, "tsconfig.json": STRICTEST, "tsconfig.test.json": WEAKENED },
    config: "tsconfig.test.json",
  },
} as const satisfies Readonly<Record<string, RecordedProject>>;

/** The name of a recorded project. */
export type RecordedName = keyof typeof tsconfigProjects;
