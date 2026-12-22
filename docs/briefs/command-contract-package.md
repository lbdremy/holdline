`command-contract-package`: holdline's command line runs on the published `@lbdremy/command-contract` instead of the
copy of phax's command library under `src/commands/`, and the copy goes.

## Why

`command-contracts` (2026-12-03, holdline#5) copied phax's command library whole into `src/commands/`, held to
holdline's rules. The library has since been extracted into its own package, `@lbdremy/command-contract`
(the `lbdremy/command-contract` repository, 0.1.0). The copy and the package now diverge, and holdline needs what only
the package has:

- A command's `manual`, a Markdown text written by hand, which the usage spec writes as the command's `help_md` and
  the reference shows. The ROADMAP's item "The commands' manual" waits on it.
- Whatever the package fixed of the copy's hidden assertions (ROADMAP, "The copy's remaining hidden assertions":
  `requiredOf` in `src/commands/contract/define.ts`, the overloads looser than their signatures).

The maintainer chose on 2026-12-22 to depend on the package rather than port its changes into the copy, so the copy
stops diverging.

## What exists (read it; do not restate it)

- The copy: `src/commands/` (`contract`, `commander`, `refusal`, `testing`), its conformance suite, and what of
  holdline imports it (`src/cli/main.ts`, `src/cli/*.command.ts`, `src/cli/base.command.ts`, tests).
- The package: the `lbdremy/command-contract` repository and its published tarball (its README, `src/index.ts`, its entries `.`, `./conformance`,
  `./commander`, its `CHANGELOG` or release notes); `effect` is its peer dependency, `commander` its dependency.
- What names the copy in holdline's tooling: `knip.json` (entries and ignores), `.oxlintrc.json` (overrides for
  `src/commands/**`, the named `any`s of `command.ts` and `define.ts`), `steme.package.json` (the `commands` scope),
  `tsconfig.json`, the architecture gate in `phax.json`.
- holdline's surface that the copy produces: `holdline.usage.kdl`, `docs/cli/reference.md`, the commands' help, exit
  codes and JSON answers, `--json-schema`, `--usage`.

## Settled (do not reopen)

1. holdline depends on `@lbdremy/command-contract`, published on npm, at an exact version; `src/commands/` is deleted.
   The dependency is installed as any other, under pnpm's minimum release age: never bypassed without the maintainer.
2. holdline's surface does not change: every command, argument, flag, exit code, message, JSON answer and the usage
   spec stay as they are, byte for byte where the tests pin them, unless the package's own behaviour differs and the
   spec names each difference.
3. The package's conformance suite runs against holdline's program, as the copy's does today.
4. The manuals themselves (`manual` on each command) are a later change, once this lands.
5. The tooling's references to the copy go with it; a guardrail loosened to make room is the maintainer's decision.

## Open questions

- **The differences.** Every place where the package's API or behaviour differs from the copy, and for each, whether
  holdline adapts its code or the difference is a change of surface for the spec to name.
- **What holdline adds to the copy** that the package lacks (holdline-specific helpers, `src/commands/testing`), and
  where it goes.
- **The tooling.** What replaces the `commands` scope in steme's boundaries, the knip entries and the Oxlint
  overrides, and whether the named `any`s leave with the copy.
- **The copy's hidden assertions.** Which the package fixed; the ROADMAP item closes, or keeps what is left.

## Out of scope

- Writing the commands' manuals.
- Any change to the package itself; a gap found in it is written down for the package, not patched in holdline.
