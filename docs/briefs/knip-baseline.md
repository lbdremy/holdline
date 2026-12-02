`knip-baseline`: `holdline knip` reads one or several Knip reports and compares their findings with the baseline:
an entry per issue type, file and symbol, with a reason. It fails on a finding outside the baseline, on an entry no
finding matches, on an entry without a reason, and on a configuration hint. Ported from phax's dead-code baseline.

## Why

Knip finds what nothing uses, and an agent that rewrites a function should delete the old one. phax runs Knip twice,
in its default mode and with `--production --strict` (which leaves the tests out, so an export only its own test uses
shows up), merges both, and holds what they find in a baseline. That logic is small and pure; holdline takes it, with
the reports given to it instead of a process it spawns.

## What phax has (read it; do not restate it)

All links are to phax at `a5bbcf4`.

- **The logic:** [`scripts/knipBaseline.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/knipBaseline.ts),
  217 lines: a finding named by its type, file and symbol, never its line; `mergeReports`, `compare`, `prune`.
- **The runner:** [`scripts/knip-baseline.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/knip-baseline.ts),
  and its own reporter,
  [`scripts/knip-reporter.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/knip-reporter.ts).
- **The tests:** [`tests/unit/knipBaseline.test.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/tests/unit/knipBaseline.test.ts).
- **The decisions:** phax's brief [`knip-production`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/briefs/knip-production.md).

## Settled (do not reopen)

1. **Several reports, one comparison:** a report on stdin, or several with `--report <file>`, each finding counted
   once.
2. **A configuration hint fails**, as in phax: a hint means Knip is not reading the project as configured.
3. **Same commands and exit codes as Oxlint's:** `check`, `prune`, `init`; 0, 1, 2.
4. **The same entry shape for the parts both share:** the reason, the file, the order the file is written in.

## Open questions

- **Knip's own JSON reporter or ours.** phax uses a reporter of its own, which Knip loads; a reporter couples holdline
  to Knip's reporter interface, as a wrapper would couple it to Knip's flags. Knip's `--reporter json` is a public
  format: does it carry everything the comparison needs (the type, the file, the symbol, the hints)?
- **A finding Knip gives no symbol for** (an unused file, an unlisted dependency): what names it.
- **The Knip versions the report schema accepts.**

## Out of scope

- The check against the git base (`shrink-against-base`).
- Running Knip.
