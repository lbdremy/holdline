# AGENTS.md

Guidance for AI agents working in this repo. Keep this file lean: the briefs under `docs/briefs/` say what holdline
is and how each part is meant to work; `ROADMAP.md` holds the open queue.

## What holdline is

A command line, published on npm, that holds a linter's or a dead-code finder's accepted findings in a committed file,
each with its reason, and fails when the code goes past it. It reads the tool's JSON report on stdin and never runs
the tool. The file only shrinks: checked against the git base, an agent may remove an entry and never add one.
Oxlint and Knip first.

## Commands

This repo uses **pnpm** (the `packageManager` field of `package.json`) and the tools `mise.toml` pins. Don't use
`npm`/`yarn` or commit a `package-lock.json`. Use the package scripts, not raw tool invocations.

- `pnpm check:full`: every check below, in order. Run it before considering work done.
- `pnpm typecheck`: TypeScript 7, over the code, the tests and the tools' configuration (`tsconfig.test.json`), then
  the docs site's files with the DOM lib (`tsconfig.site.json`).
- `pnpm test`: vitest.
- `pnpm tsconfig:check`: the compiler options of `tsconfig.json`, `tsconfig.test.json` and `tsconfig.site.json` held
  to the strictest set by `holdline tsconfig check`, against `tsconfig-baseline.json`. `pnpm tsconfig:prune` lowers
  the baseline after an option is turned on.
- `pnpm lint`: **Oxlint** (not ESLint), type-aware, every category but `nursery`, as errors, judged by
  `holdline oxlint check` against `oxlint-baseline.json`. `pnpm lint:prune` lowers the baseline after a fix.
- `pnpm format` / `format:check`: **oxfmt** (not Prettier).
- `pnpm knip`: dead code and unused dependencies, in default and `--production --strict` mode, judged by
  `holdline knip check` against `knip-baseline.json`. `pnpm knip:prune` lowers the baseline after a fix.
- `pnpm audit:security`: dependencies, secrets, code and release surface (`scripts/security/`).
- `pnpm release:cut`: releases the version `package.json` names (`docs/release.md`). The maintainer's, never an agent's.
- `pnpm release:open <X.Y.Z>`: re-opens the cycle under another version. The maintainer's, never an agent's.

## The guardrails are the maintainer's

Every check starts at its strictest, and holdline holds itself: its gates go through its own commands, against the
baselines at the root. No lint or dead-code finding is accepted; the only debt is the compiler option
`isolatedDeclarations`, which `tsconfig-baseline.json` holds, to be paid off by a later change.

- A failing check is fixed in the code. The files that hold the checks are protected paths of `phax.json` (the
  tools' configurations, the tsconfigs, `vitest.config.ts`, `guardrails.test.ts`, `wirings.test.ts`,
  `release.test.ts`, `mise.*`, the security scripts, the boundaries, `.github/`, the history lock `history.lock.json`
  and its check, the shapes released and frozen under `src/contracts/frozen/`); loosening one is the maintainer's
  decision, never a phase's.
- No comment that silences a checker: no `oxlint-disable`, no `@ts-expect-error` or `@ts-ignore`. An accepted
  exception is an entry of a baseline, with its reason, which only the maintainer adds; `*-baseline.json` are
  protected paths, and a phax run only prunes them.
- No way out of the type checker: no `as`, no `!`, no `any`. Decode what comes from outside instead.

## Architecture

Which part of the code may import which is checked by a gate of `phax.json`, on the maintainer's machine. A boundary
that fails is fixed in the code; the boundaries themselves are the maintainer's.

## Conventions

- TypeScript 7 (native compiler), ESM only, relative imports with their `.js` extension.
- File names in camelCase.
- A file's suffix names its role: `.command.ts`, `.query.ts`, `.reader.ts`, `.logic.ts` in `src/core/`;
  `.command.ts`, `.render.ts`, `.contract.ts`, `.composition.ts` in `src/cli/`; adapters under
  `src/adapters/system/` or `src/adapters/engines/`.
- Each test sits beside the code it tests, as `<name>.test.ts`.

## Documentation

Follow the `write-docs` skill (`.claude/skills/write-docs/`) when you write or change a docs page, the README, release
notes, a command's help or an error message. It has rules for every page and one file per type of page. When a change
touches a paragraph, rewrite the whole paragraph instead of inserting the new detail into a sentence.

## Specs and plans

A brief under `docs/briefs/` becomes a spec, then a plan, through phax. Author them headless, never by filling a
skeleton by hand, unless the maintainer asks for manual authoring:

- `phax artifact new spec <slug> --headless --brief <file|->` writes and commits the spec and its sidecar.
- `phax artifact decide <spec> --verdicts <file|-> --by operator` records the maintainer's verdicts on the open
  questions; `phax artifact approve <spec> --by operator` approves it. Each commits.

## Git

- When the user asks to commit doc-only changes (files under `docs/`) or pure text files (e.g. `AGENTS.md`,
  `ROADMAP.md`) while on `main`, commit directly on `main`; do not create a branch first. The branch-first rule still
  applies to code and configuration changes.
