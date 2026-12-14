`tsconfig-erasable-and-lib-check`: holdline turns on `erasableSyntaxOnly` and checks its dependencies' types
(`skipLibCheck: false`) in `tsconfig.json` and `tsconfig.test.json`, and drops the four entries of
`tsconfig-baseline.json` that hold them as debt.

## Why

`holds-itself` (2026-12-08) left three compiler options as debt in `tsconfig-baseline.json`, for both configs:
`erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck`. The ROADMAP pays each off by a change that turns the
option on, fixes what it reveals, and prunes the baseline. Two of the three cost little. Measured on 2026-12-14, each
option turned on alone:

- `erasableSyntaxOnly`: no error in `tsconfig.json`. One error in `tsconfig.test.json`, TS1294 on the `export enum` of
  `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareEnum.ts`. That sample shows that `no-ambient-value`
  does not report an enum the module defines.
- `skipLibCheck: false`: no error in `tsconfig.json`. Eleven errors in `tsconfig.test.json`, all in dependencies' types:
  `@shikijs/types` and `@shikijs/engine-oniguruma` name `WebAssembly` members, and `react-router` names DOM globals
  (`BodyInit`, `HeadersInit`, `BeforeUnloadEvent`). They come in through `site/rspress.config.ts`, which
  `tsconfig.test.json` includes, while both configs set `lib` to `ES2023` and `types` to `node`.

`isolatedDeclarations` raises 387 errors in `tsconfig.json`, 299 of them in the frozen shapes under
`src/contracts/frozen/`, which are protected. It is left to a later change.

## What exists (read it; do not restate it)

- `tsconfig.json`, `tsconfig.test.json`, `tsconfig-baseline.json`; `pnpm typecheck`, `pnpm tsconfig:check`,
  `pnpm tsconfig:prune`.
- `site/rspress.config.ts`, `site/terminal.ts`; the docs site's build (`pnpm site:build`).
- The type-escapes samples under `src/cli/testing/typeEscapes/samples/`, the tests that read them, and the page they
  generate (`pnpm gen:type-escapes-docs`, `docs/type-escapes.md`).
- `docs/tsconfig.md`, `docs/briefs/strictest-tsconfig.md`, `docs/briefs/holds-itself.md`.

## Settled (do not reopen)

1. **Both options are turned on in both configs**, and `pnpm tsconfig:prune` removes their four entries. The baseline
   keeps only `isolatedDeclarations`, for both configs.
2. **What the options reveal is fixed in the code**, never by a new entry of the baseline or a comment that silences
   the compiler.
3. **The type-escapes plugin keeps its behaviour on enums.** A sample still shows each case the rule must not report.
4. **`isolatedDeclarations` is out of scope.**

## Open questions

- **The enum sample under `erasableSyntaxOnly`.** An `enum` is not erasable syntax, so the sample cannot compile as it
  is. Options: move the samples that need non-erasable syntax out of what `tsconfig.test.json` checks and type-check
  them another way; test that case from a temporary file, as the `.d.mts` and `.d.cts` cases already are; or drop the
  case from the samples and the page.
- **The dependencies' types the site brings in.** Options: give the site's files their own config with the `DOM` lib
  and keep them out of `tsconfig.test.json`; add the `DOM` lib to `tsconfig.test.json` only; or add it to both. A DOM
  lib in the configs that cover the CLI would let the code name browser globals that do not exist in Node.
- **A new config file is a protected path** and a new member of `tsconfig-baseline.json`'s `configs`: whether the
  plan lifts the protections for the run, or the maintainer adds the file before it.

## Out of scope

- `isolatedDeclarations`, and the frozen shapes.
- The strictest set holdline ships, and `holdline tsconfig`'s behaviour.
