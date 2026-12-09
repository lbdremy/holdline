`release-cycle`: between two releases, `package.json` names the version being prepared, and a format changed during the
cycle takes that version as its stamp. `pnpm release:cut` releases it in one command: it freezes the shapes the cycle
changed, writes the release notes, checks everything, commits, tags and pushes, then opens the next version. As phax
does, lighter.

## Why

holdline 0.1.0 shipped on 2026-12-09 without its shapes frozen: `docs/formats.md` promises that a released shape is
kept in a module of its own and locked in `history.lock.json`, and the release did nothing of it, so the lock stayed
empty until a fix froze 0.1.0 by hand. Every step of that release was done by hand: the version in `package.json`, the
notes in `docs/releases/0.1.0.md`, the tag. Each next release repeats them, and each forgotten step is a promise to
users broken silently: a released shape edited in place, a file stamped with a version that never shipped, notes that
miss a change.

A stamp is the release at which a format's shape took its form. Today nothing tells a contributor which stamp a change
takes before the release exists; `scripts/release/preflight.sh` only refuses, at release time, a stamp above the
version.

## What exists (read it; do not restate it)

phax at `ab675a01`:

- `scripts/release-open.ts`: opens a version (the manifests' `version`, the stamps the opened version gives a format's
  `next` snapshot).
- `scripts/release-cut.ts`: cuts the opened version (renames each `next` snapshot to the release's, regenerates the
  current shapes, appends the release ledger, writes `docs/releases/<X.Y.Z>.md` from the commits since the previous
  tag).
- `scripts/release.sh <X.Y.Z>`: cut, regenerate, run the whole suite, commit, tag, push, then open the next minor and
  push it; `--rehearse` (cut and open in the working tree, no commit, run by CI on every change) and `--open <X.Y.Z>`.

holdline on `main`:

- The history: `src/contracts/frozen/<format>/v<X.Y.Z>.ts`, `history.lock.json`, `src/contracts/testing/history.ts`
  (`checkHistory`, `digestOf`), `src/contracts/history.test.ts`; `docs/formats.md`, "Across upgrades".
- The release: `.github/workflows/release.yml` (on a pushed tag: preflight, checks, publish with provenance, site,
  GitHub Release), `scripts/release/preflight.sh`, `docs/release.md`, `docs/releases/0.1.0.md`.
- The formats' stamps live in each definition (`src/contracts/*.ts`), and every written file's `$schema` names one.

## Settled (do not reopen)

1. **An opened version.** Between releases `package.json`'s `version` is the version being prepared, never one already
   published.
2. **`pnpm release:cut`** releases the opened version, run by the maintainer on an up-to-date `main`: it freezes every
   shape the cycle changed and locks it, writes `docs/releases/<X.Y.Z>.md`, regenerates what derives from the shapes
   and the commands (JSON Schemas, usage spec, CLI reference), runs every check, commits, tags `v<X.Y.Z>` signed with
   the maintainer's key, and pushes the commit and the tag. Then it opens the next version, commits and pushes that
   too. The pushed tag starts the release workflow, unchanged.
3. **`pnpm release:open <X.Y.Z>`** stays, to re-open by hand when the cycle turns out bigger or smaller than the opened
   version says.
4. **Nothing is committed, tagged or pushed when a check fails** during a cut.
5. **The tag stays signed by the maintainer**, from their machine: no workflow creates a tag.
6. **Not taken from phax:** the release ledger, the docs site serving every release's schemas (unpkg serves every
   published version), staged publishing.

## Open questions

- **How a changed shape gets its stamp.** A contributor who edits a released shape: either the history check refuses
  until the format's stamp is the opened version (a new shape in a new module, the old one frozen, an upgrade written),
  or a format keeps a `next` shape that the cut freezes under the opened version, as phax's snapshots do.
- **The version opened after a cut:** the next minor, as phax, or the next patch; before 1.0, whether a change to a
  format or a command forces a minor.
- **The notes:** written by the cut from the commit subjects since the previous tag (grouped how), or a skeleton the
  maintainer completes before the cut, checked non-empty.
- **The rehearsal:** CI rehearsing a cut and an opening on every pull request, as phax's `--rehearse`, so that a test
  that holds only until the next release fails now; at what cost in CI time.
- **The push:** straight to `main` (the maintainer bypasses the ruleset, as for doc commits), or a release pull request
  the maintainer merges before the tag.
- **0.1.0's cycle:** opening 0.2.0 right after this lands, and how the already-published 0.1.0 is recorded (its notes,
  its frozen shapes).

## Out of scope

- The release workflow on the tag, which stays as it is.
- What makes 1.0 (a ROADMAP item of its own).
- Changing a format: this item gives the cycle a format change will go through, it changes none.
