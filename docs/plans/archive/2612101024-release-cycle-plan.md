---
status: Completed
source-spec: docs/specs/2612091151-release-cycle.md
completes-spec: true
approved:
  date: 2026-12-10
  baseline: 07c194b
---
# Release cycle

Carry out the approved spec `release-cycle`: between two releases `package.json` names the opened version, the history check holds every unreleased stamp to it, `pnpm release:open <X.Y.Z>` re-opens a cycle, and `pnpm release:cut` (with `--rehearse`) releases it. The run starts from main after holdline#35, which already froze and locked the seven 0.1.0 shapes (q-010 decided `hand-fix`), so no phase edits `history.lock.json` or `src/contracts/frozen/**`.

Phases, inside-out, each keeping the `standard` gate green:

1. phase-01: the history check's rules of an opened version (§5.2–§5.5), with `package.json` still at 0.1.0. Every format is locked at 0.1.0, so the new rules pass on the repository as it is.
2. phase-02: opens 0.2.0 (§5.21). It adds the rule that the opened version is never a tagged one (§5.1), which would fail while `package.json` names the released 0.1.0, and the proof that 0.1.0 is locked as published (§5.20). This phase also regenerates `holdline.usage.kdl` and `docs/cli/reference.md`, which carry the version.
3. phase-03: `pnpm release:open` (§5.16–§5.18).
4. phase-04: the cut's file steps: freezing the cycle's stamps, the `## Formats` notes section, regeneration (§5.8–§5.10).
5. phase-05: `pnpm release:cut` itself: preconditions, checks, commit, signed tag, atomic push, the next opening, rollback (§5.6, §5.7, §5.11–§5.15).
6. phase-06: `pnpm release:cut --rehearse` (§5.19).
7. phase-07: the docs (`docs/release.md`, `docs/formats.md`).

Protected paths the phases edit. This is the full list the maintainer's pre-run commit lifts from `phax.json` `protectedPaths` and from `guardrails.test.ts`, and restores after the merge:

- `src/contracts/testing/history.ts` (phase-01): `checkHistory` gains the opened version and the rules §5.2–§5.5, `repositoryModules` loads the module of an unlocked current stamp, and `releasedUnlocked` goes, as §10 requires.
- `src/contracts/testing/fixtureModules.ts` (phase-01): `fixtureFailures` passes the opened version that `checkHistory` now requires.
- `src/contracts/history.test.ts` (phase-01, phase-02): the test that holds every format at 0.1.0 while the lock is empty is replaced by the new rules' tests (phase-01). The repository checks are added here, so they stay protected afterwards (phase-02): the opened version is not tagged, its notes exist, the 0.1.0 modules derive the JSON Schemas tagged `v0.1.0`, and released notes are unchanged.
- `src/contracts/history.modules.test.ts` (phase-01): two expected messages change with §5.4, and its calls pass the opened version.

No phase edits `history.lock.json`, `src/contracts/frozen/**`, `release.test.ts`, `guardrails.test.ts`, `wirings.test.ts`, `vitest.config.ts`, the tsconfigs, `knip.json`, the steme files, `standard/**`, `scripts/security/**` or `.github/**`. The new release code and its tests live in new, unprotected files under `src/release/testing/`. Protecting them later is the maintainer's decision.

The maintainer's part, outside the run:

- §10 puts the CI rehearsal (q-rehearsal `every-pr`) under `.github/`, a protected path. After the merge, the maintainer adds a job to `.github/workflows/ci.yml` that runs in parallel with the `ci` job. It uses the same checkout (`fetch-depth: 0`, `persist-credentials: false`), pnpm, mise and `pnpm install --frozen-lockfile` steps, then a step `- name: Release rehearsal` / `run: pnpm release:cut --rehearse`. phase-07 documents this step in `docs/release.md`.
- The first real cut, 0.2.0, runs on the maintainer's machine. The run tests the cut's commit, signed tag and pushes only in scratch repositories with a bare `origin` and a throwaway SSH signing key. A phase never commits, tags, signs or pushes in holdline's own repository, and no test passes holdline's root to the cut or the opening.

## Gate profile

`standard`

## Required commands

- `pnpm gen:usage-spec`
- `pnpm gen:reference`

Both commands are already in `security.agentCommands`: phase-02 regenerates `holdline.usage.kdl` and `docs/cli/reference.md` after setting `package.json` to 0.2.0, because `src/cli/main.test.ts` holds both fresh and both carry the version. Every other command the phases need is a gate command (`pnpm typecheck`, `pnpm test`, …). The release scripts' tests spawn git, `ssh-keygen`, `bash` and `node` from inside `pnpm test`. No change to the phax security configuration is needed.

## Technical arbitrations

- The release code lives in `src/release/testing/`: TypeScript run by `tsx` from `package.json` scripts, as `pnpm gen:json-schemas` runs `src/contracts/testing/writeJsonSchemas.ts`. There it is type-checked (`tsconfig.test.json` covers `src/**/*`), linted, tested by vitest, left out of the build and of knip's production run, and in steme's `tests` scope, which may import `contracts`, `adapters`, `node:fs`, `node:path`, `node:os`, `node:crypto` and `node:child_process`. Loss accepted: the release tooling sits under a folder named `testing/`. A dedicated `scripts/` scope would mean editing `tsconfig.test.json`, `vitest.config.ts` and the steme standard, four more protected paths.
- The rules §5.2–§5.5 live in `checkHistory` (`src/contracts/testing/history.ts`), which now takes the opened version. The repository-level checks (§5.1, §5.20, §5.21) go in `src/contracts/history.test.ts`, which is already lifted for phase-01. Loss accepted: that test file now also holds version and notes checks that are not strictly about format history, in exchange for keeping them protected after the run.
- An opening also runs the three generators (`pnpm gen:json-schemas`, `pnpm gen:usage-spec`, `pnpm gen:reference`): `holdline.usage.kdl` and `docs/cli/reference.md` carry the version, and a restamp changes a JSON Schema's `$id`. Without this, `src/cli/main.test.ts` and `src/contracts/jsonSchemas.test.ts` fail on every opening commit. Loss accepted: `pnpm release:open` needs the mise-pinned `usage` CLI, and it writes more files than the spec's surface shows.
- `pnpm release:open` refuses, before changing any file, a version whose patch part is not 0 while a format has an unreleased stamp. Restamping to a patch version cannot make the history check pass (§5.5), and §5.17 requires that it pass. Loss accepted: a patch re-open must wait until no format change is pending.
- The cut checks that git can sign before changing anything, by signing a throwaway commit object (`git commit-tree -S`) that no ref points to. This works for every `gpg.format` (openpgp, ssh, x509). Loss accepted: an unreachable object in `.git/objects` until git's gc removes it.
- A refused release push (§5.14) also rolls back locally: the cut deletes the local tag and resets `main` to where it started. Otherwise the local `v<X.Y.Z>` would make the next cut refuse under §5.6. Loss accepted: the signed local commit and tag are discarded, and the next cut re-creates them.
- A refused push of the opening (§5.15) resets local `main` to the release commit and exits 1, after saying that the release is out and naming `pnpm release:open <next>`. Loss accepted: the opening commit is discarded locally, and the maintainer re-creates it with `pnpm release:open` in a pull request.
- Before committing, the cut stages exactly the files it wrote. It fails, and rolls back, when a check left any other tracked or untracked change, so that the release commit is exactly what was checked. Loss accepted: a check that rewrites a tracked file blocks the release until it is fixed.
- The rehearsal restores the working tree from a snapshot of the files it writes, not with `git reset`, because a rehearsal may run on a dirty tree. Loss accepted: the restore covers only the paths the rehearsal writes. Anything else that `pnpm typecheck` or `pnpm test` writes is theirs to clean up, as today.

## Arbitrated questions

### q-rehearse-grant — How does the run prove `ac-rehearse-green`, that `pnpm release:cut --rehearse` exits 0 on the repository as it lands? A test cannot prove it: the rehearsal runs `pnpm test`, which would run the test again.

