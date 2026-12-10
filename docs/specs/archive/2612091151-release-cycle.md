---
status: Completed
date: 2026-12-09
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-09
  baseline: 79b08f3
---
# The release cycle: an opened version, and `pnpm release:cut`

## 1. Context

holdline 0.1.0 was published on 2026-12-09 from a tag pushed by hand. Every step was manual: the maintainer set `package.json`'s `version`, wrote `docs/releases/0.1.0.md` in a pull request, then signed and pushed `v0.1.0`. The release workflow ran the preflight, the checks, the publish, the site deployment and the GitHub Release. The preflight checks that the tag names the manifest's version, that no JSON Schema's `$id` is stamped above it, and that the notes are not empty.

`docs/formats.md` promises a history for the written formats. A stamp is the release at which a format's shape took its form. From the first release on, the shape of each released stamp lives in its own module, `src/contracts/frozen/<format>/v<X.Y.Z>.ts`, and `history.lock.json` locks the digest of that module's text. A change to a format is a new shape under a new stamp, and the new stamp's module exports the upgrade from the stamp before. The history check (`checkHistory`, run by `src/contracts/history.test.ts`) enforces this for every stamp the lock records. While the lock records nothing, a separate test holds every written format at 0.1.0.

On `main` at f3dc95b the lock is still `{ "formats": {} }` and no frozen module exists. The brief names a hand fix that freezes 0.1.0. Each format's definition carries its stamp as a literal (`stamp: "0.1.0"`) and defines its shape in place. `package.json` still names 0.1.0, the version already published.

phax, which holdline follows here, releases with three scripts. One opens a version, one cuts it (snapshots renamed, notes written from the commits), and one wrapper cuts, checks, commits, tags, pushes and opens the next minor. The wrapper has a `--rehearse` mode that CI runs on every change.

Ground read:

- `docs/briefs/release-cycle.md` — The brief: what is settled (an opened version, `pnpm release:cut`, `pnpm release:open`, nothing committed on a failed check, a maintainer-signed tag, what is not taken from phax) and the six open questions.
- `docs/formats.md` — "The stamp" and "Across upgrades": a stamp is the release at which a shape took its form; from the first release on, a released shape is frozen in a module of its own and locked in history.lock.json, and a change is a new shape under a new stamp.
- `history.lock.json` — On main at f3dc95b it is still `{ "formats": {} }`, and no src/contracts/frozen/ module exists: 0.1.0 is published but not locked.
- `src/contracts/testing/history.ts` — `checkHistory`, `digestOf`, `frozenModulePath` (src/contracts/frozen/<format>/v<X.Y.Z>.ts), `repositoryModules`: a locked stamp's module is pinned by the digest of its text, and a format's current shape at a locked stamp must be that module's export.
- `src/contracts/history.test.ts` — Runs the history check against the committed lock, and holds every written format at 0.1.0 while the lock records no stamp: a rule that only holds until the first release is locked.
- `src/contracts/oxlintBaseline.ts` — A written format's definition: a literal `stamp: "0.1.0"`, its shape defined in place, `frozen: []`.
- `src/contracts/testing/currentRenamed.ts` — The fixture of a changed format: the module of the current stamp exports the shape and the `upgrade` from the stamp before, which the definition takes from there.
- `src/contracts/stamp.ts` — The stamp grammar (X.Y.Z, no pre-release suffix) and `compareStamps`.
- `scripts/release/preflight.sh` — On the tagged commit: the tag names package.json's version, no JSON Schema's $id is stamped above it, docs/releases/<version>.md is non-empty.
- `.github/workflows/release.yml` — On a pushed v* tag: preflight, `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build`, `scripts/package/verify.sh`, then publish, deploy, GitHub Release from the notes. Unchanged by this spec.
- `.github/workflows/ci.yml` — The checks on every pull request and push to main, with full history (fetch-depth 0).
- `docs/release.md` — Today's release process, all by hand: set the version and write the notes in a pull request, then tag the merge commit and push the tag.
- `docs/releases/0.1.0.md` — The published 0.1.0 notes, written by hand for a user: what ships, and how to upgrade.
- `package.json` — `"version": "0.1.0"`, the published version; the generation scripts `gen:json-schemas`, `gen:usage-spec`, `gen:reference`; `check:full`.

## 2. Problem

Every step of a release is a manual step, and each one that is forgotten breaks a promise to users without anyone noticing.

