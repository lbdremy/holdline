---
status: Completed
date: 2026-12-14
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-14
  baseline: 6e1584c
---
# The release rehearsal runs every check the cut runs

## 1. Context

`pnpm release:cut` releases the opened version. It checks that `main` is ready, then it freezes the cycle's shapes, completes the release notes and regenerates what derives from them (json/, holdline.usage.kdl, docs/cli/reference.md). On that state it runs the release checks, in this order: the preflight for `v<version>`, `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build` and the package verification. It then commits exactly the files it wrote, refusing when a check changed anything else. Last, it tags, pushes and opens the next minor.

`pnpm release:cut --rehearse` does the same freezing, completing and regenerating in the working tree. It then opens the next minor and runs only `pnpm typecheck` and `pnpm test`. It makes no git or notes check, commits, tags and pushes nothing, and puts back every file it wrote. Today it prints:

~ rehearsal of 0.2.0: no git check, no notes check, nothing committed, tagged or pushed
✓ froze nothing: every format is locked
✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
✓ opened 0.3.0: package.json, docs/releases/0.3.0.md
✓ typecheck, test
✓ working tree as it was

CI runs the rehearsal in its own job, `rehearsal` in ci.yml, on every pull request and push to `main`. The `ci` job runs most of the release checks, but on the pull request's own state. The `security-audit` job runs `pnpm audit:security` on the same pull-request state, on Linux. The maintainer cuts on macOS.

The two check lists are chosen separately at the entry point: the cut gets the release checks and the rehearsal gets typecheck and test.

Ground read:

- `docs/briefs/rehearse-every-check.md` — The brief: the three stops of the 0.2.0 cut, what is settled, the open questions and what is out of scope.
- `src/release/testing/cut.ts` — releaseChecks(version) lists the six checks: the preflight for v<version>, check:full, audit:security, site:build, build and the package verification. runChecks runs them in order, stops at the first failure and prints one ✓ line naming them. The cut runs them after it freezes, completes the notes and regenerates, then refuses its commit when anything outside the cut's files changed ("changed outside the cut's files: …").
- `src/release/testing/rehearsal.ts` — rehearseSteps freezes, completes the notes, regenerates, opens the next minor, then runs options.checks. rehearsalChecks() is only typecheck and test. rehearse snapshots the files it writes and puts them back, pass or fail.
- `src/release/testing/releaseCut.ts` — The entry point passes rehearsalChecks to the rehearsal and releaseChecks to the cut, so the two lists are separate today.
- `src/release/testing/rehearsal.test.ts` — Scratch repositories with fake checks and fake generators. The tests pin the rehearsal's output lines and check that the tree ends as it started.
- `.github/workflows/ci.yml` — The ci job runs typecheck, tsconfig:check, test, lint, format:check, knip, site:build, build and the package verification on the Node floor (EXPECT_NODE 22.12.0), on the pull request's state. The rehearsal job runs `pnpm release:cut --rehearse` with fetch-depth 0, pnpm and mise.
- `.github/workflows/security.yml` — security-audit runs `pnpm audit:security` on the pull request's state, on ubuntu-latest. mise brings gitleaks and osv-scanner; semgrep is not installed.
- `scripts/security/code-scan.sh` — Flags `eval(` with the extended regular expression `(^|[^.\w])eval\(` through `grep -rnE`. Inside a bracket expression, POSIX gives `\w` no meaning, and GNU grep and macOS grep do not have to read it the same way. A finding is reported only when grep exits 0.
- `scripts/release/preflight.sh` — Takes a tag argument, v<X.Y.Z>, and needs no git tag. It checks that the argument matches package.json's version, that no format is stamped above it, and that docs/releases/<version>.md is not empty.
- `docs/release.md` — "The rehearsal" says it runs only typecheck and test and "runs none of its other checks", and shows its output block.
- `package.json` — check:full is typecheck, tsconfig:check, test, lint, format:check and knip. Lint and knip are judged against origin/main.

## 2. Problem

The 0.2.0 cut (2026-12-11) stopped three times before it released, each time on a check the rehearsal does not run.

The first stop was `check:full`'s format check, which refused the JSON Schemas the cut had just regenerated unformatted. Only the cut's state has those files, so no pull request could see this.

