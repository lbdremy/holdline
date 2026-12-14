---
status: Completed
source-spec: docs/specs/2612140920-rehearse-every-check.md
completes-spec: true
approved:
  date: 2026-12-14
  baseline: 019af98
---
# Rehearse every check

`pnpm release:cut --rehearse` today freezes, completes the notes, regenerates, opens the next minor, then runs only `pnpm typecheck` and `pnpm test`. This plan makes it run the cut's own release checks, from the cut's own list, on the cut's state (after the regeneration, before the opening). It refuses what the cut's commit would refuse: a file changed outside the cut's files that was not already changed when the rehearsal started. After that, it opens the next minor and runs the opening checks as before. The plan also makes the code scan give one verdict under macOS's grep and under GNU grep, pins the CI rehearsal job's shape in a test, and updates the release guide.

Phases, inside-out:

1. phase-01: the rehearsal's core (`src/release/testing/rehearsal.ts`): the release checks on the cut's state, the stop on failure, the refusal of a change outside the cut's files.
2. phase-02: the entry point's one list and its argument refusal, as a pure module with tests.
3. phase-03: the code scan's single verdict (`scripts/security/code-scan.sh`), with a test run under `/bin/bash` and the system grep.
4. phase-04: the CI rehearsal job's shape, pinned in `wirings.test.ts`. `ci.yml` itself needs no change: its rehearsal job already runs on pull_request and push to main, with fetch-depth 0, pnpm, mise (gitleaks, osv-scanner) and `pnpm release:cut --rehearse`.
5. phase-05: docs/release.md, "The rehearsal".

Protected paths a phase must edit. The maintainer lifts each one, for the run only, in a pre-run commit, and restores it after the merge. The open questions below decide whether each lift happens:

- `scripts/security/code-scan.sh`, for phase-03. The eval pattern's bracket expression `[^.\w]` is read as a word class by GNU grep and as the literal characters `\` and `w` by macOS's grep (the maintainer's finding on holdline#44). The fix swaps it, and the `\s` escapes of the same script, for POSIX classes.
- `wirings.test.ts`, for phase-04. The assertions on ci.yml's rehearsal job (ac-ci) belong beside the existing ci.yml assertions there.

No other protected path is touched. `.github/workflows/ci.yml` is read, never edited. If phase-04 finds that the rehearsal job lacks a step the six checks need, it records the step for the maintainer and does not edit the workflow.

Execution caveat: no test may run the real release checks, because check:full runs the suite and would recurse. Every phase therefore proves the rehearsal with fake checks in the scratch repositories of src/release/testing/. The end-to-end proof is the `rehearsal` job of CI on this run's pull request, which runs the six real checks on the cut's state. The gate cannot see that job.

## Gate profile

`standard`

## Required commands

- (none)

No new command. Every phase is verified by the `standard` gate profile. The code-scan test of phase-03 starts `/bin/bash` itself, inside `pnpm test`.

## Technical arbitrations

- Telling a check's change apart from an uncommitted edit: the rehearsal reads `git --no-optional-locks status --porcelain -z --untracked-files=all` once before it writes anything and once after the release checks pass. It refuses each path that the second read lists, that is outside the cut's files (the frozen, notes and regenerated paths, computed as the cut computes them) and that the first read did not list. This follows §5.5 literally. Loss accepted: when a check further edits a file the maintainer had already changed, the rehearsal of a dirty tree does not see it. The cut, run on a clean tree, would refuse it. CI rehearses a clean checkout, so CI still meets it. `--no-optional-locks` keeps the reads from rewriting `.git/index`.
- Wording of the outside-change failure: the rehearsal prints one error line, `✗ the release checks failed: changed outside the cut's files: <path>, <path>`, after `✓ working tree as it was`, as the spec's indicative surface shows. It reuses the cut's own phrase `changed outside the cut's files: `. Loss accepted: this line has a different shape from the `✗ <check> failed (output above)` line of a failed check.
- The check lists: CutOptions.checks stays the cut's `releaseChecks` for both the cut and the rehearsal. The rehearsal gets its opening checks from one added field, `openingChecks`. `rehearsalChecks` is renamed `openingChecks`, after the spec's term. Loss accepted: the rehearsal's options type is a superset of the cut's, not the same type.
- Which grep verdict is right: GNU grep's. The spec's ac-scan says `x.eval(1)` and `retrieval(1)` raise no finding. `[^.[:alnum:]_]` reproduces exactly what GNU grep read in `[^.\w]`, so CI's verdict on the current tree does not change, and macOS stops flagging `eval(` preceded by a word character. Loss accepted: none on CI. On macOS, a line the scan used to flag there (a word character before `eval(`) is no longer flagged.
- Where the code-scan test lives: at the root, as `codeScan.test.ts`. vitest's include (protected) reaches only `src/**/*.test.ts` and `*.test.ts`, so a test beside `scripts/security/code-scan.sh` would never run. The root is outside the scan's own directories (src, scripts, tests), so the test may hold its fixture lines literally. Loss accepted: the test is not a protected path. The maintainer may add it to protectedPaths and to guardrails.test.ts after the merge, outside the run.
- The scan's test runs `/bin/bash` with `PATH=/usr/bin:/bin`. That is the system bash (3.2 on macOS) and the system grep (BSD on macOS, GNU on the Linux runner), and no optional semgrep is found, so the test is fast and offline. Loss accepted: a grep installed elsewhere (Homebrew's GNU grep on the Mac) is not what the test runs. It runs the grep that `pnpm audit:security` meets on a stock system.