- 0.1.0 shipped without its shapes frozen, so for now nothing stops a released shape from being edited in place. A user's 0.1.0 file could then be checked against a shape that never shipped.
- Between releases, nothing tells a contributor which stamp a format change takes. The only guard is the preflight, at release time, and it only refuses a stamp above the version. A change stamped with a version that will never ship (0.1.5, 0.4.0) passes every check until the tag, or ships unnoticed if it is below the version.
- `package.json` names the version already published, so "the version being prepared" exists nowhere in the repository.
- The notes are written from memory, so a format change can be missing from the notes that Dependabot and Renovate show users.
- A test that only holds until the next release, like the one holding every format at 0.1.0 while the lock is empty, fails for the first time on the release commit, which is the worst moment to find out.

## 3. Product goal

Between two releases the repository names the version being prepared. A format change takes that version as its stamp, and the checks say so to the contributor the moment the shape changes. One maintainer command, `pnpm release:cut`, releases that version: it locks the shapes the cycle stamped, completes the notes, regenerates what derives from the shapes and the commands, runs every check the release workflow will run, then commits, signs the tag, pushes, and opens the next version. When any step fails, nothing reaches the repository.

> A release is one command that either does every step or changes nothing, and between releases the repository always knows which version a change will ship in.

## 4. Terminology

- **opened version** — The version `package.json`'s `version` names between two releases: the version being prepared, never one already tagged `v<X.Y.Z>`. On the release commit itself it equals the tag that names that commit.
- **stamp** — As in docs/formats.md: the holdline release at which a written format's shape took its form, X.Y.Z, carried in every written file's `$schema`.
- **locked stamp** — A (format, stamp) that `history.lock.json` records with the digest of its module. A locked stamp is released and its module is never edited.
- **unreleased stamp** — A written format's current stamp that the lock does not record yet. It is always the opened version, and its module may still change.
- **stamp's module** — The module `src/contracts/frozen/<format>/v<X.Y.Z>.ts` that exports a format's shape at that stamp and, unless it is the format's first stamp, the `upgrade` from the stamp before. A format's current shape is its current stamp's module's export, whether that stamp is locked or not.
- **cut** — `pnpm release:cut`: the release of the opened version, from the maintainer's machine, on an up-to-date `main`.
- **opening** — Setting the next opened version: `package.json`'s `version`, a notes skeleton for it, and the restamping of unreleased stamps when there are any.
- **notes skeleton** — The notes file `docs/releases/<X.Y.Z>.md` as an opening writes it: only its title, `# holdline <X.Y.Z>`.
- **rehearsal** — `pnpm release:cut --rehearse`: a cut and an opening in the working tree with no git check, no notes check and nothing committed, tagged or pushed, followed by the type check and the tests on the result.

## 5. Functional requirements

### 5.1 The opened version is never a released one

IF `package.json`'s `version` names a version tagged `v<X.Y.Z>` on a commit other than the one checked THEN the checks SHALL fail, naming the tag and asking for a version to be opened with `pnpm release:open`.

### 5.2 An unreleased stamp is the opened version

IF a written format's current stamp is neither a locked stamp nor the opened version THEN the history check SHALL fail, naming the format, its stamp and the opened version.

### 5.3 A current shape lives in its stamp's module

IF a written format's current shape is not the export of its current stamp's module, locked or not THEN the history check SHALL fail, naming the format and the module's path.

### 5.4 An edited released shape is told its new stamp

WHEN a written format's current shape at a locked stamp differs from its module's export THE history check SHALL fail with a message naming the opened version as the stamp the change takes, the module path of that stamp, and the upgrade from the locked stamp it must export.

### 5.5 No new stamp in a patch cycle

IF a written format's unreleased stamp has a patch part other than 0 THEN the history check SHALL fail, saying that a format changes only in a minor or major release.

### 5.6 The cut starts only from a releasable state

IF `pnpm release:cut` runs off `main`, with uncommitted changes, with `main` not level with `origin/main`, with `v<X.Y.Z>` of the opened version already tagged locally or on `origin`, or where git cannot sign a tag THEN the cut SHALL refuse with exit 1 before changing any file, naming the condition.

### 5.7 The cut needs the maintainer's notes

IF `docs/releases/<X.Y.Z>.md` of the opened version is missing or holds only its title THEN `pnpm release:cut` SHALL refuse with exit 1 before changing any file, naming the file.

### 5.8 The cut locks the cycle's stamps

WHEN `pnpm release:cut` runs THE system SHALL record in `history.lock.json`, under each written format whose current stamp is the opened version, the digest of that stamp's module, leaving every stamp already locked as it is.

### 5.9 The notes list the formats the cut froze

WHEN `pnpm release:cut` freezes at least one format THE system SHALL append to `docs/releases/<X.Y.Z>.md` a `## Formats` section with one line per frozen format, naming its new stamp URL and saying that files of its older stamp are still read and that an older holdline refuses the new one.

### 5.10 The cut regenerates what derives from the shapes and the commands

WHEN `pnpm release:cut` runs THE system SHALL regenerate the JSON Schemas under `json/`, `holdline.usage.kdl` and `docs/cli/reference.md` before any check runs.