The second stop was `audit:security`, which reported a high finding: `eval(` in a test fixture. `security-audit` had passed on the pull request that added the fixture (holdline#44). The code scan reached a different verdict on the maintainer's macOS machine than on CI's Linux runner. So even an audit that runs on every pull request did not warn of a failure the cut met.

The third stop was a test comparing `tsc`'s file list. It failed because the maintainer's shell had entered the checkout through a symbolic link.

Each stop was clean: nothing was committed, tagged or pushed. But each was found on release day, by the maintainer, at the cut. A pull request should have found them first. The rehearsal exists to move release-day failures onto pull requests. It does that only for typecheck and test, and only for what CI's runner sees. The cut also refuses a check that changes a file outside its own files, and the rehearsal never looks for such a change.

## 3. Product goal

A rehearsal meets every failure that a cut of the same commit on the same kind of machine would meet, before the cut. It runs the cut's own release checks on the state the cut checks, then opens the next minor and runs typecheck and test, as today. It refuses what the cut's commit would refuse. CI does this on every pull request. The audit those checks include gives the same verdict on CI as on the maintainer's machine.

> A failure the cut can meet on a commit, the rehearsal of that commit meets first.

## 4. Terminology

- **the cut** — `pnpm release:cut` without arguments: the release of the opened version, run by the maintainer.
- **the rehearsal** — `pnpm release:cut --rehearse`, run by CI or by hand. It commits, tags and pushes nothing, and puts back every file it wrote.
- **the opened version** — The version package.json names when the rehearsal starts, which the cut would release.
- **the cut's state** — The working tree after the stamps are frozen, the opened version's notes completed and the generated files regenerated, and before the next minor is opened. The cut runs its release checks on this state.
- **the release checks** — The list the cut runs on the cut's state, in order: the preflight for v<opened version>, `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build` and the package verification.
- **the opening checks** — `pnpm typecheck` and `pnpm test`, which the rehearsal runs after it opens the next minor. These are the only checks it runs today.
- **the cut's files** — The files the cut writes when it freezes, completes the notes and regenerates: the files its release commit may hold.
- **the code scan** — The static source scan `pnpm audit:security` runs (scripts/security/code-scan.sh). It reports dynamic code execution and unsafe subprocess calls as high findings.

## 5. Functional requirements

### 5.1 The release checks run on the cut's state

WHEN the rehearsal has frozen the stamps, completed the notes and regenerated, THE rehearsal SHALL run the release checks, in the cut's order, before it opens the next minor.

### 5.2 One list for the cut and the rehearsal

The rehearsal SHALL take its release checks from the same list the cut runs for the opened version, so that a check added to or removed from the cut is added to or removed from the rehearsal.

### 5.3 The preflight against the opened version

The rehearsal SHALL run the preflight against v<opened version>, the tag the cut would make, on the cut's state.

### 5.4 A failed release check stops the rehearsal

IF a release check fails THEN the rehearsal SHALL run no later check, open no next minor, put back every file it wrote, and exit 1, naming the check that failed.

### 5.5 A change outside the cut's files fails the rehearsal

IF, once the release checks have passed, a file outside the cut's files is changed or created and not ignored by git, and was not already changed when the rehearsal started, THEN the rehearsal SHALL fail as the cut's commit would, naming each such file.

### 5.6 The opening checks follow, as today

WHEN the release checks have passed and nothing outside the cut's files changed, THE rehearsal SHALL open the next minor and run the opening checks on the result.

### 5.7 Nothing committed, every written file put back

The rehearsal SHALL commit, tag and push nothing, and SHALL put back every file it wrote, whether it passes or fails.

### 5.8 CI rehearses every check

CI SHALL run the rehearsal, with every release check and the opening checks, on every pull request and push to `main`.

### 5.9 A local rehearsal runs the same checks

The rehearsal SHALL run the same checks wherever it runs, with no switch or environment variable that drops a release check.

### 5.10 The code scan gives one verdict on macOS and Linux

The code scan SHALL report the same findings for the same tree under macOS's grep and under the grep of CI's Linux runner.

## 6. Surface

### cli: pnpm release:cut --rehearse — normative

Summary: The rehearsal now runs the cut's six release checks on the frozen, regenerated state before it opens the next minor, then typecheck and test as before.

before:

    $ pnpm release:cut --rehearse
    ~ rehearsal of 0.3.0: no git check, no notes check, nothing committed, tagged or pushed
    ✓ froze nothing: every format is locked
    ✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
    ✓ opened 0.4.0: package.json, docs/releases/0.4.0.md
    ✓ typecheck, test
    ✓ working tree as it was

after:

    $ pnpm release:cut --rehearse
    ~ rehearsal of 0.3.0: no git check, no notes check, nothing committed, tagged or pushed
    ✓ froze nothing: every format is locked
    ✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
    ✓ preflight v0.3.0, check:full, audit:security, site:build, build, package verification
    ✓ opened 0.4.0: package.json, docs/releases/0.4.0.md
    ✓ typecheck, test
    ✓ working tree as it was

### cli: pnpm release:cut --rehearse, refused — indicative

Summary: A rehearsal names the release check that would stop the cut, or the files the cut's commit would refuse, and exits 1 with the tree put back.

    $ pnpm release:cut --rehearse
    ~ rehearsal of 0.3.0: no git check, no notes check, nothing committed, tagged or pushed
    ✓ froze nothing: every format is locked
    ✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
    <the check's own output>
    ✓ working tree as it was
    ✗ pnpm check:full failed (output above)
    $? = 1

    $ pnpm release:cut --rehearse
    …
    ✓ preflight v0.3.0, check:full, audit:security, site:build, build, package verification
    ✓ working tree as it was
    ✗ the release checks failed: changed outside the cut's files: site/public/stray.json
    $? = 1

### cli: pnpm audit:security — normative

Summary: The code scan reports the same findings on the maintainer's Mac as on CI, so an audit that passes on a pull request also passes at the cut.

before:

    # the same tree, holdline#44
    macOS:  ✗ HIGH Dynamic code execution (eval / new Function)  <file>:<line>
    CI:     ✓ No eval / new Function usage

after:

    # the same tree, on macOS and on CI
    ✗ HIGH Dynamic code execution (eval / new Function)  <file>:<line>
    # or, on both
    ✓ No eval / new Function usage

### file: docs/release.md, The rehearsal — indicative

Summary: The release guide says the rehearsal runs every check the cut runs, on the cut's state, and shows its new output.

before:

    It rehearses the cut and the next opening in the working tree: it locks the stamps, completes the notes, regenerates,
    opens the next minor, then runs `pnpm typecheck` and `pnpm test` on the result.

    It makes none of the cut's git or notes checks, and runs none of its other checks.

after:

    It rehearses the cut and the next opening in the working tree: it locks the stamps, completes the notes, regenerates,
    runs the cut's checks on that state (the preflight, `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`,
    `pnpm build` and the package verification), then opens the next minor and runs `pnpm typecheck` and `pnpm test`.

    It makes none of the cut's git or notes checks. A check that would stop the cut stops the rehearsal.