- no-grant — Grant nothing. phase-06 proves the rehearsal green on a scratch repository with fake typecheck and test commands. The maintainer runs `pnpm release:cut --rehearse` once on the run's branch before merging, and the CI job they add proves it on every change from then on. — abandons: A proof inside the run that the real rehearsal passes on the real tree: a release-bound test that only fails at 0.3.0 surfaces at the maintainer's pre-merge run, not at phase-06's gate.
- grant — Add `pnpm release:cut --rehearse` to `security.agentCommands` for this run, so that phase-06 runs it on its worktree. — abandons: The boundary between the session and the maintainer's credentials: the session writes `src/release/testing/cut.ts` and `package.json`'s `release:cut` script in this very run. So it can make the granted command run anything outside the gate, including a real cut that commits, signs a tag with the maintainer's key and pushes `main` and the tag to `origin`.

Recommendation: no-grant — The rehearsal's scratch tests prove its behaviour, and the real-tree proof is one command the maintainer runs before merging. The CI job repeats it on every pull request afterwards. A grant would let the session turn the very command it writes into a signed push to `origin`.

Decision: no-grant — by operator (Rémy Loubradou), 2026-12-10
Why: The rehearsal's scratch tests prove its behaviour, and the real-tree proof is one command the maintainer runs before merging. The CI job repeats it on every pull request afterwards. A grant would let the session turn the very command it writes into a signed push to `origin`. Advocate: The strongest case for grant: phase-06's gate would see the real rehearsal pass on the real tree, so a release-bound test would be caught and fixed inside the run instead of waiting for the maintainer's pre-merge run. Principles: C2, C4. Reversibility: cheap. Revised: none. Phase: phase-06.

## Decision log

- 2026-12-10 q-rehearse-grant decided no-grant — operator (Rémy Loubradou)

---

## phase-01 — Hold unreleased stamps to the opened version in the history check {#phase-01-history-rules}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The history check knows the opened version. An unreleased stamp must be the opened version, never a patch, with its shape exported by its stamp's module. An edit to a released shape is told which stamp, module and upgrade it takes. This replaces the rule that held every format at 0.1.0 while the lock was empty.

### Detailed instructions

- In `src/contracts/testing/history.ts`, give `checkHistory` a required `opened: string` input, beside `registry`, `lock` and the module accessors: the version `package.json` names. Keep every existing failure as it is, except the message replaced below.
- For a written format whose current stamp S is locked, keep the existing `broken` path. Replace its message `the current shape must be the one its frozen module exports; a change takes a new stamp` with the §5.4 message, built from the opened version O: `the current shape must be the one its frozen module exports; a change takes the opened version's stamp, <O>, in <frozenModulePath(format, O)>, which exports the upgrade from <S>`. `failure()` adds the `<format> <S>: ` prefix and the final `.`, so the full text for oxlint-baseline is: `oxlint-baseline 0.1.0: the current shape must be the one its frozen module exports; a change takes the opened version's stamp, 0.2.0, in src/contracts/frozen/oxlint-baseline/v0.2.0.ts, which exports the upgrade from 0.1.0.`
- For a written format whose current stamp S is not in the lock (an unreleased stamp), report at most one failure, the first that applies. (a) S is not O (§5.2): `an unreleased stamp is the opened version, <O>`, giving e.g. `knip-answer 0.4.0: an unreleased stamp is the opened version, 0.2.0.` (b) S's patch part is not 0 (§5.5): `a format changes only in a minor or major release; open <X.(Y+1).0> with `pnpm release:open <X.(Y+1).0>``, with X.Y taken from S, giving e.g. ``knip-answer 0.2.1: a format changes only in a minor or major release; open 0.3.0 with `pnpm release:open 0.3.0`.`` (c) §5.3: the module of S is missing, or its export is not the format's current shape (identity, `===`, as for a locked stamp). The message names the path `frozenModulePath(format, S)`: `the current shape must be the one <path> exports` when it differs, `the current shape must be exported by <path>, which does not exist` when the module is missing.
- Make `repositoryModules` also load the module of each written format's current stamp when the lock does not record it, so that `shapeOf`/`upgradeOf` answer for an unreleased stamp. Pass it what it needs: the registry's written formats, or the list of (format, current stamp). Update every caller. A module that does not exist still gives `undefined`.
- Remove `releasedUnlocked` and its tests. §10 replaces it with the rules above: an unlocked stamp must be the opened version, and the opened version is never released (§5.1, phase-02). Its only callers are in `src/contracts/history.test.ts`.
- In `src/contracts/testing/fixtureModules.ts`, give `fixtureFailures` the opened version as a parameter, with the default `0.3.0`: the fixtures' current stamp, unlocked under `FIXTURE_LOCK`. Callers that use `RELEASED_LOCK`, where 0.3.0 is locked, pass a later opened version such as `0.4.0`.
- In `src/contracts/history.test.ts`, pass `opened` as the `VERSION` already read from `package.json` to the committed-lock tests, which must still give `[]` (every format is locked at 0.1.0, `package.json` names 0.1.0). Delete the `releasedUnlocked` tests and the `before the first release, shapes change in place` describe: an empty lock with an unlocked stamp whose module is absent now fails §5.3, which is the rule replacing them.
- Add a describe for the rules of an unreleased stamp, built on `defineFormats` registries and injected module accessors, as the file's existing tests are. Cover: §5.2, a stamp ahead and a stamp behind the opened version (`ac-stamp-ahead`, with opened 0.2.0 and stamp 0.4.0). §5.3, a current shape defined in the definition and not the module's export, and a missing module, each naming `src/contracts/frozen/<format>/v<stamp>.ts` (`ac-shape-outside-module`). §5.4, holdline's real `oxlint-baseline` locked at 0.1.0 by the committed lock, its definition's shape extended by one field, opened 0.2.0, with the exact message above (`ac-edit-released`). The change taken (`ac-change-taken`): oxlint-baseline stamped 0.2.0, its shape and `upgrade` exported by an injected 0.2.0 module, `OxlintBaselineV010` listed as frozen 0.1.0 with that upgrade, the lock recording only oxlint-baseline 0.1.0 at its committed digest, opened 0.2.0, giving `[]`. §5.5 boundaries (`ac-patch-stamp`): unreleased 0.2.1 with opened 0.2.1 fails, 0.2.0 with opened 0.2.0 passes, 1.0.0 with opened 1.0.0 passes, and an opened patch version with every stamp locked passes.
- Add a test that `repositoryModules` gives the source, shape and upgrade of an unlocked current stamp's module written in a temporary root. The existing `the frozen modules of the repository` test shows how: a module re-exporting from an absolute in-repository path.
- In `src/contracts/history.modules.test.ts`, update the two expectations of `a change takes a new stamp` to the §5.4 message, with the opened version those tests pass and its module path (`src/contracts/frozen/fixture-renamed/v<O>.ts`). Pass the opened version wherever `checkHistory`/`fixtureFailures` now need it.
- Do not touch `history.lock.json`, any `src/contracts/frozen/**` module or any format definition: no shape changes in this phase. Do not add the §5.1 tag rule here. It would fail while `package.json` names the released 0.1.0, so it comes with the opening of 0.2.0 in phase-02.

### Planned files to create

- (none)

### Planned files to edit

- `src/contracts/testing/history.ts`
- `src/contracts/testing/fixtureModules.ts`
- `src/contracts/history.test.ts`
- `src/contracts/history.modules.test.ts`

### Optional files that may be edited

- (none)

### Boundary contracts

Producer: `checkHistory` in `src/contracts/testing/history.ts`. Consumers: the history tests now, and the cut and the opening's tests from phase-03 on. The stable shape is `checkHistory({ registry, lock, opened, sourceOf, shapeOf, upgradeOf }) → readonly { format, stamp, message }[]`, where `opened` is the X.Y.Z that `package.json` names. `repositoryModules` answers for every locked stamp and for each written format's current stamp.

### Test strategy

