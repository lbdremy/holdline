---
status: Abandoned
date: 2026-12-11
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-11
  baseline: 51e7a46
---
# Raise a baseline after turning a rule on

## 1. Context

holdline holds three tools' accepted findings in baselines committed at the project root: `oxlint-baseline.json` (one entry per file, rule and kind, with a `count`), `knip-baseline.json` (one entry per file, issue type and name) and `tsconfig-baseline.json` (one entry per configuration and option, under a `configs` list). Every entry carries a reason: `debt`, which `init` writes, or a sentence saying why the exception stays.

Each tool has three commands. `init` writes a baseline once, and refuses one that exists (`baseline-exists`; for TypeScript, a configuration already listed). `prune --base <ref>` starts from the baseline committed at the base, capped by the one at `HEAD`, lowers it to what the code has, keeps every reason, and overwrites the working copy without reading it. `check --base <ref>` fails on findings past the baseline, on entries above what the code has, and on growth since the base: a new entry, a higher count, `debt` relabelled as an exception. Lowering is free; growth is the maintainer's alone, landed on the base branch by pushing to it or by overriding the required check, since a pull request that raises a baseline is red in CI by design.

The only way to accept an exception today is by hand: the tool pages' 'Accept an exception' sections show one JSON entry written into the file and committed before the next `prune`. The answers (`check-answer`, `knip-answer`, `tsconfig-answer`) were released at stamp 0.1.0 and frozen; 0.2.0 is the opened version, and a format change takes its stamp with an upgrade from 0.1.0. holdline's git adapter reads (a baseline at a commit, the renames since one) and has never written the index, a ref or a file.

Ground read:

- `docs/briefs/baseline-raise.md` — The brief: one `raise` per tool, it only adds, it warns on what the code no longer has, `--commit` commits the baseline alone, a raise stays red against the base, it changes nothing about who can raise. Open: what it starts from, the added entries' reason, `--commit`'s refusals and message, the exit code, the answers, the text, one pull request or three.
- `docs/against-the-base.md` — `check --base` fails on growth (a new entry, a higher count, debt relabelled); 'Raising a baseline': a pull request that raises a baseline is red in CI by design, landed by pushing to the base or overriding the check.
- `docs/oxlint.md` — init/check/prune, the 'Accept an exception' section (one entry by hand), the exit code table, the `--json` answer with `pruned` and `written`, and 'What holdline does not do': 'It does not raise a baseline'.
- `docs/knip.md` — Knip's entries by file, type and name with no count; the two `--report` inputs; a configuration hint refuses `init` and `prune`; 'Accept a finding' by hand.
- `docs/tsconfig.md` — Entries by configuration and option, no count; `configs` lists each configuration, `init` once per configuration (exit 2 naming `prune` for a listed one); `prune` per `--project`; 'Accept an exception' by hand.
- `src/core/oxlint/prune.command.ts` — prune starts from the baseline committed at the base, capped by HEAD's, never reads the working copy, keeps every reason, and refuses in a fixed order: report, base, baseline at the base, baseline at HEAD.
- `src/core/baseline/prune.logic.ts` — The shared lowering: entries brought down to the counts found, dropped at 0, never added or raised, reasons kept.
- `src/contracts/checkAnswer.ts` — check-answer at stamp 0.1.0, frozen in `frozen/check-answer/v0.1.0.ts`; `command` is `check | prune | init`, `pruned` and `written` are optional keys, refusal reasons a closed list.
- `src/contracts/frozen/check-answer/v0.1.0.ts` — The released shape: `Counted` rows `{ file, rule, kind, baseline, found }`, `pruned: { base, lowered, dropped }`, the RefusalReason literals.
- `docs/formats.md` — 'Changing a format': a change takes the opened version's stamp (0.2.0) in a new frozen module with the upgrade from 0.1.0; the released module is never edited.
- `src/adapters/system/git.ts` — git is spawned with an argument list and no shell, and never writes the index, a ref or a file, nor fetches; it reads a baseline at a commit and the renames since one.
- `ROADMAP.md` — The `baseline-raise` item after the first release, its answers changing at 0.2.0; one tool per pull request, a rule `shrink-against-base` departed from for a change the same for the three tools.
- `docs/specs/archive/2612080937-shrink-against-base.md` — Decided: `--base` required on check and prune, the base read at the ref itself, an absent base file read as empty; growth exits 1; one run and one pull request carried the three tools.

## 2. Problem

A baseline has to grow once in a while, by the maintainer's hand: a rule turned on in `.oxlintrc.json`, a stricter Knip mode, a compiler option a new holdline adds to the strictest set. Each makes findings the code already had appear past the baseline, sometimes hundreds of them, and holdline offers no command to accept them.

The maintainer has two ways out, both bad. Writing the entries by hand, one per file, rule and kind, works for one exception and not for a rule the code breaks in two hundred places. Deleting the baseline and running `init` again works for any number, but loses every reason the maintainer wrote: `init` writes every entry as `debt`, and the maintainer's sentences are gone from the file and, after the commit, from review.

Neither shows what matters most after a rule is turned on: the entries the code no longer has. Such an entry points at a rule renamed or turned off by the same change, and the maintainer wants to see it before committing. A hand edit does not surface it, and a fresh `init` drops it silently.