## Arbitrated questions

### q-scan-lift — How does the fix to `scripts/security/code-scan.sh`, a protected path, get made?

- lift-scan — A pre-run maintainer commit lifts exactly `scripts/security/code-scan.sh` for the run; phase-03 edits it and writes its test; the path is restored after the merge — abandons: For the run, phase-03's session can rewrite any line of the code scan, not only the eval class. It could weaken or delete the shell:true and interpolated-exec checks, or make the scan pass on everything. Unless the review catches the diff, every later `pnpm audit:security` on the merged tree would then pass code it should refuse.
- maintainer-scan — The maintainer makes the POSIX-class change to code-scan.sh by hand before the run; phase-03 only writes `codeScan.test.ts`, which proves it — abandons: The gated fix. The maintainer establishes the cause and edits the script outside any phase, so the change is checked only by the maintainer's own eyes until phase-03's test runs. The run cannot start until that commit lands.

Recommendation: lift-scan — The diff is four regular expressions in one file, written in the same phase as the test that pins its verdict. The review sees both together. The brief and q-scan (scan-here) already expect the lift. The loss is bounded to one file for one run, and the review of a short diff is what bounds it.

Decision: lift-scan — by operator (Rémy Loubradou), 2026-12-14
Why: One file for one run; the short diff and its test are reviewed together. Advocate: The strongest case for maintainer-scan: no agent session ever holds write access to a security check. The change is a few regular expressions the maintainer can make by hand, and phase-03's test would still prove its verdict under the gate. Principles: E0, P1, C4. Reversibility: cheap. Revised: none. Phase: phase-03.

### q-ci-test — Where do the assertions on ci.yml's rehearsal job (ac-ci) live?

- lift-wirings — A pre-run maintainer commit lifts exactly `wirings.test.ts` for phase-04, which extends its existing `.github/workflows/ci.yml` describe; the path is restored after the merge — abandons: For the run, phase-04's session can edit every wiring check in wirings.test.ts, not only add the rehearsal job's. It could loosen the `--base`, prune or protected-write checks over package.json and phax.json, and unless the review catches it, those guardrails would hold less after the merge.
- new-test — A new, unprotected root test `ci.test.ts` holds the rehearsal-job assertions; no protected path is lifted — abandons: The protection of the new check. The assertions sit outside phax.json's protected paths, so any later phase may loosen or delete them to pass its gate, until the maintainer adds the file to protectedPaths and guardrails.test.ts.

Recommendation: lift-wirings — wirings.test.ts already pins ci.yml (full history, `pnpm release:cut --rehearse` still run). The new assertions belong beside those ones and are then protected with them after the merge. The lift lasts one run and one phase whose diff only adds tests. new-test's loss is permanent until the maintainer acts.

Decision: lift-wirings — by operator (Rémy Loubradou), 2026-12-14
Why: The assertions belong beside the existing ci.yml ones, protected with them after the merge. Advocate: The strongest case for new-test: no existing guardrail is ever writable by an agent session, so the `--base`, prune and protected-write checks cannot be loosened during the run, and the new file can be protected after the merge. Principles: E0, P1, C1, C4. Reversibility: cheap. Revised: none. Phase: phase-04.

## Decision log

- 2026-12-14 q-scan-lift decided lift-scan — operator (Rémy Loubradou)
- 2026-12-14 q-ci-test decided lift-wirings — operator (Rémy Loubradou)

---

## phase-01 — The rehearsal runs the cut's checks on the cut's state {#phase-01-rehearsal-core}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Higher effort than the default: the phase restructures the rehearsal's step order and designs a refusal that has to tell a check's change from an uncommitted edit without writing git's index, across six scratch-repository tests that must each restore the tree exactly.

`rehearse` runs the cut's release checks, from the list the cut runs for the opened version, on the frozen, completed and regenerated tree, before it opens the next minor. A failed release check stops it before the opening. A file a check changed outside the cut's files makes it fail as the cut's commit would. A file already changed when it started is left alone. Every file it wrote is put back.

### Detailed instructions