### 5.11 The cut runs what the release workflow runs

WHEN `pnpm release:cut` has frozen, written and regenerated THE system SHALL run, before committing, the release preflight for `v<X.Y.Z>` and every check the release workflow runs before it publishes: `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build` and the package verification.

### 5.12 A failed cut changes nothing

IF any step of `pnpm release:cut` fails before the push THEN the cut SHALL commit, tag and push nothing, SHALL return the working tree to the state it found, and SHALL exit 1 naming the failed step.

### 5.13 The release commit and its signed tag

WHEN every check of `pnpm release:cut` passes THE system SHALL commit the cut as `release: <X.Y.Z>` and tag that commit `v<X.Y.Z>`, annotated `holdline <X.Y.Z>` and signed with the key git is configured with.

### 5.14 The release lands whole or not at all

WHEN the release commit and its tag exist THE system SHALL push `main` and `v<X.Y.Z>` to `origin` in one atomic push, so that either both land or neither does, and SHALL exit 1 naming the refusal when the push is refused.

### 5.15 The cut opens the next minor

WHEN the release push succeeds THE system SHALL open the next minor version (X.(Y+1).0), commit it as `release: open <next>` and push it to `main`. If that push fails it SHALL say that the release is out and name the `pnpm release:open` command that completes the opening.

### 5.16 `pnpm release:open` opens a version

WHEN `pnpm release:open <X.Y.Z>` runs THE system SHALL set `package.json`'s `version` to X.Y.Z. It SHALL write the notes skeleton `docs/releases/<X.Y.Z>.md`, or, when the previous opened version's notes exist and are unreleased, move them there with their title renamed. It SHALL commit nothing.

### 5.17 Re-opening restamps the unreleased stamps

WHEN `pnpm release:open <X.Y.Z>` runs while written formats have an unreleased stamp THE system SHALL restamp each of them to X.Y.Z, moving its stamp's module to the X.Y.Z path and changing the format's stamp to X.Y.Z, so that the history check passes afterwards.

### 5.18 `pnpm release:open` refuses a released or malformed version

IF `pnpm release:open` is given a version that is not X.Y.Z, or one not above every `v<X.Y.Z>` tag, THEN it SHALL refuse with exit 1 before changing any file, naming the highest released version.

### 5.19 The rehearsal

WHEN `pnpm release:cut --rehearse` runs THE system SHALL freeze, complete the notes, regenerate and open the next minor in the working tree without the git checks, the notes check, any commit, tag or push. It SHALL then run `pnpm typecheck` and `pnpm test` on the result, return the working tree to the state it found, and exit 1 when either fails.

### 5.20 0.1.0 is recorded as released

The repository SHALL record 0.1.0 as released: every written format has its 0.1.0 module, `history.lock.json` locks each at 0.1.0, and `docs/releases/0.1.0.md` stays as published.

### 5.21 0.2.0 is opened

Once this change lands, `package.json` SHALL name 0.2.0 and `docs/releases/0.2.0.md` SHALL exist as its notes skeleton.

## 6. Surface

### cli: pnpm release:cut — normative

Summary: The maintainer releases the opened version with one command, which ends with the release tag pushed and the next version opened.

before:

    # docs/release.md, by hand:
    # 1. in a pull request: set package.json's version, write docs/releases/<X.Y.Z>.md
    # 2. once merged:
    $ git tag -s v0.1.0 -m "holdline 0.1.0" && git push origin v0.1.0

after:

    $ pnpm release:cut
    ✓ on main, clean, level with origin/main; v0.2.0 is not tagged; tags can be signed
    ✓ notes: docs/releases/0.2.0.md
    ✓ froze oxlint-baseline 0.2.0 in history.lock.json
    ✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
    ✓ preflight v0.2.0, check:full, audit:security, site:build, build, package verification
    ✓ committed "release: 0.2.0", tagged v0.2.0 (signed)
    ✓ pushed main and v0.2.0: the release workflow publishes 0.2.0
    ✓ opened 0.3.0: package.json, docs/releases/0.3.0.md
    ✓ pushed main
    $? = 0

### cli: pnpm release:cut (refusals) — indicative

Summary: The maintainer sees why a cut did not happen, and knows nothing was committed, tagged or pushed.

    $ pnpm release:cut
    ✗ docs/releases/0.2.0.md holds only its title: write what 0.2.0 changes for a user
    $? = 1

    $ pnpm release:cut
    ✓ on main, clean, level with origin/main; v0.2.0 is not tagged; tags can be signed
    ✓ notes: docs/releases/0.2.0.md
    ✓ froze oxlint-baseline 0.2.0 in history.lock.json
    ✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
    ✗ pnpm knip failed (output above): nothing committed, tagged or pushed; the working tree is as it was
    $? = 1