## 3. Product goal

After turning a rule on, the maintainer accepts everything the code already has past the baseline with one command per tool, `holdline <tool> raise`, which adds what is past, keeps every existing entry and reason, and names the entries the code no longer has. With `--commit`, the raised baseline becomes one commit holding that file alone, so a raise is a single, deliberate, reviewable act. Nothing about who may raise changes: a raise stays growth to `check --base` until it lands on the base.

> A raise adds what the code has, loses no reason, hides no entry gone, and is accepted only where every raise is: on the base.

## 4. Terminology

- **raise** — The `raise` command of one tool (`holdline oxlint raise`, `holdline knip raise`, `holdline tsconfig raise`), or the change it writes: the baseline committed at `HEAD`, plus what the code has past it.
- **added entry** — An entry the raise writes for something the baseline committed at `HEAD` has no entry for: a file, rule and kind (Oxlint), a file, type and name (Knip), or a configuration and option (TypeScript).
- **raised entry** — For Oxlint only: an entry committed at `HEAD` whose count the raise brings up to the count found in the code, its reason unchanged.
- **gone entry** — An entry committed at `HEAD` that names something the code no longer has: an Oxlint entry found 0 times, a Knip entry no longer reported, a TypeScript entry no longer needed. The raise keeps it and names it in a warning.
- **the raised baseline** — The file `raise` writes: every entry committed at `HEAD`, unchanged but for Oxlint counts raised, plus the added entries.
- **HEAD's baseline** — The baseline file as the commit `HEAD` names holds it, read through git; the start of every raise.

## 5. Functional requirements

### 5.1 One raise per tool

The system shall offer `holdline oxlint raise`, `holdline knip raise` and `holdline tsconfig raise`, each reading the tool's report from the same inputs and flags as that tool's `check` and `prune` (stdin; `--report` for Knip; `--project` for TypeScript).

### 5.2 It starts from HEAD's baseline

WHEN `raise` runs THE system SHALL start from the baseline committed at `HEAD` and write the raised baseline over the file in the working copy.

### 5.3 An uncommitted baseline is neither kept nor lost

IF the working copy's baseline holds other entries or reasons than both the one committed at `HEAD` and the raised baseline THEN the system SHALL refuse with exit 2 and the reason `baseline-modified`, write nothing, and say to commit or restore the file.

### 5.4 No raise without git and HEAD's baseline

IF git does not answer, `HEAD` holds no baseline, or `HEAD`'s baseline cannot be read THEN the system SHALL refuse with exit 2 (`no-git`; `no-baseline`, naming `init`; `baseline-unreadable`; `duplicate-entries`) and write nothing.

### 5.5 A report prune refuses, raise refuses

IF the report is one the tool's `prune` refuses (stdin a terminal or empty, not the tool's report, Oxlint's file count not matching git's, a Knip configuration hint, a TypeScript configuration that does not match its `--project`) THEN the system SHALL refuse with the same exit 2 and reason, and write nothing.

### 5.6 A configuration is listed by init, not raise

IF `holdline tsconfig raise` is given a configuration that `HEAD`'s baseline does not list THEN the system SHALL refuse with exit 2, name `holdline tsconfig init`, and write nothing.

### 5.7 Everything past the baseline is accepted

WHEN the code has a finding past `HEAD`'s baseline THE system SHALL accept it in the raised baseline: as an added entry when the baseline has no entry for it, and, for Oxlint, by raising the existing entry's count to the count found.

### 5.8 It only adds

The system shall keep every entry of `HEAD`'s baseline in the raised baseline with its reason, and its count unless an Oxlint count is raised, and shall never lower, drop or relabel an entry.

### 5.9 Added entries take init's reason

WHEN `--reason` is not given THE system SHALL write each added entry with the reason `init` would write for it: `debt`, or, for an Oxlint directive entry, the text its directives give after ` -- `.

### 5.10 One reason for every added entry

WHERE `--reason <text>` is given THE system SHALL write that text as the reason of every added entry, and leave the reason of every raised Oxlint entry as it was.

### 5.11 An empty reason is a wrong call

IF `--reason` is given an empty or whitespace-only text THEN the system SHALL exit 64 and write nothing.

### 5.12 Entries gone are kept and named

WHEN an entry of `HEAD`'s baseline is a gone entry THE system SHALL keep it in the raised baseline and name it, one row each, in a warning after the raised rows.

### 5.13 A written raise exits 0

WHEN `raise` has written the raised baseline, and committed it under `--commit`, THE system SHALL exit 0, whether or not the warning names gone entries.

### 5.14 A directive that names no rule cannot be raised

IF the code holds an Oxlint directive that names no rule THEN `holdline oxlint raise` SHALL write the rest of the raise, name each such directive's file and line as `init` does, exit 1, and commit nothing.

### 5.15 Nothing past, nothing raised

WHEN nothing is past `HEAD`'s baseline THE system SHALL leave the baseline as `HEAD` holds it, say that nothing was raised, still print the warning for gone entries, exit 0, and commit nothing.

### 5.16 The same text for the three tools

The system shall print, for the three tools alike, one header line naming the file, `HEAD` and its short commit, how many entries were added (and raised, for Oxlint) and the added entries' reason, then one row per added or raised entry, then a warning header and one row per gone entry.