- In `src/release/testing/rehearsal.ts`, rename `rehearsalChecks` to `openingChecks`. Keep its shape: `pnpm typecheck`, then `pnpm test`, each `{ label: "pnpm <script>", command: "pnpm", args: [<script>] }`. Remove the old name; knip fails on an unused export.
- Add `export interface RehearsalOptions extends CutOptions { readonly openingChecks: () => readonly Check[] }` and make `rehearse(options: RehearsalOptions)`. `options.checks` is now the cut's release-check list (the entry point passes `releaseChecks` from cut.ts). It is called with the opened version, exactly as the cut calls it.
- In `rehearseSteps`, first read git's status with `git(root, ["--no-optional-locks", "status", "--porcelain", "-z", "--untracked-files=all"], env)` from `./run.js`. Do this before freezing or writing anything. Keep the set of listed paths: `changedOutside(stdout, [])` from run.ts gives every listed path, renames included. A failed status read is a Failure with step `reading git's status` and git's stderr as detail.
- Then freeze, complete the notes and regenerate, as today. Collect the cut's files exactly as `prepare` in cut.ts does: `[frozen.success.paths, notes.success.paths, regenerated.success.paths].flat()`.
- Then call `runChecks(options, version)`. It runs the release checks in order, stops at the first failure and, on success, prints the cut's own line, e.g. `✓ preflight v0.2.0, check:full, audit:security, site:build, build, package verification`. Return its failure unchanged when it fails: no later check, no opening.
- Once the release checks pass, read the status again with the same command. The refused paths are `changedOutside(after, cutFiles)` minus the paths of the first read, in git's order. When any remain, the rehearsal fails without opening the next minor. Its only error line is exactly `✗ the release checks failed: changed outside the cut's files: <paths joined by ", ">`. It comes after `✓ working tree as it was`, as other failures do. Implement this as a failure kind local to rehearsal.ts (for example a union with cut.ts's `Failure`). Leave cut.ts's `Failure`, the cut's behaviour and the cut's output unchanged.
- Then open the next minor exactly as today (planNext, keep, writeOpening, `✓ opened <next>: …`), and run the opening checks: `runChecks({ ...options, checks: () => options.openingChecks() }, next)`. Its ✓ line stays `✓ typecheck, test`.
- Keep the snapshot and restore logic (`writtenFiles`, the `json` folder, the planned opening files) as it is. A file a release check writes outside the cut's files is reported and left in place, not restored (spec §7).
- Update the file's header comment: the rehearsal now runs the cut's checks on the cut's state, and refuses a change outside the cut's files.
- In `src/release/testing/releaseCut.ts`, pass `checks: releaseChecks` to both the cut and the rehearsal, and `openingChecks` only to the rehearsal (for example `rehearsing ? rehearse({ ...common, openingChecks }) : cut(common)`). Keep the argument handling as it is; phase-02 extracts it.
- In `src/release/testing/rehearsal.test.ts`, make the helper `rehearsed` default to `checks: (version) => releaseChecks(version).map(({ label }) => fakeCheck(label, ""))` and `openingChecks: () => openingChecks().map(({ label }) => fakeCheck(label, ""))`. Let a test override `checks`, `openingChecks` and `formats`. Replace the test of `rehearsalChecks` with one of `openingChecks`.
- Move the existing test 'fails on a test that holds only until the next release' to `openingChecks`, since it pins the opening's version.
- Split the existing test 'shows its checks the frozen lock, the Formats section and the next version' in two. A fake release check records history.lock.json, docs/releases/0.2.0.md and package.json into a file under `scratch.folder` (outside the repository). It must have seen the frozen lock entry `"0.2.0": "<digestOf(READY_MODULE)>"`, `## Formats` and `"version": "0.2.0"`. A fake opening check must have seen `"version": "0.3.0"`. The tree ends equal to `scratch.state()` before.
- Update 'passes on skeleton notes and locked formats' to expect these out lines in order: the `~ rehearsal of 0.2.0` line, `✓ froze nothing: every format is locked`, the regenerated line, `✓ preflight v0.2.0, check:full, audit:security, site:build, build, package verification`, `✓ opened 0.3.0: package.json, docs/releases/0.3.0.md`, `✓ typecheck, test`, `✓ working tree as it was`. Expect exit 0 and no err line.
- Add a stop test. A fake `pnpm check:full` writes `refused: json/x.schema.json is not formatted` to stderr and exits 1. Every other fake check, release and opening, appends its label to a record file under `scratch.folder`. Expect: exit 1; err exactly `["refused: json/x.schema.json is not formatted", "✗ pnpm check:full failed (output above)"]`; no out line starting `✓ opened`; the record holds only `preflight v0.2.0`; the state equals before.
- Add an outside-change test. A fake `pnpm site:build` creates the untracked file `site/public/stray.json`, which git does not ignore. Expect: exit 1; err exactly `["✗ the release checks failed: changed outside the cut's files: site/public/stray.json"]`; no `✓ opened` line; no opening check ran (record file); after deleting the stray file by hand, the state equals before.
- Add the boundary tests of that refusal. A fake check that writes a file the scratch repository's committed `.gitignore` ignores is not refused (exit 0). A fake check that rewrites the committed README.md is refused and names `README.md`.
- Extend 'keeps the uncommitted edits of a dirty tree'. Before rehearsing, the tree has an uncommitted README.md edit and an untracked, non-ignored file. Every check passes. Expect exit 0, no err line, and the state, README.md's edit included, equal before.
- Never run a real release check in a test: check:full runs this suite. Every check in the tests is a `fakeCheck` from scratchRelease.ts, run in a `scratchCut()` repository. No `as`, `!`, `any` or silencing comment.