### cli: pnpm release:cut --rehearse — indicative

Summary: Anyone can rehearse the next release and the opening after it on a pull request, so that a test that would break at the next release breaks now.

    $ pnpm release:cut --rehearse
    ~ rehearsal of 0.2.0: no git check, no notes check, nothing committed, tagged or pushed
    ✓ froze oxlint-baseline 0.2.0 in history.lock.json
    ✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
    ✓ opened 0.3.0
    ✓ pnpm typecheck, pnpm test
    ✓ working tree as it was
    $? = 0

### cli: pnpm release:open <X.Y.Z> — normative

Summary: The maintainer re-opens the cycle under another version, and the unreleased stamps follow it.

    $ pnpm release:open 0.3.0
    ✓ package.json: 0.2.0 → 0.3.0
    ✓ docs/releases/0.2.0.md → docs/releases/0.3.0.md
    ✓ restamped oxlint-baseline 0.2.0 → 0.3.0 (src/contracts/frozen/oxlint-baseline/v0.3.0.ts)
      nothing committed: commit the opening in a pull request
    $? = 0

    $ pnpm release:open 0.1.0
    ✗ 0.1.0 is released (v0.1.0): open a version above 0.1.0
    $? = 1

### file: package.json — normative

Summary: Between releases, package.json names the version being prepared, never one already published.

before:

    "version": "0.1.0"

after:

    "version": "0.2.0"

### file: history.lock.json — normative

Summary: The lock records every released stamp of every written format, so an edit to a released shape fails the checks.

before:

    { "formats": {} }

after:

    {
      "formats": {
        "check-answer": { "0.1.0": "sha256-…" },
        "knip-answer": { "0.1.0": "sha256-…" },
        "knip-baseline": { "0.1.0": "sha256-…" },
        "knip-report": { "0.1.0": "sha256-…" },
        "oxlint-baseline": { "0.1.0": "sha256-…", "0.2.0": "sha256-…" },
        "tsconfig-answer": { "0.1.0": "sha256-…" },
        "tsconfig-baseline": { "0.1.0": "sha256-…" }
      }
    }

### file: docs/releases/<X.Y.Z>.md — indicative

Summary: Each release's notes carry what the maintainer wrote for users, followed by a list of the formats the release restamped, which cannot be forgotten.

before:

    # holdline 0.1.0

    The first release of `@lbdremy/holdline`.
    …

after:

    # holdline 0.2.0

    - `holdline knip check` names the reporter it expects when the report has none.

    ## Formats

    - `oxlint-baseline` is stamped 0.2.0: https://unpkg.com/@lbdremy/holdline@0.2.0/json/oxlint-baseline.schema.json. A file stamped 0.1.0 is still read, upgraded in memory; holdline 0.1.0 refuses a file stamped 0.2.0.

### internal: the history check's messages — indicative

Summary: A contributor who edits a released shape is told which stamp the change takes, where its module goes, and which upgrade it must export.

before:

    oxlint-baseline 0.1.0: the current shape must be the one its frozen module exports; a change takes a new stamp.

after:

    oxlint-baseline 0.1.0: the current shape must be the one its frozen module exports; a change takes the opened version's stamp, 0.2.0, in src/contracts/frozen/oxlint-baseline/v0.2.0.ts, which exports the upgrade from 0.1.0.
    knip-answer 0.4.0: an unreleased stamp is the opened version, 0.2.0.
    knip-answer 0.2.1: a format changes only in a minor or major release; open 0.3.0 with `pnpm release:open 0.3.0`.

### file: git history of main — indicative

Summary: Each release is a signed tag on one release commit, followed by the commit that opens the next version.

before:

    $ git log --oneline -1 v0.1.0
    … docs(release): …

after:

    $ git log --oneline -2
    b2c3d4e release: open 0.3.0
    a1b2c3d (tag: v0.2.0) release: 0.2.0
    $ git tag -v v0.2.0
    … Good signature …

## 7. Non-goals

- The release workflow on a pushed tag, and `scripts/release/preflight.sh`, stay as they are. The cut runs the preflight but does not change it.
- What makes 1.0 is a ROADMAP item of its own.
- Changing a format: this change gives format changes a cycle to go through and changes none.
- A release ledger, a docs site that serves every release's schemas, and staged publishing are not taken from phax.
- No workflow creates, signs or pushes a tag, and no workflow runs a real cut.
- No check that a change to a command forces a minor release. The maintainer judges that and re-opens with `pnpm release:open`.
- Composing a chain of upgrades across several stamps of one format. The history check already refuses an upgrade that a format's second change would need.
- Rewriting the published 0.1.0 notes or re-publishing 0.1.0.

## 8. Acceptance criteria

### A released version cannot stay opened