### 5.17 Without --commit, a file and nothing else

WHEN `raise` runs without `--commit` THE system SHALL write the baseline file only, staging and committing nothing.

### 5.18 --commit makes one commit of the baseline alone

WHERE `--commit` is given THE system SHALL create one commit on the current branch whose only change is the raised baseline, with a subject naming the file and the counts and a body listing the added, raised and gone entries.

### 5.19 --commit commits as the maintainer's git does

WHERE `--commit` is given THE system SHALL commit through git as the repository configures it (author, signing, hooks), passing no option that overrides them.

### 5.20 --commit refuses before writing

IF `--commit` is given and the commit could not hold the baseline alone on a branch (a detached `HEAD`; a merge, rebase or cherry-pick in progress; a change already staged) THEN the system SHALL refuse with exit 2, a reason naming the cause, and write nothing.

### 5.21 A commit git refuses leaves the raise written

IF git refuses the commit (a hook or the signing fails) THEN the system SHALL exit 1, leave the raised baseline written, unstaged and uncommitted, and print git's first line of error.

### 5.22 A raise stays local

The system shall never push, fetch, or write a ref other than the current branch's, in `raise` with or without `--commit`.

### 5.23 The raise in the answer

WHERE `--json` is given THE system SHALL write one answer of the tool's format at stamp 0.2.0, with `command: "raise"` and a `raised` key holding the commit started from, the added entries' reason, the added, raised (Oxlint) and gone entries, and, after `--commit`, the commit made.

### 5.24 A raise stays red against the base

The system shall report every entry a raise added or raised as grown in `check --base <ref>` until `<ref>` holds it, and shall write no marker, file or commit trailer that `check` accepts instead.

## 6. Surface

### cli: holdline oxlint raise — normative

Summary: After turning an Oxlint rule on, you accept every finding the code already has with one command, keeping every reason and seeing the entries the code no longer has.

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint raise
    ✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `debt`
      src/cli/run.ts     no-console                   line        0 → 1, new
      src/core/io.ts     unicorn/prefer-node-protocol diagnostic  0 → 4, new
      src/core/parse.ts  typescript/no-explicit-any   diagnostic  2 → 3
    ! no longer found, kept: a rule renamed or turned off? Prune once the raise is committed
      src/legacy/old.ts  unicorn/no-process-exit      line        1 → 0
      Not committed: commit oxlint-baseline.json alone, or run again with --commit.
    $? = 0

### cli: holdline knip raise — normative

Summary: After turning a stricter Knip mode on, you accept every finding Knip now reports with one command, keeping every reason.

    $ mkdir -p reports && rm -f reports/knip-default.json &&
        knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
        knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
        holdline knip raise --report reports/knip-default.json --report -
    ✓ raised knip-baseline.json from HEAD (3f2a1c9): 2 added, with the reason `debt`
      src/cli/run.ts     exports       runLegacy          new
      package.json       dependencies  left-pad           new
    ! no longer found, kept: prune once the raise is committed
      src/legacy/old.ts  files         src/legacy/old.ts
    $? = 0

### cli: holdline tsconfig raise — normative

Summary: After a holdline release adds a compiler option to the strictest set, you accept it as an exception of a listed configuration with one command, every other entry and configuration unchanged.

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig raise
    ✓ raised tsconfig-baseline.json from HEAD (3f2a1c9): tsconfig.json, 1 added, with the reason `debt`
      tsconfig.json  noUncheckedSideEffectImports  new
    ! no longer needed, kept: prune once the raise is committed
      tsconfig.json  skipLibCheck
    $? = 0

    $ tsc --showConfig -p tsconfig.e2e.json | holdline tsconfig raise --project tsconfig.e2e.json
    ✗ tsconfig.e2e.json is not listed in tsconfig-baseline.json at HEAD: list it once with `holdline tsconfig init --project tsconfig.e2e.json`.
    $? = 2

### cli: raise options --reason and --commit — normative

Summary: You can give every added entry its reason in one flag, and ask the raise to commit the baseline alone.

    holdline oxlint raise [--reason <text>] [--commit] [--json]
    holdline knip raise --report <file> [--report <file>]... [--reason <text>] [--commit] [--json]
    holdline tsconfig raise [--project <path>] [--reason <text>] [--commit] [--json]

    $ … | holdline oxlint raise --reason "Turned on 2026-12; cleared module by module."
    ✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `Turned on 2026-12; cleared module by module.`

    $ … | holdline oxlint raise --reason "  "
    error: option '--reason <text>' needs a text
    $? = 64

### cli: holdline <tool> raise --commit — indicative

Summary: With `--commit`, the raise lands as one local commit holding only the baseline, listing what it added and what the code no longer has.

    $ … | holdline oxlint raise --commit
    ✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `debt`
      …
    ✓ committed 9b1e4d2: raise oxlint-baseline.json: 2 added, 1 raised

    $ git show --stat HEAD
        raise oxlint-baseline.json: 2 added, 1 raised

        Added, with the reason `debt`:
          src/cli/run.ts     no-console                    line        0 → 1
          src/core/io.ts     unicorn/prefer-node-protocol  diagnostic  0 → 4
        Raised:
          src/core/parse.ts  typescript/no-explicit-any    diagnostic  2 → 3
        No longer found, kept:
          src/legacy/old.ts  unicorn/no-process-exit       line        1 → 0

     oxlint-baseline.json | 14 ++++++++++++++