### Planned files to create

- (none)

### Planned files to edit

- `src/release/testing/rehearsal.ts`
- `src/release/testing/rehearsal.test.ts`
- `src/release/testing/releaseCut.ts`

### Optional files that may be edited

- `src/release/testing/run.ts`
- `src/release/testing/cut.ts`
- `src/release/testing/scratchRelease.ts`

### Boundary contracts

Consumer: the entry point `releaseCut.ts`. It needs a rehearsal that takes the cut's own list. Producer: `rehearse(options: RehearsalOptions)`, where `RehearsalOptions` is `CutOptions` plus `openingChecks: () => readonly Check[]`, `options.checks` is the cut's `releaseChecks`, and the result is the exit code (0 or 1). The rehearsal consumes cut.ts's `runChecks`, `planNext` and `writeOpening`, and run.ts's `git` and `changedOutside`, without changing what they do.

### Test strategy

- a release check sees the frozen lock entry, the completed notes with their Formats section, and package.json at the opened version, while an opening check sees the next minor; the tree ends as it started — medium · example · the files the fake checks recorded and scratch.state() before and after · in-phase · ac-cut-state
- a passing rehearsal prints the rehearsal, freezing, regenerated, release-checks, opened, opening-checks and working-tree lines in that order and exits 0 — medium · example · the exact list of out lines · in-phase · ac-output-order
- a failing release check stops the rehearsal with its output then its ✗ line, runs no later check, opens nothing and leaves the tree as it was — medium · example · exit 1, the exact err lines, the record of checks run and scratch.state() · in-phase · ac-stop
- an untracked, non-ignored file a release check creates fails the rehearsal naming it, before the opening, with every written file put back — medium · example · exit 1, the exact err line and scratch.state() once the stray file is removed · in-phase · ac-outside
- a file git ignores is not refused, and a committed file a check rewrites is — medium · boundary · exit code and the named path · in-phase · ac-outside
- an uncommitted edit and an untracked file present before the rehearsal are neither refused nor lost — medium · example · exit 0 and scratch.state() equal before and after · in-phase · ac-dirty-tree
- the opening checks are pnpm typecheck then pnpm test — small · example · the expected list of checks · in-phase

### Implementation order

1. Rename `rehearsalChecks` to `openingChecks` and add `RehearsalOptions`.
2. Restructure `rehearseSteps`: first status read, freeze, notes, regenerate, release checks, second status read and refusal, opening, opening checks.
3. Print the outside-change failure in `rehearse`.
4. Wire `releaseCut.ts`.
5. Update and add the tests in rehearsal.test.ts.

### Excluded scope

- Extracting the entry point's argument handling into a testable module (phase-02).
- Any change to the cut's behaviour, output or `Failure` type.
- Restoring a file a release check writes outside the cut's files (spec §7).
- The code scan, ci.yml, wirings.test.ts and docs/release.md.

### Verification

In rehearsal.test.ts, rehearsals in scratch repositories with fake checks show: the release checks see the cut's state; the output lines come in the spec's order; a failed check:full stops before the opening; a stray untracked file is named and refused; an uncommitted README edit survives. The tree is restored in each case.

### Expected handoff content

Record the exact exported names and signatures: `openingChecks(): readonly Check[]`, `RehearsalOptions`, `rehearse(options: RehearsalOptions): number`, all in `src/release/testing/rehearsal.ts`. Give the exact outside-change error line. Say how releaseCut.ts now passes `releaseChecks` and `openingChecks`. Explain any deviation from the planned file lists (run.ts or cut.ts touched, and why).

### Commit subject

`feat(release): rehearse the cut's checks on the cut's state`

### Commit body

The rehearsal now runs the cut's release checks, from the cut's own list for the opened version, after freezing, completing the notes and regenerating, and before opening the next minor. A failed release check stops it before the opening. A file a check changed outside the cut's files, and not already changed when the rehearsal started, fails it as the cut's commit would, naming each file. The opening checks (typecheck, test) follow as before, and every file the rehearsal wrote is put back.

rehearsalChecks is renamed openingChecks. Tests use scratch repositories and fake checks (spec rehearse-every-check, §5.1, §5.4-§5.7).

---

## phase-02 — One list at the entry point, and no switch that drops a check {#phase-02-entry-one-list}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The entry point `pnpm release:cut` decides what it runs through a pure, tested module. With `--rehearse`, the checks it runs are exactly the cut's release checks for the opened version followed by typecheck and test. No environment variable changes that list, and any other argument is refused with the usage line.

