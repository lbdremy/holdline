`tsconfig-isolated-declarations`: holdline pays its last compiler-option debt, `isolatedDeclarations`, and empties
`tsconfig-baseline.json` and `tsconfig.test-baseline.json`.

## Why

`holds-itself` (2026-12-08) left three compiler options as debt. `tsconfig-erasable-and-lib-check` (holdline#62) paid
two; `isolatedDeclarations` is the last, one `debt` entry in `tsconfig-baseline.json` and one in
`tsconfig.test-baseline.json`. holdline asks it of every configuration that emits declarations, and does not hold
itself to it.

Measured on 2026-12-22, on `main` after 0.3.0, `isolatedDeclarations: true` in `tsconfig.json`:

- `tsconfig.json`: 445 errors. 415 are TS9013 ("Expression type can't be inferred"), almost all on the fields of Effect
  schemas (`Schema.Struct({ strict: Flag, … })`); 23 are TS9010 (an exported variable without a type); a few TS9016,
  TS9017, TS9019, TS9021 (shorthand properties, non-const arrays, an `extends` clause with an expression in
  `src/commands/contract/define.ts`).
- Of the 445, 357 are in the frozen modules under `src/contracts/frozen/`: `tsconfig-answer` 148 (0.1.0, 0.2.0,
  0.3.0), `check-answer` 99, `knip-answer` 75, `tsconfig-baseline` 11, `knip-report` 11, `oxlint-baseline` 7,
  `knip-baseline` 6. The 0.3.0 cut added 58 since 2026-12-14.
- The other 88 are in the current contracts (`tsconfigResolved.ts` 30, `knipReporterInput.ts` 25, `holdline.ts` 10,
  `oxlintReport.ts` 6, `index.ts` 3), `src/cli/*.contract.ts` (8), `src/commands/contract/define.ts` (4), and one each in
  `src/core/tsconfig/strictest.logic.ts` and `src/cli/tools.composition.ts`.
- `tsconfig.test.json` (it extends `tsconfig.json`, so it emits declarations in holdline's eyes though it sets
  `noEmit`): 544, the same 445 plus 99 in test helpers (`src/cli/testing`, `src/contracts/testing`,
  `src/commands/testing`, `src/release/testing`) and `vitest.config.ts`.

The frozen modules are the hard part. `history.lock.json` locks each one by the sha256 of its source text, and the
history check refuses any change to it: a type annotation is a change. The release cycle's promise is that a released
shape never moves.

## What exists (read it; do not restate it)

- `tsconfig.json`, `tsconfig.test.json`, `tsconfig.build.json`, their baseline files; `pnpm typecheck`,
  `pnpm tsconfig:check`, `pnpm tsconfig:prune`.
- `src/core/tsconfig/strictest.logic.ts`: `isolatedDeclarations` is asked only of a configuration where `declaration`
  or `composite` is true (`docs/tsconfig.md`). `tsconfig.site.json` sets `declaration: false` and is not asked it.
- `src/contracts/`, the frozen modules, `history.lock.json`, `src/contracts/history.test.ts` and its helpers
  (`src/contracts/testing/history.ts`); the release cycle's rules (`docs/briefs/formats-and-stamps.md`,
  `docs/release.md`).
- What the package publishes: `@lbdremy/holdline/schemas` and its declarations, `tsconfig.build.json`.

## Settled (do not reopen)

1. `isolatedDeclarations` stays in the strictest set holdline asks of others; this brief is about holdline holding
   itself to it.
2. No checker-silencing comment, no `as`, no `any`; the fixes are type annotations.
3. A released shape does not move: whatever happens to the frozen modules' text, the shape each exports, its JSON
   Schema and what it reads stay exactly as released.

## Open questions

- **The frozen modules.** Annotate them, which changes their locked text: re-lock them once, by the maintainer, with a
  check that the shapes and JSON Schemas are unchanged; or change what the lock digests (the derived JSON Schema, or
  the text with its types erased) so an annotation is not a change. Or keep `isolatedDeclarations` off with an
  accepted reason that is not `debt`, and say why.
- **`tsconfig.test.json`.** It never emits. Set `declaration: false` there, as `tsconfig.site.json` does, so the option
  is not asked of it and its entry goes; or keep it held and annotate the test helpers too.
- **How an Effect schema is annotated.** Most errors are schema fields. Whether each exported schema gets an explicit
  type (`Schema.Struct<{ … }>`), whether its fields are pulled into annotated constants, or another form that keeps a
  schema written once; and whether the same form is applied to the frozen modules if they are annotated.
- **Splitting.** The current code first and the frozen modules after, or in one change.

## Out of scope

- Which options the strictest set holds, and what holdline asks of other projects.
- Oxlint and Knip.
- Changing any released shape.