### cli: holdline <tool> raise refusals — indicative

Summary: A raise that would keep or lose an uncommitted edit, or commit more than the baseline, stops before writing and says what to do.

    $ … | holdline oxlint raise
    ✗ oxlint-baseline.json differs from HEAD's: commit it, or restore it (`git restore oxlint-baseline.json`), then raise.
    $? = 2

    $ … | holdline oxlint raise --commit
    ✗ --commit: changes are staged (src/cli/run.ts): commit or unstage them, then raise.
    $? = 2

    $ … | holdline oxlint raise --commit
    ✗ --commit: HEAD is detached: check out a branch, then raise.
    $? = 2

    $ … | holdline oxlint raise --commit
    ✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, …
    ✗ not committed: git: pre-commit hook failed. oxlint-baseline.json is written; commit it alone.
    $? = 1

### cli: holdline <tool> raise exit codes — normative

Summary: You can tell from the exit code whether the raise was written, written but not fully done, or refused.

before:

    | 0 | `check`: nothing fails. `init` and `prune`: the baseline is written. |
    | 1 | `check`: something fails. `init`: a directive names no rule (the baseline is written). |
    | 2 | No verdict, and nothing written. |
    | 64 | The call itself is wrong, such as an unknown option. |

after:

    | 0 | `check`: nothing fails. `init`, `prune` and `raise`: the baseline is written (and, with `--commit`, committed). |
    | 1 | `check`: something fails. `init` and `raise`: a directive names no rule, or `raise --commit`: git refused the commit (the baseline is written). |
    | 2 | No verdict, and nothing written. |
    | 64 | The call itself is wrong, such as an unknown option or an empty `--reason`. |

### api: check-answer 0.2.0 — indicative

Summary: A tool reading `holdline oxlint raise --json` sees what the raise added, raised and found gone, the commit it started from, and the commit it made.

before:

    {
      "$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/check-answer.schema.json",
      "tool": "oxlint",
      "command": "prune",
      "ok": true,
      "past": [], "stale": [], "unreasoned": [], "ruleless": [],
      "baseline": { "entries": 42, "debt": 30 },
      "pruned": { "base": "HEAD", "lowered": [], "dropped": [] }
    }

after:

    {
      "$schema": "https://unpkg.com/@lbdremy/holdline@0.2.0/json/check-answer.schema.json",
      "tool": "oxlint",
      "command": "raise",
      "ok": true,
      "past": [], "stale": [], "unreasoned": [], "ruleless": [],
      "baseline": { "entries": 42, "debt": 30 },
      "raised": {
        "from": { "ref": "HEAD", "commit": "3f2a1c9…" },
        "reason": "debt",
        "added": [{ "file": "src/cli/run.ts", "rule": "no-console", "kind": "line", "baseline": 0, "found": 1 }],
        "raised": [{ "file": "src/core/parse.ts", "rule": "typescript/no-explicit-any", "kind": "diagnostic", "baseline": 2, "found": 3 }],
        "gone": [{ "file": "src/legacy/old.ts", "rule": "unicorn/no-process-exit", "kind": "line", "baseline": 1, "found": 0 }],
        "committed": "9b1e4d2…"
      }
    }

### api: knip-answer 0.2.0 and tsconfig-answer 0.2.0 — indicative

Summary: A tool reading `holdline knip raise --json` or `holdline tsconfig raise --json` sees the same `raised` key, with the tool's own entry fields and no count.

    "command": "raise",
    "raised": {
      "from": { "ref": "HEAD", "commit": "3f2a1c9…" },
      "reason": "debt",
      "added": [{ "file": "src/cli/run.ts", "type": "exports", "name": "runLegacy" }],
      "gone": [{ "file": "src/legacy/old.ts", "type": "files", "name": "src/legacy/old.ts" }]
    }

    "command": "raise",
    "raised": {
      "from": { "ref": "HEAD", "commit": "3f2a1c9…" },
      "reason": "debt",
      "added": [{ "config": "tsconfig.json", "option": "noUncheckedSideEffectImports" }],
      "gone": [{ "config": "tsconfig.json", "option": "skipLibCheck" }]
    }

## 7. Non-goals

- `check` and `prune`: their behaviour, text and answers stay as they are; `prune` alone lowers, and a gone entry stays until it runs.
- A raise that passes CI: no marker, allow-list, label or commit trailer that `check` would trust. A raise is growth until it lands on the base.
- `init`, which still writes a baseline once; `raise` never creates a baseline or lists a new TypeScript configuration.
- Reading the tool's configuration to name the rule or option turned on: holdline still reads only the report (and Oxlint's `ignorePatterns`).
- Accepting a directive that names no rule: no entry can, so `raise` names it as `init` does.
- Pushing, fetching, opening a pull request, or overriding a required check: landing the raise on the base stays the maintainer's.
- A package script, CI step or phax before-gate step that runs `raise`: the baselines stay protected paths a phax run only prunes.
- A change to the baseline formats: `oxlint-baseline`, `knip-baseline` and `tsconfig-baseline` keep their shape and stamp.

## 8. Acceptance criteria