### Detailed instructions

- Create `src/release/testing/releaseCutRequest.ts`, a pure module with no top-level side effect. Importing releaseCut.ts in a test would start a real cut, so the tests import this module instead.
- Export `releaseCutRequest(args: readonly string[])`. It returns a Result (effect's `Result`, as the release code uses) of either `{ kind: "cut", checks }` for `[]` or `{ kind: "rehearse", checks, openingChecks }` for exactly `["--rehearse"]`. `checks` is cut.ts's `releaseChecks` function itself, not a copy; `openingChecks` is rehearsal.ts's. Any other argument list fails with exactly `usage: pnpm release:cut [--rehearse]`. That includes an extra argument after `--rehearse`, an unknown flag and `--rehearse` twice.
- Export `checksRun(request, version: string): readonly Check[]`: the cut's list for `version`, followed by the opening checks when the request is a rehearsal. This is what the tests list. Read no environment variable anywhere in the module.
- Rewrite `src/release/testing/releaseCut.ts` to use `releaseCutRequest(process.argv.slice(2))`. On failure, write the usage line to stderr and set exit code 1. On success, call `cut` or `rehearse` with the request's `checks` (and `openingChecks`), and keep the root, formats, generators, stdio `inherit` and output as today. Update its header comment.
- Create `src/release/testing/releaseCutRequest.test.ts`. For `["--rehearse"]`, `checksRun(request, "0.3.0")` equals `[...releaseChecks("0.3.0"), ...openingChecks()]`, with the first check labelled `preflight v0.3.0` and run as `bash scripts/release/preflight.sh v0.3.0`. The request's `checks` is `releaseChecks` by identity (`toBe`), so a check added to the cut's list reaches the rehearsal with no other change.
- In the same test, compute the request and its listed checks under `vi.stubEnv("CI", "true")` and again after `vi.unstubAllEnvs()`, and expect the two lists to be equal (`toStrictEqual`).
- Table-test the refusals: `["--rehearse", "--fast"]`, `["--skip-audit"]`, `["--rehearse", "--rehearse"]` and `["rehearse"]` each fail with the usage line. `[]` gives the cut, with only the release checks listed.
- No `as`, `!`, `any` or silencing comment; decode the Result with effect's helpers as rehearsal.ts does.

### Planned files to create

- `src/release/testing/releaseCutRequest.ts`
- `src/release/testing/releaseCutRequest.test.ts`

### Planned files to edit

- `src/release/testing/releaseCut.ts`

### Optional files that may be edited

- `src/release/testing/rehearsal.ts`
- `src/release/testing/cut.ts`

### Boundary contracts

Consumer: the script `releaseCut.ts`, run by `pnpm release:cut`. Producer: `releaseCutRequest(args)` gives which release runs and with which check lists, or the usage line. The cut's `releaseChecks` (cut.ts) and the rehearsal's `openingChecks` (rehearsal.ts, from phase-01) are consumed as they are.

### Test strategy

- a rehearsal of 0.3.0 lists exactly the cut's release checks for 0.3.0, the preflight invoked with v0.3.0, then pnpm typecheck and pnpm test, and takes the cut's list by identity — small · example · releaseChecks("0.3.0") followed by openingChecks(), and toBe on the checks function · in-phase · ac-same-list
- the listed checks are the same with and without CI set in the environment — small · metamorphic · the list computed under vi.stubEnv("CI", "true") equals the list computed without it · in-phase · ac-local
- any argument list but none or exactly --rehearse is refused with the usage line — small · table · the usage line usage: pnpm release:cut [--rehearse] · in-phase · ac-local

### Implementation order

1. Write releaseCutRequest.ts and its test.
2. Rewrite releaseCut.ts on top of it.

### Excluded scope

- Any change to what the cut or the rehearsal does once started (phase-01).
- Running the real cut or rehearsal from a test.
- ci.yml and its test (phase-04).

### Verification

releaseCutRequest.test.ts lists the checks a rehearsal of 0.3.0 runs and compares them with the cut's list followed by typecheck and test. It shows the list is unchanged with CI set, and that every other argument list gets the usage line. releaseCut.ts holds no argument logic of its own.

### Expected handoff content

Record the module path `src/release/testing/releaseCutRequest.ts`, the exact signatures of `releaseCutRequest` and `checksRun`, the shape of a request, and the usage line. Explain any deviation from the planned file lists.

### Commit subject

`refactor(release): take the cut's one list at the entry point`

### Commit body

pnpm release:cut decides what it runs through releaseCutRequest, a pure module. A rehearsal takes the cut's releaseChecks itself, followed by the opening checks. No environment variable changes the list, and any argument but --rehearse is refused with the usage line. Tests list the checks a rehearsal of 0.3.0 runs, with and without CI set (spec rehearse-every-check, §5.2, §5.3, §5.9).

---

## phase-03 — The code scan gives one verdict on macOS and Linux {#phase-03-scan-one-verdict}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`pnpm audit:security`'s code scan reports the same findings for the same tree under macOS's grep and under the GNU grep of CI's runner. A test proves it, and passes unchanged on both systems.

### Detailed instructions

- First establish the cause on holdline#44 and record it in the commit body. CI's security-audit logged `No eval / new Function usage`, while the Mac refused `src/cli/testing/oxlintRaiseProject.ts:44`. Read the line holdline#51 removed with read-only git (`git log --oneline -- src/cli/testing/oxlintRaiseProject.ts`, then `git show <commit> -- src/cli/testing/oxlintRaiseProject.ts`). Name the character before `eval(` on that line. The pattern `(^|[^.\w])eval\(` puts `\w` in a bracket expression: GNU grep reads it as the word characters, macOS's grep as the literal characters `\` and `w`. If the history cannot be read in the phase, record the maintainer's finding as given here.
- The right verdict is GNU grep's (spec ac-scan: `x.eval(1)` and `retrieval(1)` raise no finding). In `scripts/security/code-scan.sh`, replace `(^|[^.\w])eval\(` with `(^|[^.[:alnum:]_])eval\(`. Also replace each `\s` in the scan's grep patterns with `[[:space:]]`: `shell:\s*true` and the `\(\s*` of the interpolated-exec pattern. POSIX gives `\s` no meaning either, and GNU grep reads `[[:space:]]` the same as `\s`. Change nothing else: no pattern widened or narrowed beyond the class, the same titles and severities, bash 3.2 compatible.
- Update the script's comment above the `gg` helper: the patterns use only POSIX classes, so that GNU and BSD grep read them alike.
- Create `codeScan.test.ts` at the repository root. vitest includes only `src/**/*.test.ts` and `*.test.ts`, and the root is outside the scan's own directories (src, scripts, tests), so the fixture lines may be written literally there. Never put them under src/, scripts/ or tests/.
- For each case, the test makes a scratch tree: `realpathSync(mkdtempSync(path.join(tmpdir(), "holdline-code-scan-")))`. It copies `scripts/security/code-scan.sh` and `scripts/security/lib.sh` into `<tree>/scripts/security/`; lib.sh derives REPO_ROOT from the script's location, so the scan scans the scratch tree. It writes the fixture files under `<tree>/src/` and removes the tree after the test.
- Run the scan with `spawnSync("/bin/bash", ["<tree>/scripts/security/code-scan.sh"], { cwd: tree, env: { PATH: "/usr/bin:/bin", NO_COLOR: "1", AUDIT_OUT_DIR: <tree>/out, AUDIT_JSONL: <tree>/out/findings.jsonl }, encoding: "utf8" })`. That is the system bash (3.2 on macOS) and the system grep (BSD on macOS, GNU on the Linux runner), with no semgrep on that PATH. Decode each line of findings.jsonl with a small decoder, not a cast, keeping `title` and `detail`.
- ac-scan case: one file `src/dynamic.ts` holding, one per line in this order, `eval("1")`, `  new Function("")`, `x.eval(1)` and `retrieval(1)`. Expect the Dynamic code execution findings' `<file>:<line>` prefixes, sorted, to equal exactly `["src/dynamic.ts:1", "src/dynamic.ts:2"]`, and the exit code to be 2.
- Boundary cases: a clean tree gives no finding and exit 0. `shell:  true` and `shell:\ttrue` each give one spawn/exec finding. A line where `eval(` starts the line, after leading spaces, after `(`, and after `_`, `a` or `.` is flagged in the first three positions and not in the last three. Each case asserts the sorted list of `<file>:<line>` prefixes, since grep's traversal order differs between systems.
- No `as`, `!`, `any` or silencing comment. The test needs no new dependency.

### Planned files to create

- `codeScan.test.ts`

### Planned files to edit

- `scripts/security/code-scan.sh`

### Optional files that may be edited

- (none)

### Boundary contracts

Consumer: `pnpm audit:security` (run-audit.sh), on the maintainer's Mac, in CI's security-audit job and, after phase-01, in the rehearsal. Producer: code-scan.sh, which appends `{check, severity, title, detail}` lines to `$AUDIT_JSONL` and exits 2 on a high finding. The titles, severities, detail format (`<file>:<line>:<text>`) and exit codes are unchanged; only the regular expressions' classes are.

### Test strategy

- eval("1") and new Function("") are flagged high and x.eval(1) and retrieval(1) are not, under the system bash and grep of macOS and of CI's Linux runner alike — medium · example · the sorted findings exactly src/dynamic.ts:1 and src/dynamic.ts:2, and exit code 2 · in-phase · ac-scan
- eval( is flagged at the start of a line, after spaces and after an opening parenthesis, and not after a letter, an underscore or a dot — medium · boundary · the sorted list of flagged file:line prefixes · in-phase · ac-scan
- shell: true is flagged with spaces or a tab before true, and a clean tree exits 0 with no finding — medium · boundary · the findings in findings.jsonl and the exit code · in-phase

### Implementation order

1. Establish the holdline#44 cause from git history.
2. Write codeScan.test.ts and see the ac-scan case's verdict on this machine.
3. Swap the classes in code-scan.sh and run the test again.

### Excluded scope

- Any other script of scripts/security/ (lib.sh, run-audit.sh, the other scans, README.md).
- Adding, removing or retuning a scan pattern beyond the POSIX classes.
- Installing semgrep or changing .github/workflows/security.yml.
- Adding codeScan.test.ts to protectedPaths or guardrails.test.ts (the maintainer's, after the merge).

### Verification

codeScan.test.ts runs the copied scan under /bin/bash with PATH=/usr/bin:/bin on fixture trees. On the gate's machine it shows the spec's four lines flagged exactly as ac-scan states, and the boundary positions read as GNU grep reads them. CI's ci job runs the same test unchanged under GNU grep.

### Expected handoff content

Record the cause found for holdline#44: the line, the character before `eval(`, and how each grep read the bracket expression. Give the exact before and after of each pattern changed in code-scan.sh, and the test's way of running the scan (copied scripts, /bin/bash, PATH). Say on which system the gate ran the test, and that the Linux run is the CI `ci` job's. Explain any deviation from the planned file lists.

### Commit subject

`fix(security): read the code scan's patterns alike on GNU and BSD grep`

### Commit body

The eval pattern `(^|[^.\w])eval\(` put `\w` inside a bracket expression, where POSIX gives it no meaning. GNU grep (CI) read it as the word characters, macOS's grep as the literal `\` and `w`, so on holdline#44 the Mac flagged an `eval(` that followed a word character and CI did not. The class is now `[^.[:alnum:]_]`, GNU's reading, and each `\s` is `[[:space:]]`. codeScan.test.ts runs the scan on fixture trees under the system bash and grep, and passes unchanged on macOS and Linux (spec rehearse-every-check, §5.10).

The line and character found on holdline#44 are recorded below.

---

## phase-04 — CI's rehearsal job pinned in the wiring tests {#phase-04-ci-rehearsal-pinned}

**Recommended model:** claude-haiku-5-5
**Recommended effort:** medium
**Assignment reason:** Lighter model than the default: the phase adds text assertions in the shape wirings.test.ts already holds for ci.yml and package.json, and the test gate checks them.

The wiring tests pin what makes CI's rehearsal job rehearse every check: it runs on every pull request and push to main, with the full history, the tools mise.toml pins (gitleaks and osv-scanner among them) and `pnpm release:cut --rehearse`, and with no argument or environment variable that could drop a release check.

### Detailed instructions

- Read `.github/workflows/ci.yml` and confirm that its `rehearsal` job needs no change for the six release checks. It already has the checkout with `fetch-depth: 0`, pnpm/action-setup, jdx/mise-action (Node, usage, gitleaks, osv-scanner from mise.toml), `pnpm install --frozen-lockfile` and `run: pnpm release:cut --rehearse`. The package verification runs on the pinned Node there; the Node floor stays with the ci job (spec §7). Never edit ci.yml: it is a protected path. If a step is missing, record it in the handoff for the maintainer.
- In `wirings.test.ts`, inside the existing `describe(".github/workflows/ci.yml")`, add a small helper that cuts the text of the `rehearsal` job out of ci.yml. The job runs from the line `  rehearsal:` to the next line indented by exactly two spaces, or to the end of the file. The helper returns an empty string when the job is absent.
- Add tests: the workflow's `on:` block holds `push:` with `branches: [main]` and `pull_request:` with `branches: [main]`. The rehearsal job checks out with `fetch-depth: 0`, uses `jdx/mise-action@`, and runs `run: pnpm install --frozen-lockfile`.
- Add a predicate `rehearsesEveryCheck(job: string): boolean`. It is true only when the job holds the line `run: pnpm release:cut --rehearse` with nothing after `--rehearse` on that line, and has no `env:` key at job or step level. Test it on the real job (true). Test it on two altered copies, one with `--rehearse --fast` and one with an `env:` block holding `SKIP: "1"` (false), as the file's existing test 'a script that drops --base is caught' does.
- Add a test that mise.toml's `[tools]` names `gitleaks` and `osv-scanner`, which the audit inside the rehearsal needs.
- Keep every existing test of wirings.test.ts as it is. Change only by adding. Follow the file's existing helpers and style (`read`, `describe`, `test`). No `as`, `!`, `any` or silencing comment.

### Planned files to create

- (none)

### Planned files to edit

- `wirings.test.ts`

### Optional files that may be edited

- (none)

### Test strategy

- ci.yml's rehearsal job runs on pull_request and on push to main, checks out with fetch-depth 0, installs the tools mise.toml pins and runs pnpm release:cut --rehearse with no extra argument or environment variable — small · example · the text of ci.yml's rehearsal job and of mise.toml · in-phase · ac-ci
- a rehearsal job that appends an argument or sets an environment variable is caught — small · example · rehearsesEveryCheck is false on the two altered copies and true on the real job · in-phase · ac-ci

### Implementation order

1. Read ci.yml and mise.toml and confirm no step is missing.
2. Add the job-cutting helper and the predicate.
3. Add the tests.

### Excluded scope

- Editing .github/workflows/ci.yml or any other workflow.
- Changing or removing an existing test of wirings.test.ts.
- Trimming the ci job (q-ci-time: keep-ci).

### Verification

wirings.test.ts reads the committed ci.yml and mise.toml. It shows the rehearsal job's triggers, full-history checkout, mise tools and bare `pnpm release:cut --rehearse`, and it catches altered copies that would drop a check.

### Expected handoff content

Record whether ci.yml needed any change. It should not; if a step is missing, name it for the maintainer. Give the names of the helper and predicate added to wirings.test.ts. Explain any deviation from the planned file lists.

### Commit subject

`test(ci): pin the rehearsal job that rehearses every check`

### Commit body

wirings.test.ts now pins CI's rehearsal job: it runs on every pull request and push to main, with the full history, the tools mise.toml pins (gitleaks, osv-scanner) and `pnpm release:cut --rehearse` with no argument or environment variable that could drop a release check. An altered job is caught. ci.yml needed no change (spec rehearse-every-check, §5.8).

---

## phase-05 — The release guide describes the rehearsal of every check {#phase-05-release-guide}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

docs/release.md, "The rehearsal", says the rehearsal runs the cut's checks on the cut's state, then opens the next minor and runs typecheck and test, and shows its new output and its two refusals. A contributor whose pull request fails the rehearsal job learns that it failed on the state the cut would release.

### Detailed instructions

- Rewrite the section `## The rehearsal` of `docs/release.md`. It rehearses the cut and the next opening in the working tree: it locks the stamps, completes the notes and regenerates. It then runs the cut's checks on that state (the preflight, `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build` and the package verification), opens the next minor and runs `pnpm typecheck` and `pnpm test`.
- Replace 'and runs none of its other checks' with: it makes none of the cut's git or notes checks, and a check that would stop the cut stops the rehearsal. Say also that a file a check changes outside the cut's files fails it, as it would refuse the cut's commit, while an uncommitted edit already in the tree does not. Keep the sentences on committing nothing, putting back what it wrote, and Ctrl-C.
- Replace the output block with the new one: `~ rehearsal of 0.3.0: …`, `✓ froze nothing: every format is locked`, `✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md`, `✓ preflight v0.3.0, check:full, audit:security, site:build, build, package verification`, `✓ opened 0.4.0: package.json, docs/releases/0.4.0.md`, `✓ typecheck, test`, `✓ working tree as it was`.
- Add the two refusals as short examples: a failed check (`✗ pnpm check:full failed (output above)`), and a change outside the cut's files (`✗ the release checks failed: changed outside the cut's files: <file>`). Each comes after `✓ working tree as it was` and exits 1.
- Replace the paragraph 'CI is to run it… The step is added by hand' with what is true now. The `rehearsal` job of `.github/workflows/ci.yml` runs it on every pull request and push to `main`, beside the `ci` job, with the same checks a local rehearsal runs and no switch that drops one. The `ci` job checks the pull request's own state, the rehearsal the state the cut would release. A failure in the rehearsal job is a failure the cut would meet. Keep a reader's way to reproduce it: `pnpm release:cut --rehearse`. Mention that a local rehearsal also meets what depends on the maintainer's machine, which CI cannot.
- Follow the guide's existing style: short declarative sentences, lines wrapped at 120 columns as the file does, code spans for commands and paths. Run nothing; the format gate checks the file.

### Planned files to create

- (none)

### Planned files to edit

- `docs/release.md`

### Optional files that may be edited

- (none)

### Test strategy

- (none)

### Implementation order

1. Rewrite the section's prose.
2. Replace the output block and add the refusals.
3. Rewrite the CI paragraph.

### Excluded scope

- Any other section of docs/release.md.
- Release notes under docs/releases/: the rehearsal is maintainer tooling, not shipped in the package.
- scripts/security/README.md (protected).

### Verification

The section of docs/release.md shows the spec's §6 output block, its two refusals and the CI paragraph, with no sentence still saying the rehearsal runs only typecheck and test. The format check passes on the file.

### Expected handoff content

Summarise the section's new structure and quote its output block. Explain any deviation from the planned file lists.

### Commit subject

`docs(release): the rehearsal runs every check the cut runs`

### Commit body

"The rehearsal" in docs/release.md now says it runs the cut's checks on the cut's state, then opens the next minor and runs typecheck and test. It shows the new output and its two refusals, a failed check and a change outside the cut's files. It also says CI's rehearsal job runs it on every pull request (spec rehearse-every-check, §6, §11).