Given `package.json` names 0.1.0 and the repository has the tag `v0.1.0` on an earlier commit, when the checks run, then they fail, naming `v0.1.0` and `pnpm release:open`. On the commit `v0.1.0` names, the same check passes. (refs §5.1)

### A stamp other than the opened version fails

Given the opened version is 0.2.0 and a written format's unreleased stamp is 0.4.0, when `pnpm test` runs, then the history check fails, naming the format, 0.4.0 and 0.2.0. (refs §5.2)

### A shape defined outside its stamp's module fails

Given a written format whose current shape is defined in its definition rather than exported by its stamp's module, when `pnpm test` runs, then the history check fails, naming the format and `src/contracts/frozen/<format>/v<stamp>.ts`. (refs §5.3)

### Editing a released shape names the stamp to take

Given `oxlint-baseline` is locked at 0.1.0, the opened version is 0.2.0, and the definition's shape gains a field, when `pnpm test` runs, then the history check fails with a message naming 0.2.0, `src/contracts/frozen/oxlint-baseline/v0.2.0.ts` and the upgrade from 0.1.0. (refs §5.4)

### A change under the opened version passes

Given `oxlint-baseline` is locked at 0.1.0, the opened version is 0.2.0, and the format's stamp is 0.2.0, its shape and upgrade exported by `v0.2.0.ts`, its 0.1.0 shape listed as frozen, when `pnpm test` runs, then the history check passes without 0.2.0 in the lock. (refs §5.2, §5.3)

### No new stamp in a patch cycle

Given the opened version is 0.2.1 and a written format's unreleased stamp is 0.2.1, when `pnpm test` runs, then the history check fails, saying that a format changes only in a minor or major release. (refs §5.5)

### The cut refuses an unreleasable state

Given in a scratch repository with a bare `origin`, each in turn: a branch other than `main`, an uncommitted change, `main` one commit behind `origin/main`, `v<X.Y.Z>` already tagged, git unable to sign, when `pnpm release:cut` runs, then it exits 1 naming the condition, and `git status`, the commits and the tags are as before. (refs §5.6)

### The cut refuses a notes skeleton

Given `docs/releases/0.2.0.md` holds only `# holdline 0.2.0`, when `pnpm release:cut` runs, then it exits 1 naming `docs/releases/0.2.0.md`, and no file is changed. (refs §5.7)

### A cut releases the opened version

Given in a scratch repository with a bare `origin` and a signing key, the opened version 0.2.0, written notes, `oxlint-baseline` stamped 0.2.0 and unlocked, every other format locked at 0.1.0, and every check passing, when `pnpm release:cut` runs, then `origin/main` has the commit `release: 0.2.0`, tagged `v0.2.0` with a signature `git tag -v` accepts. In that commit, `history.lock.json` locks `oxlint-baseline` 0.2.0 at its module's digest with every 0.1.0 entry unchanged, `docs/releases/0.2.0.md` keeps the maintainer's lines and ends with a `## Formats` section naming the 0.2.0 stamp URL of `oxlint-baseline`, and the JSON Schemas, `holdline.usage.kdl` and `docs/cli/reference.md` equal what their generators produce. The commit after it, `release: open 0.3.0`, sets `package.json` to 0.3.0 and adds `docs/releases/0.3.0.md` with only its title. (refs §5.8, §5.9, §5.10, §5.13, §5.14, §5.15)

### A cut that freezes nothing adds no Formats section

Given every written format locked and the opened version 0.2.0 with written notes, when `pnpm release:cut` runs, then `history.lock.json` is unchanged in the release commit and `docs/releases/0.2.0.md` has no `## Formats` section. (refs §5.8, §5.9)

### The cut runs the release workflow's checks

Given a scratch repository ready to cut, when `pnpm release:cut` runs, then its output shows the preflight for `v<X.Y.Z>`, `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build` and the package verification, each run before the release commit exists. (refs §5.11)

### A failed check leaves nothing behind

Given a scratch repository ready to cut in which one of the cut's checks fails, when `pnpm release:cut` runs, then it exits 1 naming that check. No commit or tag exists locally or on `origin` that did not exist before, and `git status` is clean, with `history.lock.json` and `docs/releases/<X.Y.Z>.md` as before. (refs §5.12)

### A refused push lands nothing

Given a scratch repository whose bare `origin` refuses the push of `main`, when `pnpm release:cut` reaches the push, then it exits 1 naming the refusal, and `origin` has neither the release commit nor `v<X.Y.Z>`. (refs §5.14)

### A failed opening push says how to finish

Given a cut whose release push succeeds and whose opening push is refused, when `pnpm release:cut` finishes, then it says the release is out and prints `pnpm release:open <next>`, and `origin` has `v<X.Y.Z>`. (refs §5.15)