### Oxlint: what is past is accepted, every reason kept

Given a repository whose `oxlint-baseline.json` committed at `HEAD` holds `src/a.ts no-console line` count 1 with the reason `CLI output`, and a report that finds that rule and kind twice in `src/a.ts` and `eqeqeq` 3 times as diagnostics in `src/b.ts`, when the report is piped into `holdline oxlint raise`, then it exits 0; the file holds `src/a.ts no-console line` count 2 with the reason `CLI output` and `src/b.ts eqeqeq diagnostic` count 3 with the reason `debt`, every other entry unchanged; the text's header reads `raised oxlint-baseline.json from HEAD (<short commit>): 1 added, 1 raised` and lists one row for each. (refs §5.1, §5.2, §5.7, §5.8, §5.9, §5.16, §5.13)

### A directive's own reason is kept, as init keeps it

Given `HEAD`'s Oxlint baseline with no entry for `src/c.ts no-console line`, and `src/c.ts` holding `// oxlint-disable-next-line no-console -- prints the usage`, when `holdline oxlint raise` runs without `--reason`, then the added entry's reason is `prints the usage`. (refs §5.9)

### Knip: new findings added, every entry kept

Given `knip-baseline.json` at `HEAD` with an entry `src/a.ts exports parseLegacy` whose reason is `plugin loader`, and reports that add `src/b.ts exports runLegacy`, when `holdline knip raise --report reports/knip-default.json --report -` runs, then it exits 0; the file holds both entries, `parseLegacy` with `plugin loader` and `runLegacy` with `debt`, and the text lists `runLegacy` as new. (refs §5.1, §5.7, §5.8, §5.16)

### TypeScript: one configuration raised, the others untouched

Given `tsconfig-baseline.json` at `HEAD` listing `tsconfig.json` and `tsconfig.test.json`, and a piped `tsconfig.json` that sets one option of the set looser than its entries accept, when `holdline tsconfig raise` runs, then it exits 0; the file holds a new `tsconfig.json` entry for that option with the reason `debt`, and the `configs` list and every `tsconfig.test.json` entry are unchanged. (refs §5.1, §5.7, §5.8)

### An unlisted configuration is init's

Given `tsconfig-baseline.json` at `HEAD` that does not list `tsconfig.e2e.json`, when `holdline tsconfig raise --project tsconfig.e2e.json` runs, then it exits 2, names `holdline tsconfig init`, and the file is unchanged. (refs §5.6)

### --reason names every added entry, and only them

Given the setup of `ac-oxlint-raise`, when `holdline oxlint raise --reason "Turned on in December"` runs, then `src/b.ts eqeqeq diagnostic` carries `Turned on in December`, and `src/a.ts no-console line` still carries `CLI output`. (refs §5.10)

### An empty --reason is refused

Given any tool and report, when `raise` runs with `--reason "  "`, then it exits 64 and the baseline file is unchanged. (refs §5.11)

### An entry gone is kept and named

Given `HEAD`'s Oxlint baseline with `src/legacy/old.ts unicorn/no-process-exit line` count 1 and a report in which that file has none, plus one finding past the baseline, when `holdline oxlint raise` runs, then it exits 0; the entry is in the written file with its count and reason; the warning lists `src/legacy/old.ts  unicorn/no-process-exit  line  1 → 0` after the raised rows; under `--json`, it is in `raised.gone`. (refs §5.12, §5.8, §5.13)

### Nothing past, nothing raised

Given a report with nothing past `HEAD`'s baseline and one gone entry, when `raise --commit` runs for any tool, then it exits 0, says nothing was raised, still lists the gone entry, the file holds `HEAD`'s entries, and `HEAD` has not moved. (refs §5.15, §5.12)

### An uncommitted edit is refused

Given a working copy baseline with an entry whose reason was edited and not committed, when `raise` runs for that tool, then it exits 2 with the reason `baseline-modified`, and the working copy file is byte for byte as before. (refs §5.3)

### A raise run again is accepted

Given a working copy baseline that `raise` wrote, then reformatted by the project's formatter, and not committed, when the same `raise` runs again, with or without `--commit`, then it is not refused, and the entries it writes are the same as the first run's. (refs §5.3, §5.2)

### No git, no HEAD baseline: no raise

Given a folder in no work tree, then a repository whose `HEAD` holds no baseline, then one whose `HEAD` baseline has two entries for one key, when `raise` runs in each, then each exits 2, with `no-git`, `no-baseline` (naming `init`) and `duplicate-entries` respectively, and no file is written. (refs §5.4)

### A report prune refuses, raise refuses

Given an empty stdin, then an Oxlint report covering fewer files than git lists, then a Knip report carrying a configuration hint, when each is piped into its tool's `raise`, then each exits 2 with the reason `prune` gives for it, and the baseline is unchanged. (refs §5.5)

### A directive that names no rule

Given a finding past the baseline and a file holding `// oxlint-disable-next-line` with no rule, when `holdline oxlint raise --commit` runs, then it exits 1, names the directive's file and line, the file holds the added entry, and `HEAD` has not moved. (refs §5.14)

### Without --commit, only the file changes

Given a raise with entries to add, when `raise` runs without `--commit`, then `HEAD` is unchanged, `git diff --cached` is empty, and `git status` shows only the baseline file modified. (refs §5.17)

