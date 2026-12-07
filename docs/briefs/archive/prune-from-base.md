> Retired 2026-12-07: delivered by `oxlint-baseline` (#14) and `strictest-tsconfig` (#18). `prune` reads the baseline
> committed at `--base <ref>` (by default `HEAD`), never the file on disk, capped by `HEAD`'s; the flag is `--base`, not
> `--from`. `init` refuses an existing file, and `check` from a revision is left to `shrink-against-base`.

`prune-from-base`: `prune` takes the baseline from a git revision (`--from <rev>`, by default `HEAD`) instead of
the file on disk, removes or lowers what the report no longer has, and writes the file whatever it held. What it puts
back derives from the committed baseline alone, so an edit of the file that nobody judged never survives a prune. New
in holdline; phax does not have it.

## Why

Raised by phax's maintainer on 2026-12-03, while planning phax's `gate-tolerances`
([brief](https://github.com/lbdremy/phax/blob/main/docs/briefs/gate-tolerances.md)). There, a step phax runs before
the gate is the only thing in a run allowed to write a baseline, and an agent's change to the file fails the attempt.
The maintainer wants the tool to be authoritative as well: whatever touched the baseline on disk, a prune that starts
from the last committed version rewrites it from that version and the current report.

In a phax run the step runs before the phase's work is committed, so `HEAD` in the phase worktree is the phase's base:
`git show HEAD:<baseline>` is the baseline as the run received it. phax hands nothing over; holdline reads git itself.

## Settled (do not reopen)

1. **A flag of `prune`**, not a command of its own: `oxlint -f json . | holdline oxlint prune --from HEAD`.
2. **Prune still only shrinks:** from the revision's baseline it removes or lowers, adds nothing, and writes the file
   formatted as every write of holdline is.
3. **The revision's file is read from git** (`git show <rev>:<path>`), upgraded to the current format if older, as any
   baseline is (the same reading as `shrink-against-base`).

## Open questions

- **The flag's form:** `--from <rev>` with `HEAD` as the value phax runs use, or a bare `--from-head`; whether `prune`
  defaults to it.
- **No file at the revision:** a baseline added in the change being pruned: fail, or prune the file on disk and say so.
- **`check` from a revision:** `shrink-against-base` already compares the file with the base. Whether `check --from`
  is a separate need: in a phax run the gate checks after the step pruned the file on disk, so a check from `HEAD`
  would judge against the unpruned baseline and fail on the entries just removed; outside a run (CI on a merged
  commit) disk and `HEAD` agree.
- **`init`:** it refuses when the file exists; whether `--from` means anything for it.

## Out of scope

- phax comparing a baseline's content: phax checks which protected files changed, never what is in them.
