`tsconfig-prune-chain`: `holdline tsconfig prune`, run once per configuration one after another, keeps what each run
dropped, so that a project with several configurations lowers its baseline in one pass.

## Why

`tsconfig-baseline.json` lists several configurations, and `holdline tsconfig prune` lowers the entries of the one that
`--project` names. It starts from the baseline committed at the base, capped by the one at `HEAD`, and it overwrites the
whole file without reading the working copy (`docs/tsconfig.md`, "Prune after a fix"). So when the prunes of several
configurations run one after another, each one rewrites the file from the commit, and only the last one counts.

The `tsconfig-erasable-and-lib-check` run met this on 2026-12-14. Its phase turned `erasableSyntaxOnly` on in
`tsconfig.json`, which `tsconfig.test.json` extends. phax's `prune-tsconfig` step then ran three prunes:

```
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
  tsconfig.json  erasableSyntaxOnly
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.test.json, 1 dropped
  tsconfig.test.json  erasableSyntaxOnly
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.site.json, 0 dropped
```

The file ended as it was at `HEAD`, both entries back. The gate's check then refused it: `✗ no longer needed — run
holdline tsconfig prune`. The run cannot get past this, since only the prune step may write the baseline.

Every documented way of pruning several configurations chains them this way: holdline's own `pnpm tsconfig:prune`, its
phax `prune-tsconfig` step, and the phax example in `docs/tsconfig.md`. So every project with two configurations, a
`tsconfig.json` and a `tsconfig.test.json` being the common case, loses all but the last prune.

## What exists (read it; do not restate it)

- `src/core/tsconfig/prune.command.ts` and `baseline.logic.ts` (`prunedBaseline`), their tests; `src/cli/tsconfig.*`.
- `docs/tsconfig.md` ("Prune after a fix", the phax example), `docs/against-the-base.md`.
- The prunes of Oxlint and Knip (`src/core/oxlint/prune.command.ts`, `src/core/knip/prune.command.ts`), which hold one
  baseline per tool and do not meet the problem.
- `package.json` (`tsconfig:prune`), `phax.json` (`prune-tsconfig`).

## Settled (do not reopen)

1. **Prune still only lowers.** It adds no entry, raises no count, changes no reason and lists no configuration that the
   baseline at `HEAD` does not hold, whatever the working copy says.
2. **An entry added or edited by hand and not committed is still erased**, as today.
3. **The prunes of several configurations, run one after another in any order, give the same file** as pruning each
   from `HEAD` and keeping every drop.
4. **The answer format** (`tsconfig-answer`) changes only if the spec shows it must; a change follows the release
   cycle's rules for formats.

## Open questions

- **Where prune starts for the configurations it does not name.** Options: from the working copy, held to `HEAD` (an
  entry `HEAD` does not have is dropped, a reason `HEAD` does not give is put back); keep reading only the commit but
  let one call prune several configurations; or something else the spec finds.
- **A working copy that cannot be read** (missing, unparsable, another format): refuse, or fall back to the commit.
- **What the answer and the output say** about the entries of other configurations that the working copy had already
  dropped.
- **The docs**: `docs/tsconfig.md`'s sentence "never the file in your working copy" changes, and whether Oxlint and Knip
  say anything about it.

## Out of scope

- The prunes of Oxlint and Knip.
- `check`, `init` and `raise`.
- The `tsconfig-erasable-and-lib-check` run, which runs again from `main` once this lands: its phases run holdline
  from their own source.