### --commit makes one commit of the baseline alone, through the repository's git

Given a branch checked out, nothing staged, a modified `.oxlintrc.json` in the working copy, and a pre-commit hook that writes a marker file, when `holdline oxlint raise --commit` runs, then it exits 0; `HEAD` advanced by exactly one commit whose only changed path is `oxlint-baseline.json`, whose subject names the file and the counts and whose body lists the added, raised and gone rows; `.oxlintrc.json` is still modified and unstaged; the hook's marker exists; the remote-tracking refs are unchanged; and under `--json`, `raised.committed` is the new commit's hash. (refs §5.18, §5.19, §5.22, §5.23)

### --commit refuses what it could not commit alone

Given a change staged in `src/cli/run.ts`, then a detached `HEAD`, then a merge in progress, when `raise --commit` runs in each, then each exits 2 with a reason naming the cause, the baseline file is unchanged, and `HEAD` has not moved. (refs §5.20)

### A commit git refuses leaves the raise written

Given a pre-commit hook that exits 1, when `raise --commit` runs with entries to add, then it exits 1 and prints git's first line of error; the raised baseline is written, nothing is staged, and `HEAD` has not moved. (refs §5.21)

### The answers carry the raise at 0.2.0

Given a raise with an added, a raised and a gone Oxlint entry, and a Knip and a TypeScript raise with one added and one gone entry each, when each `raise --json` runs, then stdout holds one answer of the tool's format whose `$schema` names stamp 0.2.0, with `command` `raise` and `raised` holding `from` (ref `HEAD` and its full commit), `reason`, `added`, `gone`, and for Oxlint `raised`; each validates against its published 0.2.0 JSON Schema. (refs §5.23)

### A raise is growth until the base holds it

Given a branch whose last commit is a `raise --commit` adding one Oxlint entry, and `origin/main` at the commit before it, when `holdline oxlint check --base origin/main` runs, then it exits 1 and lists the added entry under grown as new; no file, ref or trailer written by the raise changes that verdict. (refs §5.24)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-from — What does `raise` start from, and what does it do when the working copy's baseline differs from `HEAD`'s?

- head-refuse — The baseline committed at `HEAD`; refused (`baseline-modified`, exit 2) when the working copy holds other entries or reasons than both `HEAD`'s and the raise's own result — abandons: Raising on top of an uncommitted hand edit: a reason the maintainer just reworded must be committed or restored first, and `raise` needs git even where `check` runs without it.
- head-overwrite — The baseline committed at `HEAD`, overwriting the working copy as `prune` does — abandons: An uncommitted edit to the baseline: a reason written by hand and not committed is erased without a word, exactly the loss of reasons this command exists to end.
- working-copy — The working copy's baseline, as it is — abandons: Knowing what a raise started from: an uncommitted edit, an entry an agent slipped in included, rides into the raise and its commit unseen, and `--commit` commits it under holdline's message.

Recommendation: head-refuse — It is the only option where nothing uncommitted is silently kept or lost. Accepting the raise's own result as the working copy makes the look-then-commit flow work: run `raise`, read it, run `raise --commit`. The git requirement costs nothing, since a raise is committed anyway.

Decision: head-refuse — by operator (Rémy Loubradou), 2026-12-11
Why: Nothing uncommitted is silently kept or lost; raise then raise --commit works. Advocate: The strongest case for head-overwrite: it is the gesture `prune` already has, one rule for every command that rewrites a baseline, with no new refusal to learn. Principles: S1, C2, S3. Reversibility: cheap. Revised: none.

### q-reason — What reason does an added entry take?

- init-default — The reason `init` writes (`debt`, or an Oxlint directive's ` -- ` text), with `--reason <text>` to give one to every added entry — abandons: A raise that has to say why: two hundred entries can land as `debt` with nothing saying which rule was turned on, unless the commit message says it.
- required — `--reason <text>` required; a raise without it exits 64 — abandons: The honest default and a one-word raise: turning a rule on is debt to pay, and a required sentence invites a filler reason ('rule turned on'). It also writes an exception where debt belongs, and since only relabelling an exception as `debt` is free, the record leans the wrong way.

Recommendation: init-default — A raise after a rule is turned on is debt by nature, and `debt` is what `init` already writes for the same findings. `--reason` covers the maintainer who has a real sentence. The commit message and the PR carry the 'which rule' context, so the baseline is spared two hundred copies of it.

Decision: init-default — by operator (Rémy Loubradou), 2026-12-11
Why: A raise after a rule is turned on is debt; --reason for a real sentence; the commit and the PR say which rule. Advocate: The strongest case for required: every accepted finding would carry an explicit why in the file itself, where it outlives the commit message and the pull request. Principles: S1, C1. Reversibility: cheap. Revised: none.

### q-commit — What does `--commit` refuse, and how does it keep the commit to the baseline alone?

- refuse-staged — Refuse before writing (exit 2) on a detached `HEAD`, a merge, rebase or cherry-pick in progress, or any change already staged; then stage and commit the baseline file — abandons: Raising while other work is staged: the maintainer commits or unstages it first, one more step on a busy working copy.
- only-path — Commit only the baseline path (`git commit --only`), leaving other staged changes staged; refuse only on a detached `HEAD` or an operation in progress — abandons: An index that says what gets committed: work staged for another commit is quietly left behind the raise, and hooks that read the index see a temporary one git builds for the commit, not the maintainer's.

Recommendation: refuse-staged — A raise is meant to be one deliberate act. Refusing a staged change keeps the commit exactly what the index shows and the hooks see, and the cost is a stash or a commit the maintainer makes knowingly. A detached `HEAD` would leave the raise on no branch, so both options refuse it.

Decision: refuse-staged — by operator (Rémy Loubradou), 2026-12-11
Why: The commit is exactly what the index shows and the hooks see. Advocate: The strongest case for only-path: git already knows how to commit one path alone, so the maintainer could raise in the middle of other work without disturbing what they staged. Principles: S1, S3. Reversibility: cheap. Revised: none.

### q-commit-git — Does `--commit` commit through the repository's git as configured, hooks and signing included, or bypass them?

- as-configured — git as configured: the maintainer's author, signing and hooks, no overriding option — abandons: A raise that always commits: a hook (a formatter, a commit-msg linter that rejects holdline's subject) or a signing failure stops it after the file is written, and the maintainer commits by hand.
- bypass — Commit with `--no-verify` and no signing option, so the commit never fails on the repository's setup — abandons: The repository's own guarantees: an unsigned commit a ruleset requiring signatures refuses, and hooks the project relies on skipped by the one command that writes an accepted exception.