### Re-opening moves the version, the notes and the unreleased stamps

Given the opened version 0.2.0, `docs/releases/0.2.0.md` with written lines, and `oxlint-baseline` stamped 0.2.0 and unlocked, when `pnpm release:open 0.3.0` runs, then `package.json` names 0.3.0, `docs/releases/0.3.0.md` holds the same lines under `# holdline 0.3.0` and `docs/releases/0.2.0.md` is gone, and `oxlint-baseline` is stamped 0.3.0 with its module at `src/contracts/frozen/oxlint-baseline/v0.3.0.ts` and no `v0.2.0.ts`. The history check passes, and nothing is committed. (refs §5.16, §5.17)

### Opening with no notes writes the skeleton

Given no notes file for the opened version, when `pnpm release:open 0.3.0` runs, then `docs/releases/0.3.0.md` exists and holds only `# holdline 0.3.0`. (refs §5.16)

### Opening a released or malformed version is refused

Given the tag `v0.1.0`, when `pnpm release:open 0.1.0`, `pnpm release:open 0.0.9` or `pnpm release:open 0.2` runs, then each exits 1 before changing any file, the first two naming 0.1.0 as the highest released version. (refs §5.18)

### The rehearsal catches a test that breaks at the next release

Given a test that passes only while `package.json` names 0.2.0, when `pnpm release:cut --rehearse` runs, then it exits 1 naming the failing test. `git status` and the commits and tags are as before, and nothing was pushed. (refs §5.19)

### The rehearsal passes on the repository as it is

Given `main` once this change lands, with notes that are only a skeleton, when `pnpm release:cut --rehearse` runs, then it exits 0, and the working tree is as it was. (refs §5.19)

### 0.1.0 is locked as published

Given the repository once this change lands, when the checks run, then `history.lock.json` locks every written format at 0.1.0, each one's module exists, and the JSON Schema derived from each 0.1.0 module equals `json/<format>.schema.json` at the tag `v0.1.0`. `docs/releases/0.1.0.md` is unchanged since `v0.1.0`. (refs §5.20)

### 0.2.0 is opened

Given the repository once this change lands, when `package.json` and `docs/releases/` are read, then `package.json` names 0.2.0, `docs/releases/0.2.0.md` holds only `# holdline 0.2.0`, and the checks pass. (refs §5.21, §5.1)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-stamp — How does a changed shape get its stamp?

- opened-stamp — The history check refuses until the format's stamp is the opened version, with a new shape in that stamp's module, the old one frozen and an upgrade written. The cut only locks digests. — abandons: A free re-open: `pnpm release:open` has to restamp every unreleased stamp, moving a module and rewriting a stamp literal in source.
- next-shape — A format keeps a stampless `next` shape, whose stamp is read from package.json, and the cut renames it to the opened version's module and rewrites the definition's stamp and import, as phax's snapshots do. — abandons: A cut that touches no source: every release rewrites definitions on the release commit, and until then the source does not say which stamp a file will carry.

Recommendation: opened-stamp — holdline pins a released shape by its module's text, so whichever option is chosen, the module must end up at its stamp's path. With `opened-stamp` it sits there from the start: the contributor reads the stamp their files will carry, and the history check already knows how to compare it. The source rewrite happens only on a re-open, which is rare and reviewed in a pull request, not on every release commit.

Decision: opened-stamp — by operator (Rémy Loubradou), 2026-12-09
Why: holdline pins a released shape by its module's text, so whichever option is chosen, the module must end up at its stamp's path. With `opened-stamp` it sits there from the start: the contributor reads the stamp their files will carry, and the history check already knows how to compare it. The source rewrite happens only on a re-open, which is rare and reviewed in a pull request, not on every release commit. Advocate: The strongest case for next-shape: the contributor never thinks about stamps while editing, and the cut alone assigns the stamp, so a re-open never has to move modules or rewrite stamp literals. Principles: S1, S5. Reversibility: costly. Revised: none.

### q-next-version — Which version does the cut open, and does a format change force a minor before 1.0?

- minor-guarded — The next minor, and the history check refuses an unreleased stamp whose patch part is not 0. — abandons: A format fix in a patch release: a format change always waits for a minor, or forces a re-open to one.
- minor — The next minor, with no rule on stamps. — abandons: Protection against a patch that writes files the previous patch refuses as `newer-release`, once the maintainer re-opens to a patch.
- patch — The next patch. — abandons: A cycle that is right by default: most cycles change a command or a format and need a re-open to a minor before the cut.

Recommendation: minor-guarded — A new stamp makes every older holdline refuse the files it writes. Users who share a baseline across machines should not get that from a patch. Opening a minor matches what most cycles ship, and the guard costs one small rule in the history check.