## 7. Non-goals

- What the cut does: its readiness checks, its order, its commit, tag and push, its rollback and its refusals.
- The release workflow that runs on the tag.
- Meeting failures that depend on the maintainer's local environment and that CI cannot reproduce, such as a checkout entered through a symbolic link. A local `pnpm release:cut --rehearse` meets these; CI does not have to.
- The git and notes readiness checks of the cut: the rehearsal still makes none of them.
- Restoring files that a release check writes outside the cut's files: the rehearsal reports them and leaves them in place.
- Running the package verification on the Node floor inside the rehearsal: that stays with the `ci` job.
- Adding new checks to the cut, or changing what any release check checks, beyond making the code scan's verdict the same on macOS and on Linux.

## 8. Acceptance criteria

### The release checks see the cut's state

Given a scratch repository with opened version 0.2.0, a format to freeze, notes to complete and a fake release check that records history.lock.json, the notes and package.json, when the rehearsal runs, then the release check saw the frozen lock entry, the completed notes with their Formats section, and package.json still at 0.2.0, not the next minor; the tree ends exactly as it started. (refs §5.1)

### The rehearsal's lines, in order

Given a scratch repository ready to rehearse, every fake check passing, when the rehearsal runs, then it exits 0 and prints, in this order: the `~ rehearsal of 0.2.0` line, the freezing line, the regenerated line, `✓ preflight v0.2.0, check:full, audit:security, site:build, build, package verification`, `✓ opened 0.3.0: …`, `✓ typecheck, test` and `✓ working tree as it was`. (refs §5.1, §5.6)

### The rehearsal takes the cut's list

Given the opened version 0.3.0, when the checks `pnpm release:cut --rehearse` runs are listed, then they are exactly the cut's release checks for 0.3.0, the preflight invoked with `v0.3.0`, followed by `pnpm typecheck` and `pnpm test`; a check added to the cut's list shows up in the rehearsal's with no other change. (refs §5.2, §5.3)