Recommendation: as-configured — holdline should commit exactly as the maintainer would, signed where they sign. A refused commit leaves the file written (exit 1) and recoverable, while a bypassed hook or signature is a policy hole with holdline's name on it.

Decision: as-configured — by operator (Rémy Loubradou), 2026-12-11
Why: holdline commits as the maintainer would, signed and hooked. Advocate: The strongest case for bypass: the commit holds one machine-written file, so a hook has nothing to judge, and `--commit` would never stop halfway. Principles: S1, C1, C2. Reversibility: cheap. Revised: none.

### q-exit — What does `raise` exit when entries are gone?

- zero-warn — 0 with the warning; `--commit` commits, the gone entries listed in the commit body too — abandons: Reading before committing under `--commit`: the commit exists before the maintainer reads the warning. It stays local and unpushed, and the maintainer who wants to look first runs `raise`, then `raise --commit`.
- one-hold — 1 when entries are gone: the file is written, and `--commit` commits nothing — abandons: The one-command raise whenever a rule was renamed: the maintainer commits by hand without holdline's message, or reruns with `--commit` and is held again.
- flag — 1 when entries are gone, unless `--accept-gone` is given — abandons: A small surface: one more flag on three commands, and a scripted raise has to pass it blind, which is the silent acceptance it was meant to prevent.

Recommendation: zero-warn — Gone entries are kept, not accepted: the next `check` fails on them as above what the code has until `prune` runs, so nothing passes silently. The warning, the commit body and the `--json` answer all name them. A plain `raise` followed by `raise --commit` gives the look-first flow without a new flag.

Decision: zero-warn — by operator (Rémy Loubradou), 2026-12-11
Why: Gone entries are kept, not accepted; the next check fails on them until prune. Advocate: The strongest case for one-hold: a gone entry may mean a rule was turned off by mistake, and holding the commit makes the maintainer look before it exists. Principles: S1, S5. Reversibility: cheap. Revised: none.

### q-answer — How do the answers carry a raise?

- raised-key — A `raised` key beside `pruned` (`from`, `reason`, `added`, `raised` for Oxlint, `gone`, `committed`), `command: "raise"`, the three answers at stamp 0.2.0 with upgrades from 0.1.0 — abandons: Answers unchanged at 0.1.0: the three formats take a new stamp in this cycle, with frozen modules and upgrades to write, and readers pinned to 0.1.0 meet a `command` they do not know.
- reuse-lists — `command: "raise"` and the existing lists: added and raised under `past`, gone under `stale` — abandons: An answer that says what was written: `past` and `stale` mean `check`'s failures, so a reader cannot tell an accepted finding from a failing one by key, and the stamps change anyway for the new `command`.

Recommendation: raised-key — The stamp changes either way, since `command` is a closed list. A dedicated key keeps `past` and `stale` meaning what they mean for every command, and mirrors `pruned`, which a reader of the answers already knows.

Decision: raised-key — by operator (Rémy Loubradou), 2026-12-11
Why: past and stale keep meaning check's failures; the stamps change to 0.2.0 either way. Advocate: The strongest case for reuse-lists: a reader that already walks `past` and `stale` would see a raise's entries with no new key to learn and a smaller shape to freeze. Principles: S1, C1. Reversibility: costly. Revised: none.

### q-prs — One pull request for the three tools, or one per tool?

- one-pr — One run and one pull request for `oxlint`, `knip` and `tsconfig`, naming the departure from 'one tool per pull request' — abandons: A small review: one pull request carries three commands, three answer formats at 0.2.0, the commit through git, and the docs of three pages.
- three-prs — Three pull requests, Oxlint first with the shared adding logic and the git commit, then Knip, then TypeScript — abandons: One shape for the three tools at once: two tools lag the first, the text and the `raised` key settle on Oxlint before the others can bend them, and the docs say 'raise' for one tool and 'by hand' for two.