Decision: minor-guarded — by operator (Rémy Loubradou), 2026-12-09
Why: A new stamp makes every older holdline refuse the files it writes. Users who share a baseline across machines should not get that from a patch. Opening a minor matches what most cycles ship, and the guard costs one small rule in the history check. Advocate: The strongest case for patch: a patch is the lightest default, and a maintainer who ships a format fix urgently should not have to wait for a minor or fight a guard. Principles: S1, S3. Reversibility: cheap. Revised: none.

### q-notes — Where do the release notes come from?

- skeleton-plus-formats — The opening writes a skeleton. Contributors and the maintainer fill it during the cycle, the cut refuses it while it holds only its title, and the cut appends a generated `## Formats` section. — abandons: Notes written for the maintainer: every release needs the maintainer's own words before the cut runs.
- from-commits — The cut writes the notes from the commit subjects since the previous tag, grouped by conventional-commit type. — abandons: Notes a user can act on: the subjects (`docs(briefs): …`, `chore(specs): …`) speak to contributors, and the notes go to users through Dependabot, Renovate and the GitHub Release.
- skeleton-only — A skeleton the maintainer completes, checked non-empty, with nothing generated. — abandons: A format change always listed: the one entry users most need depends on someone remembering it.

Recommendation: skeleton-plus-formats — The 0.1.0 notes were written for a user, and the subjects in this repository are not. The one fact that must never be missing, which formats changed stamp, is mechanical, so the cut writes it.

Decision: skeleton-plus-formats — by operator (Rémy Loubradou), 2026-12-09
Why: The 0.1.0 notes were written for a user, and the subjects in this repository are not. The one fact that must never be missing, which formats changed stamp, is mechanical, so the cut writes it. Advocate: The strongest case for from-commits: the maintainer writes nothing on release day, and the notes can never be forgotten because the commit history always exists. Principles: S1, S10, S5. Reversibility: cheap. Revised: none.

### q-rehearsal — Does CI rehearse a cut and an opening, and when?

- every-pr — On every pull request and push to `main`, as a job in parallel with the checks. — abandons: CI minutes: about one more type check and test run per change (the wall time stays the same, the billed time grows).
- paths — Only on pull requests that touch `src/contracts/`, the release scripts or `package.json`. — abandons: Catching a release-bound test written anywhere else, such as a CLI test that prints the version.
- none — No CI rehearsal: the maintainer runs `pnpm release:cut --rehearse` before cutting. — abandons: Early failure: a test that holds only until the next release fails on the maintainer's machine on release day, not in the pull request that wrote it.

Recommendation: every-pr — The failure the rehearsal exists to catch can come from any test, so a path filter misses exactly the case it should catch. Running it as a parallel job keeps pull requests as fast as they are now.

Decision: every-pr — by operator (Rémy Loubradou), 2026-12-09
Why: The failure the rehearsal exists to catch can come from any test, so a path filter misses exactly the case it should catch. Running it as a parallel job keeps pull requests as fast as they are now. Advocate: The strongest case for none: CI minutes are spent on every change for a failure that appears once per release, and the maintainer can run the rehearsal by hand before cutting. Principles: S1, S2. Reversibility: cheap. Revised: none.

### q-push — How does the release commit reach `main`?

- direct — The cut pushes the release commit and the tag straight to `main` in one atomic push, with the maintainer bypassing the ruleset as for doc commits. — abandons: A CI run on the release commit before it is on `main`: only the cut's local checks and the release workflow's checks guard it.
- release-pr — The cut pushes a release branch and opens a pull request. The maintainer merges it, then tags and pushes the tag. — abandons: The one command: a release becomes two steps with a waiting state, and the tag goes on a merge commit that the cut did not check.

Recommendation: direct — The cut already runs every check the release workflow runs, on exactly the commit it tags, and the workflow runs them again before publishing. A release pull request adds a wait, and it moves the tag onto a commit the cut never saw.

Decision: direct — by operator (Rémy Loubradou), 2026-12-09
Why: The maintainer wants the tests run inside the release:cut flow before the tag: the cut runs every check (pnpm check:full, the security audit, the docs site's build, the package's build and scripts/package/verify.sh) on the release commit, and only then commits, tags and pushes the commit and the tag to main in one atomic push. A failing check stops the cut with nothing committed, tagged or pushed. Advocate: The strongest case for release-pr: the release commit goes through the same CI and review as every other change before it is on main, so a mistake in the cut's own local run cannot reach main. Principles: S1, S4. Reversibility: cheap. Revised: none.

### q-010 — How is the already-published 0.1.0 recorded?

