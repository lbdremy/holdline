`drop-tsconfig-split`: `holdline tsconfig split` goes; the last release that has it, 0.3.0, is what splits an old
`tsconfig-baseline.json`.

## Why

`holdline tsconfig split` was a migration command, for a project to run once when it moved from holdline 0.2.0 to 0.3.0
(`tsconfig-baseline-per-config`). It was never meant to stay. It is also the only command without `--json`, and the only
reason the copy of the command library under `src/commands/` has a `jsonless` option. `@lbdremy/command-contract` 0.1.0
has no such option, so `command-contract-package` cannot land while the command is there.

The maintainer chose on 2026-12-28 to drop the command, rather than give it a JSON answer or add `jsonless` to the
package.

## What exists (read it; do not restate it)

- The command: `src/core/tsconfig/split.command.ts` and its test, `splitCommand` in `src/cli/tsconfig.command.ts`, its
  wiring in `src/cli/tsconfig.composition.ts`, `renderSplit` in `src/cli/tsconfig.render.ts`, `splitClosingLines` in
  `src/cli/lines.contract.ts`, `src/cli/tsconfigSplit.test.ts`, and `removeBaseline` in
  `src/adapters/system/baselineFile.ts`.
- What sends people to it: `LEGACY_REFUSAL` and `legacyRefusalAt` in `src/core/tsconfig/configBaseline.logic.ts`; the
  help of `tsconfig check`, `init`, `prune` and `raise`; `docs/tsconfig.md` ("Upgrading from 0.2.0"); `docs/formats.md`.
- What is generated from the commands: `holdline.usage.kdl` and `docs/cli/reference.md`.
- Tests that run `split` to prepare a project: search `src/` for it.

## Settled (do not reopen)

1. The command is removed, with the code, the tests and the helpers that only it used. `holdline tsconfig split` is then
   refused as any unknown command is, with 64. No alias, no deprecation period.
2. `check`, `init`, `prune` and `raise` still refuse an old file listing configurations other than `tsconfig.json` alone,
   with the same reason `legacy-baseline` and the same exit code 2. An old base is still read per configuration, and an
   old file that lists only `tsconfig.json` still needs nothing.
3. Those refusals, those helps and the documentation give the command that still splits:
   `npx @lbdremy/holdline@0.3.0 tsconfig split`. It was run on 2026-12-28 on a file of two configurations, from the
   published 0.3.0, and split it. The version is exact: 0.3.0 is the last release with the command.
4. "Upgrading from 0.2.0" stays in the documentation, with that command, its output and its order of steps.
5. No format changes: `tsconfig-baseline`, `tsconfig-answer`, their frozen shapes and the history lock stay as they are.
6. The change is breaking, and the release notes of the next release say it.

## Out of scope

- `jsonless` and the rest of `src/commands/`: they go with `command-contract-package`.
- The archived specs, plans and briefs, and the notes of past releases, which say what was true.
- Any other command, option or answer.