Recommendation: one-pr — As with `shrink-against-base`, the change is the same for the three tools: one adding rule, one text, one `raised` key, one `--commit`. Splitting it gives three reviews of the same decision. The pull request is red in no new way, since it touches no baseline.

Decision: one-pr — by operator (Rémy Loubradou), 2026-12-11
Why: The same change for the three tools, as shrink-against-base. Advocate: The strongest case for three-prs: it keeps the ROADMAP's rule, and holdline's first write through git would be reviewed on one tool in a small pull request. Principles: S1, C1. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The brief's six settled points: one `raise` per tool reading the report as `check` and `prune` do; it only adds; it warns on gone entries without removing them; `--commit` is opt-in and commits the baseline alone; a raise stays red against the base with no marker; it changes nothing about who can raise.
- `raise` takes no `--base`: it always starts from `HEAD` (q-from's recommendation). `check`, `prune` and `init` are unchanged.
- For Oxlint, an entry whose count is above what the code has but not 0 is kept as it is and is neither raised nor gone: `check` reports it as above, and `prune` lowers it.
- An entry with no reason, and the TypeScript `configs` list, are left as `HEAD` holds them: `check` reports the former, `init` owns the latter.

Left open:

- The spelling of the header, the rows and the warning, and the commit subject and body (indicative in Surface): the shape is the same for the three tools (r-text).
- The names of the new refusal reasons (`baseline-modified`, and those for a staged change, a detached `HEAD`, an operation in progress), added to each answer's closed list at 0.2.0.
- A project whose formatter rewrites the baseline after holdline writes it (holdline's own wiring runs `oxfmt` after `prune`): `--commit` commits the file as holdline writes it, so the plan says whether the docs ask such a project to commit by hand, or the wiring to run the formatter as a hook. `raise` compares entries, not bytes, so the rerun of ac-rerun is not refused either way.

Constraints:

- The adding of what is past to a baseline is shared by the three tools, as `prune`'s lowering is, and is pure; git is reached only from the adapters.
- The commit is holdline's first write through git. It runs with an argument list and no shell, passes the file after `--`, never pushes or fetches, and writes no ref but the current branch's through `git commit`. Every refusal of r-commit-refuse is decided before the baseline is written.
- Refusals keep `prune`'s order (the call, the report, git and `HEAD`'s baseline, the working copy, then `--commit`'s), and none writes a file.
- The answers change through the release cycle: new modules under `src/contracts/frozen/{check-answer,knip-answer,tsconfig-answer}/v0.2.0.ts` with their upgrades from 0.1.0; the released 0.1.0 modules are never edited; `pnpm gen:json-schemas`. The baseline formats do not change.
- No `as`, `!`, `any` or disable comment; the baseline at `HEAD` is decoded with the same parse as any baseline.
- Protected paths (the tsconfigs, the tools' configurations, `phax.json`, `.github/`, the boundaries, the `*-baseline.json`) are the maintainer's; this change edits none of them and adds no wiring that runs `raise`.
- Regenerate `holdline.usage.kdl` and `docs/cli/reference.md`. Update `docs/oxlint.md`, `docs/knip.md` and `docs/tsconfig.md` ('Accept an exception', the exit codes, `--json`, and the 'What holdline does not do' line 'It does not raise a baseline', which becomes false), `docs/against-the-base.md` ('Raising a baseline') and `docs/formats.md`. Tick the ROADMAP item.
- Per q-prs, the plan either carries the three tools in one pull request and names the departure from 'one tool per pull request', or splits them behind the shared adding logic.

## 11. Docs page

Page: docs/against-the-base.md, section 'Raising a baseline', linked from 'Accept an exception' in docs/oxlint.md, docs/knip.md and docs/tsconfig.md

Reader: The maintainer who has just turned a rule on, made a Knip mode stricter or upgraded holdline to a stricter set, and sees hundreds of findings past the baseline.

Example: $ { oxlint --type-aware -f json . || true; } | holdline oxlint raise
✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `debt`
  src/cli/run.ts     no-console                   line        0 → 1, new
  src/core/io.ts     unicorn/prefer-node-protocol diagnostic  0 → 4, new
  src/core/parse.ts  typescript/no-explicit-any   diagnostic  2 → 3
! no longer found, kept: a rule renamed or turned off? Prune once the raise is committed
  src/legacy/old.ts  unicorn/no-process-exit      line        1 → 0
$ { oxlint --type-aware -f json . || true; } | holdline oxlint raise --commit
✓ committed 9b1e4d2: raise oxlint-baseline.json: 2 added, 1 raised
$ git push origin main   # the raise lands on the base; until then, check --base origin/main reports it as grown

## 12. Decision log

- 2026-12-11 q-from decided head-refuse — operator (Rémy Loubradou)
- 2026-12-11 q-reason decided init-default — operator (Rémy Loubradou)
- 2026-12-11 q-commit decided refuse-staged — operator (Rémy Loubradou)
- 2026-12-11 q-commit-git decided as-configured — operator (Rémy Loubradou)
- 2026-12-11 q-exit decided zero-warn — operator (Rémy Loubradou)
- 2026-12-11 q-answer decided raised-key — operator (Rémy Loubradou)
- 2026-12-11 q-prs decided one-pr — operator (Rémy Loubradou)