- hand-fix — 0.1.0's shapes are frozen and locked by the hand fix, or by this change if that fix has not landed, and checked once against the JSON Schemas tagged `v0.1.0`. Its notes stay as published, and this change opens 0.2.0. — abandons: Exercising the cut's freezing on a real release before 0.2.0: until then only the rehearsal proves it.
- cut-record — The cut gains a mode that records an already-published version (freeze and lock, no notes, no tag, no push), and it is run once for 0.1.0. — abandons: A cut with one job: a mode used once and kept forever, with its own tests and failure paths.

Recommendation: hand-fix — 0.1.0 needs recording once. A permanent mode for a one-time event is code with no second user. The rehearsal on every pull request exercises the freezing before 0.2.0's real cut.

Decision: hand-fix — by operator (Rémy Loubradou), 2026-12-09
Why: Done: holdline#35 (merged 2026-12-09) froze the seven 0.1.0 shapes under src/contracts/frozen/ and locked them in history.lock.json, with releasedUnlocked holding every released stamp locked. This change starts from there and opens 0.2.0. Advocate: The strongest case for cut-record: it would exercise the cut's freezing path on a real, published version before 0.2.0, instead of leaving the first real freeze to the 0.2.0 release day. Principles: S1, S5. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The brief's settled points: an opened version in `package.json`; `pnpm release:cut` freezes, writes the notes, regenerates, checks, commits, signs the tag, pushes, and opens the next version; `pnpm release:open <X.Y.Z>` stays; a failed check commits, tags and pushes nothing; the tag is signed by the maintainer on their machine; no release ledger, no per-release schema site, no staged publishing.
- §5 follows the recommended default of each §9 question: `opened-stamp`, `minor-guarded`, `skeleton-plus-formats`, `every-pr`, `direct`, `hand-fix`.
- A stamp's module path is the one `frozenModulePath` already gives, `src/contracts/frozen/<format>/v<X.Y.Z>.ts`, for an unreleased stamp as for a locked one.
- The release workflow and `scripts/release/preflight.sh` are reused as they are.

Left open:

- If q-stamp is decided `next-shape`, then `shape-in-module`, `edit-names-stamp` and `open-restamps` change: the unreleased shape lives at a stampless path and the cut does the renaming.
- If q-next-version is decided `minor` or `patch`, `patch-zero` falls, and under `patch` `cut-open-next` opens X.Y.(Z+1).
- If q-notes is decided otherwise, `cut-notes-written` and `cut-notes-formats` change with it.
- If q-push is decided `release-pr`, `cut-push` and `cut-commit-tag` split into a cut that opens a pull request and a separate tagging step.
- Whether the hand fix freezing 0.1.0 has landed when the plan runs. If not, the plan freezes 0.1.0 itself (`record-010`).
- The exact output wording of both commands, and how the cut detects that git can sign before changing anything.

Constraints:

- `.github/` is a protected path. The CI job that runs `pnpm release:cut --rehearse` is added by the maintainer, outside the phax run; the plan delivers the command and names the step to add.
- The tests of the cut and of `pnpm release:open` run against a scratch repository with a bare `origin` and a throwaway signing key, never against the real `origin` or the maintainer's key.
- Moving each 0.1.0 shape into its module must not change its text from what `v0.1.0` shipped: the check against the JSON Schemas tagged `v0.1.0` proves it.
- The test that holds every written format at 0.1.0 while the lock is empty is replaced by the rules `stamp-opened`, `shape-in-module` and `patch-zero`, not kept beside them.
- No `as`, `!`, `any`, or checker-silencing comment in the release scripts. Whatever they read from git, the lock or `package.json`, they decode.
- `docs/release.md` is rewritten for the new process. `docs/formats.md` "Across upgrades" keeps its promises and gains the contributor's path for changing a format.

## 11. Docs page

Page: docs/release.md

Reader: The maintainer cutting a release, and a contributor changing a format during a cycle.

Example: Release process: on an up-to-date `main` with `docs/releases/0.2.0.md` written, run `pnpm release:cut`. It locks the cycle's stamps, completes the notes, regenerates, runs every check, commits `release: 0.2.0`, signs and pushes `v0.2.0`, then opens 0.3.0. To change a format during the cycle, give it the opened version's stamp: `src/contracts/frozen/<format>/v0.2.0.ts` exports the new shape and the upgrade from the old stamp. `pnpm release:open 0.3.0` re-opens the cycle under another version.

## 12. Decision log

- 2026-12-09 q-stamp decided opened-stamp — operator (Rémy Loubradou)
- 2026-12-09 q-next-version decided minor-guarded — operator (Rémy Loubradou)
- 2026-12-09 q-notes decided skeleton-plus-formats — operator (Rémy Loubradou)
- 2026-12-09 q-rehearsal decided every-pr — operator (Rémy Loubradou)
- 2026-12-09 q-push decided direct — operator (Rémy Loubradou)
- 2026-12-09 q-010 decided hand-fix — operator (Rémy Loubradou)