- an unreleased stamp other than the opened version fails, naming the format, its stamp and the opened version — small · table · the spec's message text · in-phase · ac-stamp-ahead
- a current shape that is not its stamp's module's export, or whose module is missing, fails naming src/contracts/frozen/<format>/v<stamp>.ts — small · example · expected failure messages · in-phase · ac-shape-outside-module
- an edit to oxlint-baseline's shape at its locked 0.1.0 names 0.2.0, src/contracts/frozen/oxlint-baseline/v0.2.0.ts and the upgrade from 0.1.0 — small · example · the §5.4 message, exactly · in-phase · ac-edit-released
- a format stamped with the opened version, its shape and upgrade exported by that stamp's module and its old shape frozen, passes without its stamp in the lock — small · example · an empty failure list · in-phase · ac-change-taken
- an unreleased stamp with a patch part other than 0 fails, and X.Y.0 and X.0.0 pass — small · boundary · the §5.5 message naming the next minor's pnpm release:open · in-phase · ac-patch-stamp
- holdline's formats pass against the committed lock at package.json's version, and an edited frozen module still fails on its digest — medium · example · an empty failure list, then the digest message · in-phase
- repositoryModules gives the source, shape and upgrade of an unlocked current stamp's module — medium · example · the exports of a module written in a temporary root · in-phase

### Implementation order

1. `checkHistory`'s `opened` input and the unreleased-stamp rules in `src/contracts/testing/history.ts`, with the §5.4 message
2. `repositoryModules` loading the current stamp's module
3. `fixtureFailures`' opened version in `src/contracts/testing/fixtureModules.ts`
4. `src/contracts/history.modules.test.ts` expectations
5. `src/contracts/history.test.ts`: remove `releasedUnlocked` tests, add the new rules' tests
6. Remove `releasedUnlocked`

### Excluded scope

- The §5.1 rule against tags, opening 0.2.0, and the 0.1.0-as-published check (phase-02).
- Any change to `history.lock.json`, a frozen module, a format definition or `package.json`.
- `pnpm release:open` and `pnpm release:cut` (phases 03–06).

### Verification

The new describe shows each rule's exact message. The committed-lock test still gives `[]` with `opened` read from `package.json` (0.1.0). `releasedUnlocked` no longer exists anywhere in `src/`.

### Expected handoff content

The final signatures of `checkHistory` and `repositoryModules`, and the exact text of the four new messages. The default opened version of `fixtureFailures` and which tests pass another. Confirmation that `releasedUnlocked` is gone. Any deviation from the planned files, with its reason.

### Commit subject

`feat(contracts): hold unreleased stamps to the opened version`

### Commit body

checkHistory takes the version package.json names. An unreleased stamp must be that version (§5.2), never a patch (§5.5), with its shape exported by its stamp's module (§5.3). An edit to a released shape is told the opened version's stamp, its module path and the upgrade it exports (§5.4). releasedUnlocked, which held every format at 0.1.0 while the lock was empty, is replaced by these rules, as the spec requires.

---

## phase-02 — Open 0.2.0 and refuse a released version as the opened one {#phase-02-open-version}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`package.json` names 0.2.0 with its notes skeleton, and the checks fail whenever the opened version is one already tagged on another commit. The checks also prove that 0.1.0 is locked as published: each 0.1.0 module derives the JSON Schema tagged `v0.1.0`, and the released notes are unchanged.

### Detailed instructions

- Create `src/release/testing/run.ts`: a small process runner over `node:child_process` `spawnSync`. It runs `run(command, args, { cwd, env, stdio })`, with `stdio` either `pipe` (capture) or `inherit` (stream to the maintainer), and returns `{ code, stdout, stderr }`. It also offers a `git(cwd, args, env)` convenience. It never throws on a non-zero exit, and it never uses `as`, `!` or `any`.
- Create `src/release/testing/versions.ts`. `readVersion(root)` decodes `package.json` with an Effect Schema (`Schema.fromJsonString` of a struct with `version`, checked with `isStamp` from `src/contracts/stamp.ts`) and gives the version or a refusal naming `package.json`. `releasedTags(root, env)` gives every tag named `v<X.Y.Z>` with the commit it names: use `git for-each-ref` over `refs/tags/v*`, peeling an annotated tag (`%(*objectname)`, falling back to `%(objectname)` for a lightweight one), and ignore tags that are not `v` plus a stamp. Also add `highestReleased(tags)`, `nextMinor(version)` (X.(Y+1).0), and the pure `releasedVersionRefusal({ version, tags, head })`. It gives `null`, or, when `v<version>` names a commit other than `head`, a message naming the tag and asking for `pnpm release:open <nextMinor>`, e.g. ``package.json names 0.1.0, released as v0.1.0: open the next version with `pnpm release:open 0.2.0` ``.
- Create `src/release/testing/versions.test.ts` against scratch repositories made with `fixtureRepository` from `src/adapters/testing/fixtureRepository.ts`. Tag the first commit `v0.1.0` (annotated and lightweight cases), commit again with `package.json` still at 0.1.0, and check that the refusal names `v0.1.0` and `pnpm release:open`. On the tagged commit itself, and on a commit whose `package.json` names 0.2.0, there is no refusal (`ac-version-released`). Also check the decoder's refusals: no `version`, `0.2`, `v0.2.0`, text that is not JSON. Create the tags with git in the scratch repository only. Run git there with `-c tag.gpgSign=false` or a lightweight/annotated tag that needs no key, so the maintainer's configuration never signs.
- In `src/contracts/history.test.ts`, add a describe for the repository's opened version, reading holdline's root. (a) `releasedVersionRefusal` with the version `readVersion` gives, the tags `releasedTags` gives and `git rev-parse HEAD` is `null` (§5.1). (b) `docs/releases/<version>.md` exists and its first line is `# holdline <version>` (§5.21, and the invariant the openings keep from here on). (c) For every format the lock records at 0.1.0, `frozenModulePath(format, "0.1.0")` exists, and the JSON Schema derived from that module's export equals, as parsed JSON, `git show v0.1.0:json/<format>.schema.json` (§5.20). Derive it with the derivation `json/` uses (`writtenJsonSchema` in `src/contracts/jsonSchema.ts`, or `defineFormats` over the module's export at stamp 0.1.0 with the format's comment). (d) For every `v<X.Y.Z>` tag that has `docs/releases/<X.Y.Z>.md`, the file's text equals `git show v<X.Y.Z>:docs/releases/<X.Y.Z>.md`. When the tag `v0.1.0` is missing, fail with a message asking to fetch the tags (`git fetch --tags`), never skip.
- Set `package.json`'s `version` to `0.2.0`, changing only that line. Create `docs/releases/0.2.0.md` holding exactly `# holdline 0.2.0` and a final newline. Leave `docs/releases/0.1.0.md` untouched.
- Regenerate the files that carry the version: run `pnpm gen:usage-spec`, then `pnpm gen:reference`, and commit `holdline.usage.kdl` and `docs/cli/reference.md` as generated (`src/cli/main.test.ts` holds both fresh). Do not edit them by hand.
- Before committing, check that the history check of phase-01 still passes with the opened version 0.2.0: every format is locked at 0.1.0, so no stamp is unreleased.

### Planned files to create

- `src/release/testing/run.ts`
- `src/release/testing/versions.ts`
- `src/release/testing/versions.test.ts`
- `docs/releases/0.2.0.md`

### Planned files to edit

- `src/contracts/history.test.ts`
- `package.json`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- (none)

### Boundary contracts

Producer: `src/release/testing/versions.ts`, which gives the opened version, the released tags with their commits, the highest released version, the next minor and the §5.1 refusal. Consumers: the repository checks in `src/contracts/history.test.ts` now, then `pnpm release:open` (phase-03) and `pnpm release:cut` (phase-05). Producer: `src/release/testing/run.ts` `run`/`git`, a non-throwing process runner with `cwd`, `env` and `stdio`, which every later release module uses.

### Test strategy

- package.json naming a version tagged on an earlier commit fails, naming the tag and pnpm release:open, and the same check passes on the tagged commit — medium · example · the refusal text in a scratch repository with v0.1.0 tagged · in-phase · ac-version-released
- an annotated tag is peeled to its commit, and a tag that is not v<X.Y.Z> is ignored — medium · example · the tag list of a scratch repository · in-phase
- package.json's version is decoded as X.Y.Z or refused naming package.json — small · boundary · a typed refusal for 0.2, v0.2.0, no version and text that is not JSON · in-phase
- every 0.1.0 module exists and derives the JSON Schema json/<format>.schema.json held at v0.1.0, and the 0.1.0 notes are unchanged since the tag — medium · example · git show v0.1.0 of each file · in-phase · ac-010-recorded
- the repository's opened version is not a released one and has its notes titled # holdline <version> — medium · smoke · package.json, the repository's tags and docs/releases/<version>.md · in-phase · ac-020-opened