### A failed release check stops before the opening

Given a scratch repository whose fake `pnpm check:full` fails, printing `refused: json/x.schema.json is not formatted`, when the rehearsal runs, then it exits 1, its error lines are the check's output then `✗ pnpm check:full failed (output above)`, no `opened` line and no later check ran, and the tree ends exactly as it started. (refs §5.4, §5.7)

### A file changed outside the cut's files fails the rehearsal

Given a scratch repository whose fake `pnpm site:build` creates an untracked file that git does not ignore, when the rehearsal runs, then it exits 1, names that file as changed outside the cut's files, does not open the next minor, and puts back every file it wrote. (refs §5.5, §5.7)

### An uncommitted edit is not a change outside the cut's files

Given a scratch repository with an uncommitted edit to README.md and every fake check passing, when the rehearsal runs, then it exits 0, and README.md still holds the uncommitted edit. (refs §5.5, §5.7)

### CI rehearses every check on every pull request

Given .github/workflows/ci.yml, when its rehearsal job is read, then it runs on pull_request and on push to main, checks out with fetch-depth 0, installs the tools mise.toml pins (gitleaks and osv-scanner among them) and runs `pnpm release:cut --rehearse` with no argument or environment variable that drops a release check. (refs §5.8)

### No switch drops a check

Given `pnpm release:cut --rehearse` run with and without CI set in its environment, when the checks it runs are listed, then the two lists are identical, and any extra argument to `pnpm release:cut` is refused with its usage line. (refs §5.9)

### The code scan reads eval the same way on both systems

Given a tree holding the lines `eval("1")`, `  new Function("")`, `x.eval(1)` and `retrieval(1)` in .ts files, when the code scan runs on macOS and on CI's Linux runner, then both runs report a high finding for `eval("1")` and `new Function("")` and none for `x.eval(1)` or `retrieval(1)`, and the same test passes unchanged on both systems. (refs §5.10)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-ci-checks — Should CI's rehearsal run all six release checks, or only those the ci job does not already run?

- all-everywhere — All six release checks in CI and locally, from the cut's one list — abandons: Minutes on every pull request: the site build, the package build and its verification run a second time, beside the ci job.
- subset-ci — In CI, leave out site:build, build and the package verification because the ci job already runs them; run all six locally — abandons: The rule that the rehearsal runs the cut's list as is (settled point 2). The ci job runs these checks on the pull request's state, not the cut's, so completed notes, regenerated reference pages and frozen modules reach the site and the package unchecked until the cut.

Recommendation: all-everywhere — Every one of the six reads files the cut changes: the site reads the completed notes and the regenerated reference, and the package ships json/ and the frozen modules. So the ci job's run on the pull request's state does not stand in for any of them. The loss is wall-clock time, and the rehearsal job runs beside ci, not after it.

Decision: all-everywhere — by operator (Rémy Loubradou), 2026-12-14
Why: Each of the six reads files the cut changes; the rehearsal job runs beside ci. Advocate: Running in CI only what the ci job does not already run saves minutes on every pull request, and a local rehearsal would still run all six before a cut. Principles: S1, C2, C3. Reversibility: cheap. Revised: none.

### q-preflight — Should the rehearsal run the preflight?

- preflight-opened — Run it against v<opened version> on the cut's state, as the cut does — abandons: Nothing the rehearsal needs: the preflight takes its tag as an argument and needs no git tag, so the only cost is a few seconds.
- preflight-skip — Leave the preflight out of the rehearsal — abandons: A failure the cut meets: a format stamped above the opened version, or empty notes, would again be found only on release day. It would also break the one-list rule.

Recommendation: preflight-opened — The release checks run before the opening, while package.json still names the opened version. So the preflight runs exactly as the cut runs it, and the rehearsal meets its refusals on a pull request.

Decision: preflight-opened — by operator (Rémy Loubradou), 2026-12-14
Why: As the cut runs it, before the opening. Advocate: None of the three 0.2.0 stops came from the preflight, so leaving it out keeps the rehearsal to the checks that have actually failed. Principles: S1, S4, C3. Reversibility: cheap. Revised: none.

### q-scan — How should this spec deal with the code scan that passed on CI and failed on the maintainer's Mac?

