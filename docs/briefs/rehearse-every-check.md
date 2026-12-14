`rehearse-every-check`: the release rehearsal runs every check the cut runs, on the state the cut checks, so that a
failure the cut would meet is met by a pull request first.

## Why

The cut of 0.2.0 (2026-12-11) stopped three times before it released, each time cleanly, with nothing committed, tagged
or pushed, and each time on a check the rehearsal does not run:

1. `check:full`'s format check refused the JSON Schemas the cut had just regenerated, which `gen:json-schemas` wrote
   unformatted (fixed in holdline#50).
2. `audit:security` reported a high finding, `eval(` in the source of a test fixture (fixed in holdline#51). The CI
   job `security-audit` runs the same `pnpm audit:security` and had passed on the pull request that brought the fixture
   (holdline#44): the code scan found on the maintainer's machine what it did not find on CI.
3. A test that compares `tsc`'s file list failed when the shell had entered the checkout through a symbolic link
   (fixed in holdline#50).

`pnpm release:cut --rehearse`, which CI runs on every pull request, freezes, completes the notes, regenerates, opens
the next minor, then runs only `typecheck` and `test`. The cut runs six checks on the frozen and regenerated state:
the preflight, `check:full`, `audit:security`, `site:build`, `build` and the package verification. The `ci` job runs
most of them, but on the pull request's state, not on the state the cut produces.

## What exists (read it; do not restate it)

- `src/release/testing/cut.ts` (`releaseChecks`, `runChecks`), `rehearsal.ts` (`rehearse`, `rehearseSteps`),
  `releaseCut.ts`; their tests beside them.
- `.github/workflows/ci.yml` (jobs `ci` and `rehearsal`), `.github/workflows/security.yml` (`security-audit`),
  `scripts/security/code-scan.sh`.
- `docs/release.md` ("The rehearsal").

## Settled (do not reopen)

1. **The rehearsal runs the cut's checks on the cut's state**, after freezing, completing the notes and regenerating,
   and before opening the next minor, then `typecheck` and `test` after the opening as today.
2. **A check the rehearsal runs is the same command the cut runs**, from the same list, so that the two cannot drift.
3. **It still commits, tags and pushes nothing**, and puts back every file it wrote.
4. **CI rehearses on every pull request and push to `main`**, as today.

## Open questions

- **Every check, or a subset in CI.** All six (the site's build, the package's build and its verification cost
  minutes) or the ones the `ci` job does not already run on the same state; whether a local `--rehearse` runs them all.
- **The preflight during the rehearsal**, which compares a tag with `package.json`'s version: run it against the
  opened version as the cut does.
- **The code scan that differed between macOS and CI**: why `security-audit` passed on holdline#44 when the local
  audit refused it, and whether the scan must give the same verdict on both (a `grep` that reads `\w` differently).
- **The time it adds** to every pull request, and whether the `rehearsal` job then replaces part of the `ci` job.

## Out of scope

- What the cut does, its order, its rollback and its refusals.
- The release workflow on the tag.
