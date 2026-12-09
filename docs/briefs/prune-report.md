`prune-report`: what `holdline <tool> prune` reports is measured against the file it overwrites, not against the
baseline it starts from. A reader of the answer learns what left the file, why, and what the file holds now.
Raised by the code review of `strictest-tsconfig` (F4, deferred 2026-12-06).

## Why

`prune --base <ref>` starts from the baseline committed at the base, caps it by the one committed at `HEAD`, lowers it
to what the code has, and overwrites the baseline file. Its answer is computed against the base, so it misleads on
three counts, for Oxlint, Knip and TypeScript alike:

- `dropped` may name an entry `HEAD` had already removed: nothing left the file, yet the answer says it did.
- An entry the file holds and the base does not (added since the base, committed at `HEAD` or only in the working
  copy) is erased without a word. That is the one change a maintainer most needs to see, since `prune` runs before
  every gate in a phax run.
- `baseline` (under `--json`) counts the base's entries before pruning, not what the written file holds.

With `--base HEAD`, the usual call, the base and `HEAD` are the same commit and only the working copy can differ; with
`--base origin/main`, all three can.

## What exists (read it; do not restate it)

- `src/core/{oxlint,knip,tsconfig}/prune.command.ts`: each reads the base's and `HEAD`'s committed baselines, never the
  working copy, and answers `pruned` (`base`, and `lowered`/`dropped` for Oxlint, `dropped` for Knip and TypeScript)
  with `baseline` set to the base's size. `src/core/baseline/prune.logic.ts` computes `lowered` and `dropped`.
- The answers' contracts: `src/contracts/checkAnswer.ts`, `knipAnswer.ts`, `tsconfigAnswer.ts`. The last two already
  say in their comments that an entry `HEAD` holds and the base does not is erased without being listed.
- The renders: `src/cli/{oxlint,knip,tsconfig}.render.ts` (`✓ pruned <file> from <base>: 1 lowered, 1 dropped`, then
  one row per entry).
- The docs: `docs/oxlint.md`, `docs/knip.md`, `docs/tsconfig.md` ("Prune after …"), `docs/tsconfig.md` stating
  today's meaning, `docs/formats.md`, `docs/against-the-base.md` (prune before the gate).

## Settled (do not reopen)

1. **What `prune` writes does not change.** The written file is still the base's entries, capped by `HEAD`'s, lowered
   to the code. Only the report changes.
2. **The reference is the file `prune` overwrites.** What is reported as gone or lowered is measured against it.
3. **"Gone" is split by cause**: an entry no longer needed (the code no longer has it), and an entry that is not at
   the base or not at `HEAD` (erased by the base or the cap, not by a fix).
4. **The answer gives the written file's size**, not the base's.
5. **The formats are not yet published**: the answers' shapes change in place at their stamp 0.1.0.

## Open questions

- **Which file is "the file it overwrites".** The working copy of the baseline (what is really overwritten, and the
  only place an uncommitted addition shows) or the one committed at `HEAD`. Reading the working copy adds an input
  `prune` never read: what happens when it is missing, unreadable or holds two entries for one key.
- **The causes, exactly.** "Not at the base" and "not at `HEAD`" may be one category or two. For Oxlint, a lowered
  count has the same causes (the code, the base's count, `HEAD`'s count) and may need the same split.
- **The keys.** Whether `pruned` keeps `lowered` and `dropped` with a cause on each item, or gets one list per cause;
  whether the written file's size goes on `baseline` (meaning changed) or on `written` (as `init` answers it).
- **The text.** The header line and the rows of each cause, the same for the three tools.
- **One pull request or three.** The ROADMAP's rule is one tool per pull request; the change is the same report for
  the three tools, and `shrink-against-base` departed from the rule for that reason.

## Out of scope

- What `prune` writes, how it caps and lowers, and its refusals beyond any the working copy adds.
- `check`'s answer, and the growth comparison of `shrink-against-base`.
- The npm release.
