`oxlint-baseline`: `holdline oxlint` reads Oxlint's JSON report on stdin and the disable directives of the files
Oxlint linted, and compares both with the baseline: an entry per file, rule and kind, with a count and a reason. It
fails on anything past the baseline, on an entry above what the code has, on an entry without a reason, and on a
directive that names no rule. Ported from phax's lint baseline.

## Why

phax has held its lint this way since November 2026, and it caught what it was built for: a disable comment added by
an agent in a phase fails the gate until the maintainer accepts it. The logic is pure, already tested, and depends
only on Node and `oxc-parser`. What changes is how it gets the report: phax runs Oxlint itself; holdline reads the
report from a pipe.

## What phax has (read it; do not restate it)

All links are to phax at `a5bbcf4`.

- **The logic:** [`scripts/lintBaseline.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/lintBaseline.ts),
  466 lines, pure: the directives read from the comments (`oxlint-disable…` and `eslint-disable…`, kind `line` or
  `file`, the reason after ` -- `), the diagnostics read from the report (kind `diagnostic`), each counted per file and
  rule, never by line; `compare`, `prune`, `initialBaseline`.
- **The runner:** [`scripts/lint-baseline.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/lint-baseline.ts):
  the exit codes (0 nothing past, 1 past, 2 no report or a mismatch); the check that Oxlint's `number_of_files`
  equals the files holdline reads the directives of (git's tracked and untracked files, with a linted extension,
  outside Oxlint's `ignorePatterns`).
- **The tests:** [`tests/unit/lintBaseline.test.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/tests/unit/lintBaseline.test.ts).
- **The decisions:** phax's brief [`lint-baseline`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/briefs/lint-baseline.md),
  "Settled": the directive stays in the code next to what it excuses; the baseline is the permission; it only shrinks;
  no warning.

## Settled (do not reopen)

1. **The report on stdin:** `oxlint --type-aware --report-unused-disable-directives-severity=error -f json . |
   holdline oxlint check`. The flags are the user's; the README recommends these.
2. **A report that is not one fails** (exit 2): empty, not JSON, not Oxlint's format. Never read as zero findings.
3. **Same files or nothing:** when `number_of_files` differs from the files holdline lists, exit 2, so a run on part
   of the project never prunes what the rest still has.
4. **Three commands:** `check` (never writes), `prune` (lowers or drops, adds nothing), `init` (once; refuses when the
   file exists).
5. **phax's tests pass** on the port, adapted only where the input changes from a spawned process to stdin.
6. **What is phax's alone stays in phax:** the frozen modules of its schemas history.

## Open questions

- **Which files holdline lists:** phax's rule (git, the linted extensions, `ignorePatterns`) depends on Oxlint's
  configuration; Oxlint's `overrides`, nested configurations and `--ignore-path` may change what it lints. A list
  Oxlint gives itself would remove the guess: is there one in its report or in a flag?
- **`prune` from a pipe:** `prune` writes the file from the report it reads; whether it also requires a full check to
  pass first.
- **The Oxlint versions the report schema accepts**, and how the check says a field moved.
- **An exception to the whole repository** (a rule wrong for a kind of file): one directive per file with its reason,
  as phax, or an entry by glob.

## Out of scope

- The check against the git base (`shrink-against-base`).
- Running Oxlint.