### Implementation order

1. `src/release/testing/run.ts`
2. `src/release/testing/versions.ts` and `versions.test.ts`
3. `package.json` to 0.2.0 and `docs/releases/0.2.0.md`
4. `pnpm gen:usage-spec`, then `pnpm gen:reference`
5. The repository checks in `src/contracts/history.test.ts`

### Excluded scope

- `pnpm release:open` and its script (phase-03): this phase opens 0.2.0 by hand.
- Any change to `scripts/release/preflight.sh`, `release.test.ts` or the release workflow.
- Rewriting `docs/releases/0.1.0.md`.

### Verification

`package.json` names 0.2.0. `docs/releases/0.2.0.md` holds only its title. The new repository checks pass on the phase's worktree, where `v0.1.0` names an earlier commit and no `v0.2.0` exists. `holdline.usage.kdl` and `docs/cli/reference.md` say 0.2.0 and are what the generators write.

### Expected handoff content

The exported names and signatures of `src/release/testing/run.ts` and `src/release/testing/versions.ts`. The exact §5.1 refusal text. How the 0.1.0 JSON Schema is derived in the test. Confirmation that `holdline.usage.kdl` and `docs/cli/reference.md` were regenerated, not hand-edited. Any deviation from the planned files, with its reason.

### Commit subject

`feat(release): open 0.2.0 and refuse a released version as the opened one`

### Commit body

package.json names 0.2.0 with its notes skeleton, docs/releases/0.2.0.md, and the usage spec and command reference are regenerated for it. The checks now fail when the opened version is tagged on another commit (§5.1), naming the tag and pnpm release:open. They also prove that 0.1.0 is locked as published: each 0.1.0 module derives the JSON Schema tagged v0.1.0, and released notes are unchanged since their tag (§5.20). The release scripts' process runner and version reading live in src/release/testing/.

---

## phase-03 — pnpm release:open re-opens a cycle and restamps its unreleased stamps {#phase-03-release-open}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Above the default effort: the opening rewrites source text and moves modules with every refusal computed before the first write, a plan-then-apply design no code in the repository shows yet, and a wrong rewrite breaks the history check of every later cycle.

The maintainer runs `pnpm release:open <X.Y.Z>` to set the opened version. Unreleased notes move to the new version under a renamed title, or a skeleton is written. Each unreleased stamp's module moves to the new stamp's path and the definition follows it. Derived files are regenerated, nothing is committed, and a released or malformed version is refused before any file changes.

### Detailed instructions

- Create `src/release/testing/opening.ts`. It plans first and writes after: `planOpening(...)` computes every change and every refusal without writing, and `applyOpening(plan)` writes. A refusal therefore always comes before any file changes. Its inputs are explicit: `root`, the requested version text, the written formats as `{ name, stamp }` (from `holdline.formats` in the entry, given by hand in tests), the lock (read with `readLock` from `src/contracts/testing/history.ts`), the released tags (`releasedTags`), the current opened version (`readVersion`), the generators to run, an `env` for every process, and a `previousReleased` option. With that option set, a caller that has just released, or rehearses a release, gets the skeleton even though `v<current>` is not tagged yet. phase-05 and phase-06 use it.
- Refusals, each exit 1, naming what the spec names. `<arg> is not X.Y.Z` for anything `isStamp` refuses (e.g. `0.2`). A version at or below the highest released one: ``0.1.0 is released (v0.1.0): open a version above 0.1.0`` for an exact match, and ``0.0.9 is not above 0.1.0, the highest released version (v0.1.0): open a version above 0.1.0`` otherwise. A version whose patch part is not 0 while a format has an unreleased stamp (settled arbitration): name the formats and the next minor. A target notes file `docs/releases/<X.Y.Z>.md` that already exists while it would be written. A definition file that cannot be rewritten unambiguously (below). Opening the version already opened changes nothing and exits 0, saying so.
- `package.json`: replace the one `"version": "<current>"` line textually, so the file keeps its formatting for oxfmt, then decode the result again with `readVersion`.
- Notes (§5.16): when `docs/releases/<current>.md` exists, `v<current>` is not tagged and `previousReleased` is not set, move it to `docs/releases/<X.Y.Z>.md` with its first line rewritten to `# holdline <X.Y.Z>` and every other line kept. Otherwise write the skeleton `# holdline <X.Y.Z>` plus a newline.
- Restamp (§5.17): for every written format whose current stamp S is not in the lock, move `frozenModulePath(format, S)` to `frozenModulePath(format, X.Y.Z)`. Then rewrite its definition `src/contracts/<camelCase of the format name>.ts` (e.g. `oxlint-baseline` → `src/contracts/oxlintBaseline.ts`). Change exactly one `stamp: "<S>"` literal and the import specifier `./frozen/<format>/v<S>.js` to the new stamp. A `stamp:` literal of a frozen entry (`kit.frozen({ stamp: … })`) is an older, locked stamp and stays. Also rename, in both files, an identifier carrying the old stamp's suffix by the frozen modules' convention (`…V020` → `…V030`) when one is present. Refuse before writing when the definition has no such literal or more than one, or lacks the import.
- After writing, run the generators in order: `pnpm gen:json-schemas`, `pnpm gen:usage-spec`, `pnpm gen:reference` (settled arbitration: the usage spec and reference carry the version, and a restamp changes an `$id`). Export this list from `opening.ts` as the one the cut reuses. A generator that fails exits 1 naming it.
- Output, as the spec's surface shows: `✓ package.json: 0.2.0 → 0.3.0`, `✓ docs/releases/0.2.0.md → docs/releases/0.3.0.md` (or `✓ docs/releases/0.3.0.md: # holdline 0.3.0`), `✓ restamped oxlint-baseline 0.2.0 → 0.3.0 (src/contracts/frozen/oxlint-baseline/v0.3.0.ts)` per format, then `  nothing committed: commit the opening in a pull request`. Refusals go on stderr as `✗ …`. Write through an injected output sink so that tests capture it.
- Create the entry `src/release/testing/releaseOpen.ts`, a thin shell like `src/contracts/testing/writeJsonSchemas.ts`. The root is the repository, from `import.meta.url`. The formats come from `holdline.formats` (`src/contracts/holdline.ts`) and the generators from `opening.ts`. It takes exactly one argument (otherwise usage on stderr and exit 1), sets `process.exitCode`, and never commits. Add the script `"release:open": "tsx src/release/testing/releaseOpen.ts"` to `package.json`.
- Create `src/release/testing/scratchRelease.ts`, the scratch repository the release tests share from here on: a temporary repository on `main` and its folder's removal; a file writer; and an isolated git environment, with `GIT_CONFIG_GLOBAL` an empty temporary file, `GIT_CONFIG_NOSYSTEM=1`, and identity and `commit.gpgsign=false`/`tag.gpgSign=false` in the repository's own config. This keeps the maintainer's global configuration, keys and hooks out of every test. Also give it helpers to tag, and to take a snapshot of `git status --porcelain`, the branches' commits and the tags, for the "nothing changed" assertions. Every git it runs uses that env. phase-05 extends it with a bare `origin` and a signing key.
- Create `src/release/testing/opening.test.ts` over scratch repositories with fake generators (`process.execPath` with `-e` scripts that write or do nothing). (1) `ac-open`: opened 0.2.0, written notes, oxlint-baseline's definition and its `v0.2.0.ts` module, the lock recording only 0.1.0. After opening 0.3.0: `package.json` names 0.3.0, `docs/releases/0.3.0.md` holds the same lines under `# holdline 0.3.0`, `docs/releases/0.2.0.md` and `v0.2.0.ts` are gone, `v0.3.0.ts` exists, and the definition says `stamp: "0.3.0"` and imports `v0.3.0.js`. The history check then passes: `checkHistory` over a registry at 0.3.0 whose shape is the module's export, opened 0.3.0, with the modules `repositoryModules` reads in the scratch root. The scratch module re-exports a real in-repository shape by absolute path, as `src/contracts/history.test.ts` does. No commit was made. (2) `ac-open-skeleton`: no notes, so a skeleton. (3) `ac-open-refuses`: with `v0.1.0` tagged, `0.1.0`, `0.0.9` and `0.2` each exit 1 with the git snapshot and every file unchanged, and the first two name 0.1.0. (4) The patch refusal and the ambiguous-definition refusal change no file. (5) `previousReleased` writes a skeleton and leaves the current notes in place.
- No test calls the opening with holdline's own root, and none spawns `releaseOpen.ts`: a success there would rewrite the real repository.