- scan-here — Here: find why the scan disagreed on holdline#44, then make it give one verdict on both systems, with a test that passes on both — abandons: A narrow spec: it now touches scripts/security/, a protected path, so that change is the maintainer's to make or approve, not a phase's.
- scan-split — In a spec of its own; this one only runs audit:security in the rehearsal — abandons: The goal for the audit: CI's rehearsal would run the same scan that passed on holdline#44, and the cut would still be the first to meet that kind of finding.

Recommendation: scan-here — Running audit:security in CI's rehearsal meets a cut failure only if CI's scan sees what the Mac's scan sees. Without the fix, the second of the three stops is not prevented. The fix is small, and the protected-path cost is a routing choice in the plan, not a reason to split.

Decision: scan-here — by operator (Rémy Loubradou), 2026-12-14
Why: Without one verdict on both systems, the rehearsal would not have prevented the second stop. Advocate: A spec of its own keeps this one to the rehearsal and keeps a change to a protected path apart from the work a phase can do. Principles: S1, C2, C3. Reversibility: cheap. Revised: none.

### q-ci-time — Once the rehearsal runs every check, should the rehearsal job replace part of the ci job?

- keep-ci — Keep the ci job as is, with the rehearsal job running beside it — abandons: CI compute: check:full, site:build and build each run twice per pull request, though the jobs run in parallel and wall-clock time grows only by the difference between the two.
- trim-ci — Drop from the ci job the steps the rehearsal repeats, keeping the package verification on the Node floor — abandons: Checking the pull request's own state, which is what merges into `main`: a check that passes on the frozen state but fails on the unfrozen one (the history check reading unreleased stamps, for example) would go unseen until after the merge.

Recommendation: keep-ci — The two jobs check two different states, and both are real: what merges, and what the cut releases. Compute is the cheaper loss. The ci job can be trimmed later, by the maintainer, if the minutes are measured and turn out to matter.

Decision: keep-ci — by operator (Rémy Loubradou), 2026-12-14
Why: Two real states, checked in parallel; trim later if the minutes matter. Advocate: Trimming the ci job stops the same checks running twice on every pull request and leaves one place where each of them is run. Principles: S1, C1, C3. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The rehearsal runs the release checks after freezing, completing the notes and regenerating, and before opening the next minor. It then runs typecheck and test after the opening, as today (brief, settled 1).
- The rehearsal's release checks are the cut's list, for the opened version, never a copy (brief, settled 2).
- The rehearsal commits, tags and pushes nothing, and puts back every file it wrote (brief, settled 3).
- CI rehearses on every pull request and push to `main` (brief, settled 4). The existing rehearsal job already runs `pnpm release:cut --rehearse` with mise and fetch-depth 0.
- The ✓ line naming the release checks is the same line the cut prints.

Left open:

- How the rehearsal tells a change made by a release check apart from an uncommitted edit that was already in the tree.
- The exact wording of the failure for a change outside the cut's files.
- What made the code scan disagree on holdline#44, which the plan must establish before it changes the scan.

Constraints:

- .github/, scripts/security/, wirings.test.ts, guardrails.test.ts and release.test.ts are protected paths of phax.json. A change to ci.yml or to the code scan is the maintainer's to make or approve, not a phase's.
- No vitest test may run the real release checks: check:full runs the test suite, so a test that rehearses for real would recurse. Tests use scratch repositories with fake checks, as rehearsal.test.ts does.
- The code scan must run under bash 3.2 and macOS's grep as well as on the CI runner, as the security scripts do today.
- No `as`, `!`, `any` or silencing comment; each test sits beside the code it tests.

## 11. Docs page

Page: docs/release.md, section "The rehearsal"

Reader: The maintainer before a cut, and a contributor whose pull request fails the rehearsal job and needs to know it failed on the state the cut would release.

Example: ~ rehearsal of 0.3.0: no git check, no notes check, nothing committed, tagged or pushed
✓ froze nothing: every format is locked
✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
✓ preflight v0.3.0, check:full, audit:security, site:build, build, package verification
✓ opened 0.4.0: package.json, docs/releases/0.4.0.md
✓ typecheck, test
✓ working tree as it was

## 12. Decision log

- 2026-12-14 q-ci-checks decided all-everywhere — operator (Rémy Loubradou)
- 2026-12-14 q-preflight decided preflight-opened — operator (Rémy Loubradou)
- 2026-12-14 q-scan decided scan-here — operator (Rémy Loubradou)
- 2026-12-14 q-ci-time decided keep-ci — operator (Rémy Loubradou)