### Planned files to create

- `src/release/testing/opening.ts`
- `src/release/testing/opening.test.ts`
- `src/release/testing/releaseOpen.ts`
- `src/release/testing/scratchRelease.ts`

### Planned files to edit

- `package.json`

### Optional files that may be edited

- `src/release/testing/versions.ts`
- `src/release/testing/run.ts`

### Boundary contracts

Producer: `src/release/testing/opening.ts`. It gives a plan of the opening (or a refusal) computed before any write, applies it, and exports the generator list. Consumers: the `pnpm release:open` entry, and the cut's opening of the next minor (phase-05) and the rehearsal (phase-06), which pass `previousReleased`. It relies on `versions.ts` (version, tags), on `history.ts` (`readLock`, `frozenModulePath`) and on `holdline.formats` for the entry only. Producer: `src/release/testing/scratchRelease.ts`, a scratch repository with an isolated git env, shared by the release tests.

### Test strategy

- re-opening 0.2.0 as 0.3.0 moves the version, the notes under a renamed title and the unreleased module and stamp, after which the history check passes and nothing is committed — medium · example · the scratch repository's files and checkHistory's empty failure list · in-phase · ac-open
- opening with no notes for the opened version writes only # holdline <X.Y.Z> — medium · example · the skeleton text · in-phase · ac-open-skeleton
- 0.1.0, 0.0.9 and 0.2 are refused with exit 1 before any file or ref changes, the first two naming 0.1.0 — medium · table · exit code, message, and the git and file snapshot before and after · in-phase · ac-open-refuses
- a patch version while a stamp is unreleased, and a definition without exactly one current stamp literal, are refused before any write — medium · example · the refusal and an unchanged snapshot · in-phase
- after a release the opening writes a skeleton and keeps the released notes — medium · example · both notes files' text · in-phase

### Implementation order

1. `scratchRelease.ts`
2. `planOpening`: argument, tags, version, notes, restamp, with every refusal
3. `applyOpening` and the generators
4. `opening.test.ts`
5. The entry `releaseOpen.ts` and the `release:open` script

### Excluded scope

- Committing or pushing the opening: `pnpm release:open` commits nothing.
- The cut and the rehearsal (phases 04–06).
- Composing an upgrade chain across several stamps of one format (a non-goal).

### Verification

In a scratch repository, the reopening tests show the file moves, the rewritten definition and the passing history check, and no commit. Every refusal case shows an identical git and file snapshot before and after. `package.json` has the `release:open` script.

### Expected handoff content

The signatures of `planOpening`/`applyOpening` (or whatever the module exports), the `previousReleased` option and the exported generator list. The `scratchRelease.ts` API, with its isolated env. The exact output and refusal lines. Any deviation from the planned files, with its reason.

### Commit subject

`feat(release): pnpm release:open re-opens a cycle and restamps unreleased stamps`

### Commit body

pnpm release:open <X.Y.Z> sets package.json's version, moves the unreleased notes under a renamed title or writes a skeleton, and moves each unreleased stamp's module and definition to the new stamp (§5.16, §5.17). It then regenerates json/, holdline.usage.kdl and docs/cli/reference.md, and commits nothing. It refuses a malformed version, one not above every v<X.Y.Z> tag, and a patch version while a stamp is unreleased, before changing any file (§5.18). Its tests run on scratch repositories with an isolated git configuration.

---

## phase-04 — The cut's file steps: freeze the cycle's stamps and list them in the notes {#phase-04-freezing}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The steps a cut takes in the working tree exist and are tested on their own. The cut locks each format whose current stamp is the opened version at its module's digest, leaving every locked stamp as it was. It appends a `## Formats` section to the notes when it froze anything, and it regenerates what derives from the shapes and the commands.

### Detailed instructions

- Create `src/release/testing/freezing.ts` with explicit inputs (root, the written formats as `{ name, stamp }`, the lock, the opened version) and no git.
- `cycleStamps`: the formats whose current stamp equals the opened version and which the lock does not record at it, in the registry's order.
- `freeze` (§5.8): for each of them, read `frozenModulePath(format, stamp)` under the root and record `digestOf(source)` (from `src/contracts/testing/history.ts`) under the format, after its existing stamps. Every entry already in the lock stays byte for byte, in its order. Refuse, before writing, when a module is missing. Write `history.lock.json` as the committed file has it: two-space JSON with a final newline, which oxfmt keeps. Return what was frozen, each with its previous stamp: the highest stamp the lock recorded for that format before, or none for a new format.
- `formatsSection` (§5.9): one line per frozen format, using `stampUrl` from `src/contracts/stamp.ts`. Format: ``- `oxlint-baseline` is stamped 0.2.0: https://unpkg.com/@lbdremy/holdline@0.2.0/json/oxlint-baseline.schema.json. A file stamped 0.1.0 is still read, upgraded in memory; holdline 0.1.0 refuses a file stamped 0.2.0.`` For a format with no previous stamp: ``- `<format>` is new, stamped <X.Y.Z>: <url>.``
- `completeNotes`: when anything was frozen, append to `docs/releases/<X.Y.Z>.md` a blank line, `## Formats`, a blank line and the section's lines, keeping every line the maintainer wrote. When nothing was frozen, leave the file byte for byte (`ac-cut-no-format`).
- `regenerate`: run, in order, the generator list that `src/release/testing/opening.ts` exports, through `run` from `src/release/testing/run.ts`, stopping at the first failure and naming it. Take the list and the env as inputs so tests pass fakes.
- Each step reports its line for the cut's output: `✓ froze oxlint-baseline 0.2.0 in history.lock.json` (one line naming every frozen format, or `✓ froze nothing: every format is locked`), and `✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md`.
- Also report the paths each step wrote. The cut stages exactly those (phase-05), and the rehearsal snapshots them (phase-06).
- Create `src/release/testing/freezing.test.ts` over temporary folders (no git needed). Cover: a lock with seven formats at 0.1.0, oxlint-baseline stamped 0.2.0 with a `v0.2.0.ts`, so 0.2.0 is added at the module's digest and every 0.1.0 entry is unchanged (the lock part of `ac-cut-releases`). The notes keep their lines and end with the `## Formats` section naming the 0.2.0 stamp URL (the notes part of `ac-cut-releases`). Every format locked, so the lock and notes are byte for byte as before (`ac-cut-no-format`). A missing module is refused with nothing written. The section's text for a changed format and for a new one. Regeneration runs the fakes in order and stops at a failing one.

### Planned files to create

- `src/release/testing/freezing.ts`
- `src/release/testing/freezing.test.ts`

### Planned files to edit

- (none)

### Optional files that may be edited

- `src/release/testing/opening.ts`
- `src/release/testing/run.ts`

### Boundary contracts

Producer: `src/release/testing/freezing.ts`. It gives the cycle's stamps, the frozen lock written, the notes completed, the regeneration, each step's output line, and the paths each step wrote. Consumers: the cut (phase-05) and the rehearsal (phase-06). It reads the lock and digests through `src/contracts/testing/history.ts` and the stamp URL through `src/contracts/stamp.ts`.

### Test strategy

- the cut locks each format stamped with the opened version at its module's digest and leaves every locked entry unchanged — medium · example · digestOf of the module's text and the prior entries byte for byte · in-phase · ac-cut-releases
- the notes keep the maintainer's lines and end with a ## Formats section naming each frozen format's stamp URL and its older stamp — small · example · the spec's Formats line · in-phase · ac-cut-releases
- a cut that freezes nothing leaves history.lock.json and the notes byte for byte — medium · example · the files before and after · in-phase · ac-cut-no-format
- a missing module is refused before any write, and a failing generator stops the regeneration naming it — medium · example · the refusal and the unchanged files · in-phase

### Implementation order

1. `cycleStamps` and `formatsSection` (pure)
2. `freeze` and `completeNotes`
3. `regenerate`
4. `freezing.test.ts`

### Excluded scope

- Git, preconditions, the notes check, the release checks, commit, tag, push and opening (phase-05).
- The rehearsal (phase-06).
- Any change to holdline's own `history.lock.json` or notes.

### Verification

The freezing tests show the lock and notes before and after, for one frozen format and for none, with every 0.1.0 entry unchanged byte for byte.

### Expected handoff content

The exported functions of `src/release/testing/freezing.ts` with their signatures. The output lines. How the written paths are reported. The exact `## Formats` text. Any deviation from the planned files, with its reason.

### Commit subject

`feat(release): freeze the cycle's stamps and list them in the notes`

### Commit body

The cut's working-tree steps, on their own. Each format stamped with the opened version is locked in history.lock.json at its module's digest, every locked entry left as it was (§5.8). The release notes gain a ## Formats section naming each new stamp URL when anything was frozen (§5.9). json/, holdline.usage.kdl and docs/cli/reference.md are regenerated (§5.10). phase-05's cut and phase-06's rehearsal compose these steps.

---

## phase-05 — pnpm release:cut releases the opened version or changes nothing {#phase-05-release-cut}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** Stronger model: the phase designs a transactional orchestration of git (preconditions, signing, an atomic push, rollback at every failure point) that no code in the repository shows yet, and a mistake there commits, tags or pushes the maintainer's real release wrongly.

`pnpm release:cut` runs only from a releasable `main` with written notes. It freezes, completes the notes and regenerates, then runs the preflight and every check the release workflow runs. Only then does it commit `release: <X.Y.Z>`, sign the tag `v<X.Y.Z>`, push both in one atomic push, and open the next minor. Any failure before the push leaves the repository as it was.

### Detailed instructions

- Create `src/release/testing/cut.ts` with `cut(options) → exit code`. Its options: `root`, `env` (every process gets it), the written formats `{ name, stamp }`, the generators (from `opening.ts`), the checks, and an output sink. The entry passes the real values. Tests pass a scratch repository, an isolated env and fakes. Export `releaseChecks(version)`, the release workflow's checks in its order: `bash scripts/release/preflight.sh v<X.Y.Z>` (labelled `preflight v<X.Y.Z>`), `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build`, `bash scripts/package/verify.sh` (labelled `package verification`).
- Preconditions (§5.6), before any file changes, each a refusal with exit 1 naming the condition: HEAD is the branch `main`. `git status --porcelain` is empty. After `git fetch origin` (refs only), `main` and `origin/main` name the same commit. `v<X.Y.Z>` of the opened version (`readVersion`) is tagged neither locally (`git rev-parse -q --verify refs/tags/v<X.Y.Z>`) nor on origin (`git ls-remote --tags origin refs/tags/v<X.Y.Z>`). git can sign: `git commit-tree -S -m probe HEAD^{tree}` succeeds, a throwaway object no ref points to (settled arbitration). Success prints `✓ on main, clean, level with origin/main; v<X.Y.Z> is not tagged; tags can be signed`.
- Notes (§5.7): `docs/releases/<X.Y.Z>.md` missing, or holding nothing but its title once trimmed, is refused with exit 1 before any change: `✗ docs/releases/<X.Y.Z>.md holds only its title: write what <X.Y.Z> changes for a user` (or `is missing`). Success prints `✓ notes: docs/releases/<X.Y.Z>.md`. Also read the lock with `readLock` and refuse a malformed one here.
- Then freeze, complete the notes and regenerate with `src/release/testing/freezing.ts`. Then run every check of `releaseChecks` in order with `stdio: inherit` in the entry, so the maintainer sees each check's output, stopping at the first failure. Success prints `✓ preflight v<X.Y.Z>, check:full, audit:security, site:build, build, package verification`.
- Rollback (§5.12): record the starting commit S before any change. On any failure before the push, delete `v<X.Y.Z>` if the cut created it, then `git reset --hard S` and `git clean -fd`; the tree was clean at the start, so this restores it exactly. Print `✗ <step> failed (output above): nothing committed, tagged or pushed; the working tree is as it was` and exit 1. Run the rollback from a `finally`-style path so that an unexpected exception also rolls back.
- Commit and tag (§5.13): stage exactly the paths the freezing steps reported (`git add -- <paths>`). If `git status --porcelain` then shows anything else, fail and roll back, naming the files (settled arbitration). Then `git commit -m "release: <X.Y.Z>"` with the maintainer's own git configuration (no `-c user.*`, no `--no-gpg-sign`), and `git tag -s -m "holdline <X.Y.Z>" v<X.Y.Z>`. Print `✓ committed "release: <X.Y.Z>", tagged v<X.Y.Z> (signed)`.
- Push (§5.14): `git push --atomic origin refs/heads/main refs/tags/v<X.Y.Z>`. On refusal: delete the local tag, `git reset --hard S`, print `✗ the push of main and v<X.Y.Z> was refused: <git's reason>; nothing reached origin` and exit 1 (settled arbitration). On success print `✓ pushed main and v<X.Y.Z>: the release workflow publishes <X.Y.Z>`.
- Opening (§5.15): call the opening from `src/release/testing/opening.ts` for `nextMinor(X.Y.Z)` with `previousReleased` set (no restamp is due: every stamp was just locked). Stage exactly the files it wrote, `git commit -m "release: open <next>"`, and `git push origin refs/heads/main`. Print `✓ opened <next>: package.json, docs/releases/<next>.md` and `✓ pushed main`, exit 0. If that push is refused: `git reset --hard` to the release commit, then print that the release is out (`v<X.Y.Z>` is pushed) and ``open <next> with `pnpm release:open <next>` and commit it in a pull request``, and exit 1. If the opening itself fails before its commit, reset to the release commit and say the same.
- Create the entry `src/release/testing/releaseCut.ts`, a thin shell like `releaseOpen.ts`: root from `import.meta.url`, `env` the process's, formats from `holdline.formats`, generators from `opening.ts`, checks `releaseChecks(version)`, output to stdout/stderr, `process.exitCode`. In this phase it takes no argument, and any argument is refused with exit 1 and a usage line; phase-06 adds `--rehearse`. Add `"release:cut": "tsx src/release/testing/releaseCut.ts"` to `package.json`.
- Extend `src/release/testing/scratchRelease.ts` with what the cut's tests need. A bare `origin` in a temporary folder, `main` pushed. A throwaway SSH signing key (`ssh-keygen -t ed25519 -N "" -q -f <tmp>/key`) set in the scratch repository's own config (`gpg.format=ssh`, `user.signingkey=<tmp>/key`, `gpg.ssh.allowedSignersFile` naming the scratch identity and the public key) so that `git tag -v` verifies, and a variant whose key file does not exist (cannot sign). A second clone, to push a commit or a tag to origin behind the cut's back. A `pre-receive` hook on the bare origin that refuses every push, and one that refuses a push carrying no `refs/tags/` ref (the opening's push). A ready-to-cut fixture: `package.json` at 0.2.0, written notes, `history.lock.json` with formats at 0.1.0 and `oxlint-baseline` stamped 0.2.0 with its `v0.2.0.ts`, and fake generators and checks (`process.execPath -e …`). Every git uses the isolated env.
- Create `src/release/testing/cut.test.ts`. (1) `ac-cut-preconditions`: off `main`, an uncommitted change, `main` one commit behind `origin/main`, `v0.2.0` tagged locally, `v0.2.0` tagged only on origin, and a key that cannot sign. Each exits 1 naming its condition, with `git status`, the commits and the tags as before. (2) `ac-cut-notes-skeleton`: notes holding only `# holdline 0.2.0` exit 1 naming the file, no file changed. (3) `ac-cut-releases`: a full cut. `origin/main`'s parent commit is `release: 0.2.0`, tagged `v0.2.0`, and `git tag -v v0.2.0` succeeds. In that commit the lock records oxlint-baseline 0.2.0 at its module's digest with every 0.1.0 entry unchanged, the notes keep their lines and end with the `## Formats` section, and the generated files are what the fake generators wrote. The next commit, `release: open 0.3.0`, sets `package.json` to 0.3.0 and adds `docs/releases/0.3.0.md` holding only its title. (4) `ac-cut-runs-checks`: fake checks that each record `git rev-parse HEAD` and their order to a file outside the repository, so that each ran, in `releaseChecks`' order, while HEAD was still the starting commit. A small test also asserts that `releaseChecks("0.2.0")` is exactly the six commands above, in that order. (5) `ac-cut-check-fails`: a failing fake check named `pnpm knip`, so exit 1 naming it, no new commit or tag locally or on origin, `git status` clean, the lock and notes as before. (6) `ac-cut-push-refused`: origin refuses every push, so exit 1 naming the refusal, origin has neither the release commit nor `v0.2.0`, and the local tag and commit are rolled back. (7) `ac-open-push-refused`: origin accepts the release push and refuses the opening's, so the output says the release is out and prints `pnpm release:open 0.3.0`, and origin has `v0.2.0`. (8) A fake check that edits a tracked file outside the cut's paths fails the cut and rolls back.
- No test calls `cut` with holdline's root, and none spawns `releaseCut.ts`. No test reads or uses the maintainer's git configuration, keys or credentials: every git process in the tests gets the isolated env.

### Planned files to create

- `src/release/testing/cut.ts`
- `src/release/testing/cut.test.ts`
- `src/release/testing/releaseCut.ts`

### Planned files to edit

- `src/release/testing/scratchRelease.ts`
- `package.json`

### Optional files that may be edited

- `src/release/testing/run.ts`
- `src/release/testing/versions.ts`
- `src/release/testing/opening.ts`
- `src/release/testing/freezing.ts`

### Boundary contracts

Producer: `cut(options)` in `src/release/testing/cut.ts` and `releaseChecks(version)`. Consumers: the `pnpm release:cut` entry, and the rehearsal (phase-06), which reuses the same steps without git, notes check or release checks. Consumed: `versions.ts` (version, tags, next minor), `freezing.ts` (steps and written paths), `opening.ts` (the next minor's opening with `previousReleased`), `run.ts`. The external contract is git's: the maintainer's own configuration signs the commit and tag; the cut adds no signing configuration of its own.

### Test strategy

- each unreleasable state is refused with exit 1 naming it, before any change to files, commits or tags — medium · table · the message and the git snapshot before and after · in-phase · ac-cut-preconditions
- notes holding only their title, or missing, are refused naming the file with nothing changed — medium · example · the refusal and the unchanged files · in-phase · ac-cut-notes-skeleton
- a cut puts release: 0.2.0 with a verifiable signed v0.2.0 on origin, its lock, notes and generated files as specified, followed by release: open 0.3.0 — medium · example · origin's refs, git tag -v, and the files in each commit · in-phase · ac-cut-releases
- the preflight and every release check run, in the workflow's order, before the release commit exists — medium · example · the HEAD each fake check recorded, and the spec's list of checks · in-phase · ac-cut-runs-checks
- a failing check leaves no new commit or tag locally or on origin and a clean tree with the lock and notes as before — medium · example · the git snapshot and file text before and after · in-phase · ac-cut-check-fails
- a refused release push lands neither main nor the tag on origin, and the local tag and commit are rolled back — medium · example · origin's refs behind a refusing pre-receive hook · in-phase · ac-cut-push-refused
- a refused opening push says the release is out and prints pnpm release:open <next>, with v0.2.0 on origin — medium · example · the output and origin's tags · in-phase · ac-open-push-refused
- a check that changes a tracked file outside the cut's paths fails the cut and rolls it back — medium · example · the refusal naming the file and a clean tree · in-phase

### Implementation order

1. `scratchRelease.ts`: bare origin, signing key, second clone, refusing hooks, ready-to-cut fixture
2. `cut.ts`: preconditions and notes check
3. Freezing steps, release checks and rollback
4. Commit, signed tag, atomic push
5. The next minor's opening and its push
6. `cut.test.ts`
7. The entry `releaseCut.ts` and the `release:cut` script

### Excluded scope

- `--rehearse` (phase-06).
- Any change to `scripts/release/preflight.sh`, `scripts/package/verify.sh`, `release.test.ts` or `.github/**`.
- Running the cut, or any commit, tag, signature or push, in holdline's own repository.

### Verification

The cut's tests run every spec scenario on a scratch repository with a bare origin and a throwaway SSH key. `git tag -v` accepts the release tag there. Every failure scenario shows origin's refs and the local snapshot unchanged. `releaseChecks` matches the release workflow's order.

### Expected handoff content

The `cut` options and the exit codes. `releaseChecks`. The rollback rules for each failure point. The output lines. The `scratchRelease.ts` additions (origin, signing key, hooks, fixture) that phase-06 reuses. Any deviation from the planned files, with its reason.

### Commit subject

`feat(release): pnpm release:cut releases the opened version or changes nothing`

### Commit body

pnpm release:cut refuses an unreleasable state or a notes skeleton before changing anything (§5.6, §5.7). It freezes, completes the notes and regenerates, then runs the preflight and every check the release workflow runs (§5.11). It commits release: <X.Y.Z>, signs v<X.Y.Z> with the maintainer's key, and pushes main and the tag in one atomic push (§5.13, §5.14), then commits and pushes the next minor's opening (§5.15). Any failure before the push rolls the repository back to where it started (§5.12). Its tests run against scratch repositories with a bare origin, refusing hooks and a throwaway SSH signing key.

---

## phase-06 — pnpm release:cut --rehearse rehearses a cut and the next opening {#phase-06-rehearsal}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

Anyone can run `pnpm release:cut --rehearse` on any checkout, a pull request's included. It freezes, completes the notes, regenerates and opens the next minor in the working tree, with no git check, notes check, commit, tag or push. It then runs `pnpm typecheck` and `pnpm test` on the result, and puts the working tree back exactly as it found it. A test that would break at the next release therefore breaks now.

### Detailed instructions

- Create `src/release/testing/workingTree.ts`: `snapshot(root, files, folders)` records, for each file, its bytes or its absence, and for each folder (`json/`) the set of its files with their bytes. It returns a `restore()` that writes back every recorded file, deletes every file that did not exist, and removes folder files that were added. A rehearsal may run on a dirty tree, so it never uses `git reset` or `git clean` (settled arbitration). Add `src/release/testing/workingTree.test.ts`: a modified, a created, a deleted file and an added folder file are all restored, and an unrelated uncommitted edit is untouched.
- In `src/release/testing/cut.ts`, add the rehearsal: `rehearse(options) → exit code`, sharing the freezing steps and the opening with the cut. It prints `~ rehearsal of <X.Y.Z>: no git check, no notes check, nothing committed, tagged or pushed`. It takes a snapshot of every path the steps may write before any write: `history.lock.json`, `package.json`, `docs/releases/<X.Y.Z>.md`, `docs/releases/<next>.md`, `holdline.usage.kdl`, `docs/cli/reference.md`, the folder `json/`, and the module and definition files the opening would move (none after a freeze, but take them from the plan, not by assumption). It freezes, completes the notes and regenerates. It opens `nextMinor` with `previousReleased` set, so the cut version's notes stay and the next gets a skeleton. It runs the rehearsal checks, `pnpm typecheck` then `pnpm test` by default, injectable for tests. It restores in a `finally`, prints `✓ working tree as it was`, and exits 0 when both pass, or 1 naming the failed one (`✗ pnpm test failed (output above)`). It runs no git command that writes, no preflight, no release check and no notes check.
- In `src/release/testing/releaseCut.ts`, accept `--rehearse` as the only argument. Any other argument stays refused with a usage line. Wire `rehearse` with the real root, formats, generators and the default rehearsal checks.
- Create `src/release/testing/rehearsal.test.ts` over scratch repositories from `scratchRelease.ts`, with fake generators and fake rehearsal checks. (1) `ac-rehearse`: a fake test command fails unless `package.json` names 0.2.0, printing its test's name; the rehearsal opens 0.3.0, so it exits 1 naming the failing check. The fake's output names the test, and `git status`, the commits and the tags are as before, with nothing pushed to the bare origin. (2) `ac-rehearse-green`: opened 0.2.0, notes that are only a skeleton, every format locked, passing fakes, so exit 0 and the files and `git status --porcelain` byte for byte as before. (3) A rehearsal on a dirty tree (an uncommitted edit to an unrelated file, and to the notes) keeps both edits. (4) A rehearsal that freezes oxlint-baseline 0.2.0: while the fake checks run, the lock records 0.2.0, the notes carry `## Formats` and `package.json` names 0.3.0 (a fake check records them); afterwards all are as before.
- No test runs the real `pnpm typecheck` or `pnpm test` through the rehearsal (that would recurse into the suite), and none calls `rehearse` with holdline's root or spawns `releaseCut.ts`.

### Planned files to create

- `src/release/testing/workingTree.ts`
- `src/release/testing/workingTree.test.ts`
- `src/release/testing/rehearsal.test.ts`

### Planned files to edit

- `src/release/testing/cut.ts`
- `src/release/testing/releaseCut.ts`

### Optional files that may be edited

- `src/release/testing/scratchRelease.ts`
- `src/release/testing/opening.ts`
- `src/release/testing/freezing.ts`
- `src/release/testing/cut.test.ts`

### Boundary contracts

Producer: `rehearse(options)` in `src/release/testing/cut.ts`, behind `pnpm release:cut --rehearse`. Consumer: the CI job the maintainer adds outside the run (`run: pnpm release:cut --rehearse`), which needs exit 0 or 1 and a working tree left as found. Producer: `src/release/testing/workingTree.ts`, a snapshot and restore of named files and folders.

### Test strategy

- a test that passes only while package.json names 0.2.0 makes the rehearsal exit 1 naming it, with git status, commits, tags and origin as before — medium · example · the exit code, the output and the git snapshot · in-phase · ac-rehearse
- on an opened version with skeleton notes and passing checks the rehearsal exits 0 and leaves the working tree as it was — medium · example · every written file and git status --porcelain byte for byte · in-phase · ac-rehearse-green
- the checks see the frozen lock, the Formats section and the next version, and the rehearsal restores all of them afterwards, keeping a dirty tree's edits — medium · example · what a fake check recorded and the files after · in-phase
- a snapshot restores modified, created and deleted files and added folder files, and leaves other files alone — medium · example · the files' bytes before and after · in-phase

### Implementation order

1. `workingTree.ts` and its test
2. `rehearse` in `cut.ts`
3. `--rehearse` in `releaseCut.ts`
4. `rehearsal.test.ts`

### Excluded scope

- The CI job that runs the rehearsal: `.github/` is the maintainer's, added after the merge.
- Running the real `pnpm release:cut --rehearse` from the phase. Whether that is granted is the plan's open question `q-rehearse-grant`; without a grant, the maintainer runs it on the branch before merging.

### Verification

The rehearsal's tests show the exit code and the working tree before and after, a dirty one included. The `release:cut` entry accepts `--rehearse` and still refuses any other argument.

### Expected handoff content

The `rehearse` options and the default rehearsal checks. The snapshot list of paths and how it is derived. The output lines. The exact CI step the maintainer adds (`run: pnpm release:cut --rehearse`). Any deviation from the planned files, with its reason.

### Commit subject

`feat(release): pnpm release:cut --rehearse rehearses a cut and the next opening`

### Commit body

The rehearsal freezes, completes the notes, regenerates and opens the next minor in the working tree, with no git check, no notes check and nothing committed, tagged or pushed. It then runs pnpm typecheck and pnpm test, and restores every file it wrote from a snapshot, also on a dirty tree (§5.19). A test that only holds until the next release now fails on the pull request that wrote it, once the maintainer's CI job runs it.

---

## phase-07 — Document the release cycle {#phase-07-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`docs/release.md` describes the new process for the maintainer: the opened version, writing the notes during the cycle, `pnpm release:cut` and what it guarantees, `pnpm release:open`, and the rehearsal with the CI step to add. `docs/formats.md` keeps its promises and gains the contributor's path for changing a format during a cycle.

### Detailed instructions

- Rewrite the release sections of `docs/release.md`, keeping `One-time setup, by hand` and `Redeploying the site` as they are. Follow the spec's §11 example: on an up-to-date `main` with `docs/releases/0.2.0.md` written, `pnpm release:cut` locks the cycle's stamps, completes the notes, regenerates, runs every check, commits `release: 0.2.0`, signs and pushes `v0.2.0`, then opens 0.3.0.
- Sections to write. The cycle: `package.json` names the opened version, never a released one; its notes start as a skeleton and are written for users in pull requests during the cycle. Cutting a release: the preconditions (on `main`, clean, level with `origin/main`, the tag not taken, git able to sign: configure `user.signingkey` and `gpg.format` as for `git tag -s`), what it runs, in order, and the output it prints. What a failure leaves: nothing committed, tagged or pushed before the push; nothing on origin when the push is refused; the release out and `pnpm release:open <next>` to finish when only the opening's push is refused. Re-opening: `pnpm release:open <X.Y.Z>`, when to use it (a patch, or a major), that it restamps the unreleased stamps and commits nothing, and that a patch is refused while a format change is pending. The rehearsal: `pnpm release:cut --rehearse`, what it does and does not do. A failed release, kept for a workflow that fails after the tag is pushed: delete and re-push the tag, or fix forward once npm has published.
- Name the CI step the maintainer adds, in a short note: a job beside `ci` in `.github/workflows/ci.yml`, with the same checkout (`fetch-depth: 0`), pnpm, mise and install steps, then `- name: Release rehearsal` with `run: pnpm release:cut --rehearse`.
- In `docs/formats.md`, `## Across upgrades`: change the `Until the first release` paragraph to say that 0.1.0 was the first release and that its shapes are locked. Keep every promise below it. Add the contributor's path: a change to a format takes the opened version's stamp, the version `package.json` names; the new shape and the `upgrade` from the old stamp go in `src/contracts/frozen/<format>/v<opened>.ts`; the old shape is listed as frozen; the history check names the stamp, module and upgrade when a released shape is edited in place; and no format changes in a patch cycle (re-open a minor with `pnpm release:open`).
- Keep the documents' voice: short declarative sentences, commands in code spans, no marketing. `docs/` is outside oxfmt, so keep line lengths as the files already have them.
- Optionally add `pnpm release:cut` and `pnpm release:open` to the `Commands` list of `AGENTS.md`, one line each, saying both are the maintainer's.

### Planned files to create

- (none)

### Planned files to edit

- `docs/release.md`
- `docs/formats.md`

### Optional files that may be edited

- `AGENTS.md`

### Test strategy

- (none)

### Implementation order

1. `docs/formats.md` `Across upgrades`
2. `docs/release.md` release process, re-opening, rehearsal, CI step, failed release
3. Optionally `AGENTS.md`

### Excluded scope

- `ROADMAP.md`: marking `release-cycle` done is the maintainer's.
- `docs/releases/*.md`: the notes are the maintainer's.
- `.github/workflows/ci.yml` itself.

### Verification

`pnpm site:build` is not in the gate, so check by reading: every command the pages name exists in `package.json` (`release:cut`, `release:open`, `release:cut --rehearse`), every link between pages points to an existing page, and the output examples match the lines the cut and opening print.

### Expected handoff content

The sections of `docs/release.md` and the paragraph changed in `docs/formats.md`. The CI step as written for the maintainer. Whether `AGENTS.md` was touched. Any deviation from the planned files, with its reason.

### Commit subject

`docs(release): document the opened version, release:cut and release:open`

### Commit body

docs/release.md describes the new cycle: the opened version and its notes, pnpm release:cut with its preconditions, checks, signed tag, atomic push and the next opening, what each failure leaves, pnpm release:open, and the rehearsal with the CI step the maintainer adds. docs/formats.md keeps its promises across upgrades and gains the contributor's path for changing a format under the opened version's stamp.
