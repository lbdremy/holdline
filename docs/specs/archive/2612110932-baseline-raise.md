---
status: Completed
date: 2026-12-11
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-11
  baseline: 01a70f2
---
# Raise a baseline after turning a rule on

## 1. Context

holdline holds three tools' accepted findings in baselines committed at the project root: `oxlint-baseline.json` (one entry per file, rule and kind, with a `count`), `knip-baseline.json` (one entry per file, issue type and name) and `tsconfig-baseline.json` (one entry per configuration and option, under a `configs` list). Every entry carries a reason: `debt`, which `init` writes, or a sentence saying why the exception stays.

Each tool has three commands. `init` writes a baseline once and refuses one that exists (`baseline-exists`; for TypeScript, a configuration already listed). `prune --base <ref>` starts from the baseline committed at the base, capped by `HEAD`'s, lowers it to what the code has, keeps every reason, and overwrites the working copy without reading it. `check --base <ref>` fails on findings past the baseline, on entries above what the code has, and on growth since the base. None of them stages or commits: they write the file, and the project formats it (holdline's own wiring runs `oxfmt` after `prune`) and commits it.

Lowering is free; growth is the maintainer's alone. A pull request that raises a baseline is red in CI by design, and lands by being pushed to the base branch or by an override of the required check. The only way to accept an exception today is by hand, one JSON entry per exception, as the tool pages' 'Accept an exception' sections show. The answers (`check-answer`, `knip-answer`, `tsconfig-answer`) were released at stamp 0.1.0 and frozen; 0.2.0 is the opened version.

A first spec of this item was abandoned when its `--commit` option was dropped: a project whose formatter rewrites the baseline would have committed a file its own format check refuses. Its other decisions stand and are carried here.

Ground read:

- `docs/briefs/baseline-raise.md` — The brief: one `raise` per tool, it only adds, it warns on what the code no longer has, it commits nothing, a raise stays red against the base, it changes nothing about who can raise; and the first spec's decisions: start from `HEAD` and refuse `baseline-modified`, `init`'s reason with `--reason`, exit 0 with the warning, a `raised` key at 0.2.0, one pull request. Open: the text and what it tells the maintainer to do next.
- `docs/specs/archive/2612110848-baseline-raise.json` — The first spec, abandoned when `--commit` was dropped: its requirements, surface and decided questions, from which every `--commit` part is removed here.
- `docs/against-the-base.md` — `check --base` fails on growth (a new entry, a higher count, debt relabelled); 'Raising a baseline': a pull request that raises a baseline is red in CI by design, landed by pushing to the base or overriding the required check. The wiring runs `oxfmt` after `prune`.
- `docs/oxlint.md` — 'Accept an exception' by hand; the formatter after `prune` is the project's; 'What holdline does not do': 'It does not raise a baseline', which this change makes false.
- `src/cli/oxlint.render.ts` — Today's text: `✓ pruned <file> from <base>: N lowered, M dropped` then aligned rows `file rule kind a → b`, `, new` and `, dropped` suffixes; verdict lines on stdout, a refusal's sentence on stderr.
- `src/core/oxlint/prune.command.ts` — prune starts from the baseline committed at the base, capped by HEAD's, never reads the working copy, keeps every reason, and refuses in a fixed order: report, base, baseline at the base, baseline at HEAD.
- `src/contracts/frozen/check-answer/v0.1.0.ts` — The released shape: `command` is `check | prune | init`, `pruned: { base, lowered, dropped }` of `Counted` rows `{ file, rule, kind, baseline, found }`.
- `src/contracts/frozen/knip-answer/v0.1.0.ts` — `pruned: { base, dropped }` of reasoned entries; `command` a closed list.
- `src/contracts/frozen/tsconfig-answer/v0.1.0.ts` — `pruned: { base, dropped }`, dropped entries by option with their reasons, for the checked configuration.
- `src/adapters/system/git.ts` — git is read only: presence, the files it lists, a baseline at a commit, the renames since one. It never writes the index, a ref or a file.

## 2. Problem

A baseline has to grow once in a while, by the maintainer's hand. Turning a rule on in `.oxlintrc.json`, a stricter Knip mode or a compiler option a new holdline adds to the strictest set each makes findings the code already had appear past the baseline, sometimes hundreds of them. holdline has no command to accept them.

The maintainer has two ways out, and both are bad. Writing entries by hand, one per file, rule and kind, works for one exception but not for a rule the code breaks in two hundred places. Deleting the baseline and running `init` again works for any number, but it loses every reason the maintainer wrote, because `init` writes every entry as `debt`.

Neither way shows what matters most after a rule is turned on: the entries the code no longer has. Such an entry points at a rule renamed or turned off by the same change, and the maintainer wants to see it before committing. A hand edit does not show it, and a fresh `init` drops it silently.

## 3. Product goal

After turning a rule on, the maintainer accepts everything the code already has past the baseline with one command per tool, `holdline <tool> raise`. The command adds what is past, keeps every existing entry and reason, and names the entries the code no longer has. It writes the file and nothing else, and tells the maintainer what remains theirs: to format it as the project does, commit it, and land it on the base, where alone a raise is accepted. Nothing about who may raise changes.

> A raise adds what the code has, loses no reason, hides no entry gone, and is accepted only where every raise is: on the base.

## 4. Terminology

- **raise** — The `raise` command of one tool (`holdline oxlint raise`, `holdline knip raise`, `holdline tsconfig raise`), or the file it writes: the baseline committed at `HEAD`, plus what the code has past it.
- **HEAD's baseline** — The baseline file as the commit `HEAD` names holds it, read through git. Every raise starts from it.
- **added entry** — An entry the raise writes for something HEAD's baseline has no entry for: a file, rule and kind (Oxlint), a file, type and name (Knip), or a configuration and option (TypeScript).
- **raised entry** — For Oxlint only: an entry of HEAD's baseline whose count the raise brings up to the count found in the code. Its reason is unchanged.
- **gone entry** — An entry of HEAD's baseline that names something the code no longer has: an Oxlint entry found 0 times, a Knip entry no longer reported, or a TypeScript entry no longer needed. The raise keeps it and names it in a warning.
- **the raised baseline** — The entries a raise results in: every entry of HEAD's baseline, unchanged except for Oxlint counts raised, plus the added entries.
- **the working copy's baseline** — The baseline file on disk when `raise` runs, compared by its entries, counts and reasons, never by its bytes, so a file the project's formatter rewrote reads the same as before.

## 5. Functional requirements

### 5.1 One raise per tool

The system shall offer `holdline oxlint raise`, `holdline knip raise` and `holdline tsconfig raise`, each reading the tool's report from the same inputs and flags as that tool's `check` and `prune` (stdin; `--report` for Knip; `--project` for TypeScript).

### 5.2 It starts from HEAD's baseline

WHEN `raise` runs THE system SHALL compute the raised baseline from HEAD's baseline and the report, whatever the working copy's baseline holds.

### 5.3 An uncommitted baseline is neither kept nor lost

IF the working copy's baseline is absent, does not parse, or holds other entries, counts or reasons than both HEAD's baseline and the raised baseline THEN the system SHALL refuse with exit 2 and the reason `baseline-modified`, write nothing, and say to commit or restore the file.

### 5.4 A raise already written is left as formatted

WHEN the working copy's baseline already holds exactly the raised baseline's entries, counts and reasons THE system SHALL leave the file byte for byte as it is.

### 5.5 Otherwise the raised baseline is written

WHEN the working copy's baseline holds HEAD's baseline's entries and the raised baseline differs from them THE system SHALL write the raised baseline over the file, in the form `init` and `prune` write.

### 5.6 No raise without git and HEAD's baseline

IF git does not answer, `HEAD` holds no baseline, or HEAD's baseline cannot be read THEN the system SHALL refuse with exit 2 (`no-git`; `no-baseline`, naming `init`; `baseline-unreadable`; `duplicate-entries`) and write nothing.

### 5.7 A report prune refuses, raise refuses

IF the report is one the tool's `prune` refuses (stdin a terminal or empty, not the tool's report, Oxlint's file count not matching git's, a Knip configuration hint, a TypeScript configuration that does not match its `--project`) THEN the system SHALL refuse with the same exit 2 and reason, and write nothing.

### 5.8 A configuration is listed by init, not raise

IF `holdline tsconfig raise` is given a configuration that HEAD's baseline does not list THEN the system SHALL refuse with exit 2, name `holdline tsconfig init`, and write nothing.

### 5.9 Everything past the baseline is accepted

WHEN the code has a finding past HEAD's baseline THE system SHALL accept it in the raised baseline, as an added entry when the baseline has no entry for it, or, for Oxlint, by raising the existing entry's count to the count found.

### 5.10 It only adds

The system shall keep every entry of HEAD's baseline in the raised baseline with its reason, and with its count unless an Oxlint count is raised, and shall never lower, drop or relabel an entry, nor change the TypeScript `configs` list.

### 5.11 Added entries take init's reason

WHEN `--reason` is not given THE system SHALL write each added entry with the reason `init` would write for it: `debt`, or, for an Oxlint directive entry, the text its directives give after ` -- `.

### 5.12 One reason for every added entry

WHERE `--reason <text>` is given THE system SHALL write that text as the reason of every added entry, and leave the reason of every raised Oxlint entry as it was.

### 5.13 An empty reason is a wrong call

IF `--reason` is given an empty or whitespace-only text THEN the system SHALL exit 64 and write nothing.

### 5.14 Entries gone are kept and named

WHEN an entry of HEAD's baseline is a gone entry THE system SHALL keep it in the raised baseline and name it, one row each, under a warning heading after the raised rows.

### 5.15 A raise exits 0

WHEN `raise` has written the raised baseline or left it untouched THE system SHALL exit 0, whether or not the warning names gone entries, unless r-ruleless applies.

### 5.16 A directive that names no rule cannot be raised

IF the code holds an Oxlint directive that names no rule THEN `holdline oxlint raise` SHALL write the rest of the raise, name each such directive's file and line as `init` does, and exit 1.

### 5.17 Nothing past, nothing raised

WHEN nothing is past HEAD's baseline THE system SHALL say that nothing was raised, still print the warning for gone entries, leave the file holding HEAD's baseline's entries, and exit 0.

### 5.18 The same text for the three tools

The system shall print on stdout, for the three tools alike, one header line naming the file, `HEAD` and its short commit, how many entries were added (and raised, for Oxlint) and the added entries' reason, then one row per added or raised entry, then a warning heading and one row per gone entry.

### 5.19 It says what remains the maintainer's, with the command to commit

WHEN `raise` leaves the working copy's baseline different from HEAD's baseline THE system SHALL end its text with one line saying to format the file as the project does and that `check --base` reports the raise as grown until it lands on the base, followed by the one command, ready to copy, that commits the raised baseline alone: `git commit -m '<subject>' -- <file>`, the subject being the one-line, shell-quoted Conventional Commits subject `chore(<tool>): raise <file>, N added[, M raised]` with `<tool>` being `oxlint`, `knip` or `tsconfig`, with no body, no `git add` and no push.

### 5.20 A file and nothing else

The system shall, in `raise`, write no file but the tool's baseline, and never stage, commit, push, fetch or write a ref.

### 5.21 The raise in the answer

WHERE `--json` is given THE system SHALL write one answer of the tool's format at stamp 0.2.0, with `command: "raise"` and a `raised` key holding the commit started from, the added entries' reason, and the added, raised (Oxlint only) and gone entries.

### 5.22 A raise stays red against the base

The system shall report every entry a raise added or raised as grown in `check --base <ref>` until `<ref>` holds it, and shall write no marker that `check` accepts instead.

## 6. Surface

### cli: holdline oxlint raise — normative

Summary: After turning an Oxlint rule on, you accept every finding the code already has with one command, keeping every reason and seeing the entries the code no longer has.

    $ { oxlint --type-aware -f json . || true; } | holdline oxlint raise
    ✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `debt`
      src/cli/run.ts     no-console                    line        0 → 1, new
      src/core/io.ts     unicorn/prefer-node-protocol  diagnostic  0 → 4, new
      src/core/parse.ts  typescript/no-explicit-any    diagnostic  2 → 3
    ! no longer found, kept: a rule renamed or turned off? `prune` drops them once the raise is on the base
      src/legacy/old.ts  unicorn/no-process-exit       line        1 → 0
    → format oxlint-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base
      git commit -m 'chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised' -- oxlint-baseline.json
    $? = 0

### cli: holdline knip raise — normative

Summary: After turning a stricter Knip mode on, you accept every finding Knip now reports with one command, keeping every reason.

    $ knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
        holdline knip raise --report reports/knip-default.json --report -
    ✓ raised knip-baseline.json from HEAD (3f2a1c9): 2 added, with the reason `debt`
      src/cli/run.ts     exports       runLegacy          new
      package.json       dependencies  left-pad           new
    ! no longer found, kept: a type renamed or turned off? `prune` drops them once the raise is on the base
      src/legacy/old.ts  files         src/legacy/old.ts
    → format knip-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base
      git commit -m 'chore(knip): raise knip-baseline.json, 2 added' -- knip-baseline.json
    $? = 0

### cli: holdline tsconfig raise — normative

Summary: After a holdline release adds a compiler option to the strictest set, you accept it for a listed configuration with one command, every other entry and configuration unchanged.

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig raise
    ✓ raised tsconfig-baseline.json from HEAD (3f2a1c9): tsconfig.json, 1 added, with the reason `debt`
      tsconfig.json  noUncheckedSideEffectImports  new
    ! no longer needed, kept: `prune` drops them once the raise is on the base
      tsconfig.json  skipLibCheck
    → format tsconfig-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base
      git commit -m 'chore(tsconfig): raise tsconfig-baseline.json, 1 added' -- tsconfig-baseline.json
    $? = 0

    $ tsc --showConfig -p tsconfig.e2e.json | holdline tsconfig raise --project tsconfig.e2e.json
    ✗ tsconfig.e2e.json is not listed in tsconfig-baseline.json at HEAD: list it once with `holdline tsconfig init --project tsconfig.e2e.json`.
    $? = 2

### cli: holdline <tool> raise options — normative

Summary: You can give every added entry its reason with one flag, and read the raise as JSON.

    holdline oxlint raise [--reason <text>] [--json]
    holdline knip raise --report <file> [--report <file>]... [--reason <text>] [--json]
    holdline tsconfig raise [--project <path>] [--reason <text>] [--json]

    $ … | holdline oxlint raise --reason "Turned on 2026-12; cleared module by module."
    ✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `Turned on 2026-12; cleared module by module.`

    $ … | holdline oxlint raise --reason "  "
    error: option '--reason <text>' needs a text
    $? = 64

### cli: holdline <tool> raise when nothing is past — indicative

Summary: When the code has nothing past the baseline, the raise says so, still shows the entries gone, and leaves the file as committed.

    $ { oxlint --type-aware -f json . || true; } | holdline oxlint raise
    ✓ nothing past oxlint-baseline.json at HEAD (3f2a1c9): nothing raised
    ! no longer found, kept: a rule renamed or turned off? `prune` drops them once the raise is on the base
      src/legacy/old.ts  unicorn/no-process-exit  line  1 → 0
    $? = 0

### cli: holdline <tool> raise refusals — indicative

Summary: A raise that would keep or lose an uncommitted edit of the baseline stops before writing and says what to do.

    $ … | holdline oxlint raise
    ✗ oxlint-baseline.json differs from HEAD's: commit it, or restore it (`git restore oxlint-baseline.json`), then raise.
    $? = 2

    $ … | holdline oxlint raise
    ✗ HEAD holds no oxlint-baseline.json: write the first one with `holdline oxlint init`.
    $? = 2

### cli: holdline <tool> raise exit codes — normative

Summary: You can tell from the exit code whether the raise was written, written with a directive it could not accept, or refused.

before:

    | 0 | `check`: nothing fails. `init` and `prune`: the baseline is written. |
    | 1 | `check`: something fails. `init`: a directive names no rule (the baseline is written). |
    | 2 | No verdict, and nothing written. |
    | 64 | The call itself is wrong, such as an unknown option. |

after:

    | 0 | `check`: nothing fails. `init`, `prune` and `raise`: the baseline is written. |
    | 1 | `check`: something fails. `init` and `raise`: a directive names no rule (the baseline is written). |
    | 2 | No verdict, and nothing written. |
    | 64 | The call itself is wrong, such as an unknown option or an empty `--reason`. |

### api: check-answer 0.2.0 — indicative

Summary: A tool reading `holdline oxlint raise --json` sees what the raise added, raised and found gone, and the commit it started from.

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
      "baseline": { "entries": 44, "debt": 32 },
      "raised": {
        "from": { "ref": "HEAD", "commit": "3f2a1c9…" },
        "reason": "debt",
        "added": [{ "file": "src/cli/run.ts", "rule": "no-console", "kind": "line", "baseline": 0, "found": 1 }],
        "raised": [{ "file": "src/core/parse.ts", "rule": "typescript/no-explicit-any", "kind": "diagnostic", "baseline": 2, "found": 3 }],
        "gone": [{ "file": "src/legacy/old.ts", "rule": "unicorn/no-process-exit", "kind": "line", "baseline": 1, "found": 0 }]
      }
    }

### api: knip-answer 0.2.0 and tsconfig-answer 0.2.0 — indicative

Summary: A tool reading `holdline knip raise --json` or `holdline tsconfig raise --json` sees the same `raised` key, with the tool's own entry fields and no count.

    "command": "raise",
    "raised": {
      "from": { "ref": "HEAD", "commit": "3f2a1c9…" },
      "reason": "debt",
      "added": [{ "file": "src/cli/run.ts", "type": "exports", "name": "runLegacy", "reason": "debt" }],
      "gone": [{ "file": "src/legacy/old.ts", "type": "files", "name": "src/legacy/old.ts", "reason": "debt" }]
    }

    "command": "raise",
    "raised": {
      "from": { "ref": "HEAD", "commit": "3f2a1c9…" },
      "reason": "debt",
      "added": [{ "option": "noUncheckedSideEffectImports", "reason": "debt" }],
      "gone": [{ "option": "skipLibCheck", "reason": "the lib types are not ours" }]
    }

## 7. Non-goals

- Committing, staging or formatting: `raise` writes the file, and the maintainer formats it as the project does and commits it. No `--commit`.
- `check` and `prune`: their behaviour, text and answers stay as they are; `prune` alone lowers, and a gone entry stays until it runs.
- A raise that passes CI: no marker, allow-list, label or trailer that `check` would trust. A raise is growth until it lands on the base.
- `init`, which still writes a baseline once; `raise` never creates a baseline or lists a new TypeScript configuration.
- Reading the tool's configuration to name the rule or option turned on: holdline still reads only the report (and Oxlint's `ignorePatterns`).
- Accepting a directive that names no rule: no entry can, so `raise` names it as `init` does.
- Pushing, fetching, opening a pull request, or overriding a required check: landing the raise on the base stays the maintainer's.
- A package script, CI step or phax before-gate step that runs `raise`: the baselines stay protected paths that a phax run only prunes.
- A change to the baseline formats: `oxlint-baseline`, `knip-baseline` and `tsconfig-baseline` keep their shape and stamp.

## 8. Acceptance criteria

### Oxlint: what is past is accepted, every reason kept

Given a repository whose `oxlint-baseline.json` committed at `HEAD` holds `src/a.ts no-console line` count 1 with the reason `CLI output`, the working copy equal to it, and a report that finds that rule and kind twice in `src/a.ts` and `eqeqeq` 3 times as diagnostics in `src/b.ts`, when the report is piped into `holdline oxlint raise`, then it exits 0; the file holds `src/a.ts no-console line` count 2 with the reason `CLI output` and `src/b.ts eqeqeq diagnostic` count 3 with the reason `debt`, every other entry unchanged; stdout's header reads `raised oxlint-baseline.json from HEAD (<short commit>): 1 added, 1 raised`, lists one row for each, and ends with the line saying to format the file and that `check --base` reports the raise as grown until it lands on the base, then `git commit -m 'chore(oxlint): raise oxlint-baseline.json, 1 added, 1 raised' -- oxlint-baseline.json`. (refs §5.1, §5.2, §5.5, §5.9, §5.10, §5.11, §5.18, §5.19, §5.15)

### A directive's own reason is kept, as init keeps it

Given HEAD's Oxlint baseline with no entry for `src/c.ts no-console line`, and `src/c.ts` holding `// oxlint-disable-next-line no-console -- prints the usage`, when `holdline oxlint raise` runs without `--reason`, then the added entry's reason is `prints the usage`. (refs §5.11)

### Knip: new findings added, every entry kept

Given `knip-baseline.json` at `HEAD` with an entry `src/a.ts exports parseLegacy` whose reason is `plugin loader`, and reports that add `src/b.ts exports runLegacy`, when `holdline knip raise --report reports/knip-default.json --report -` runs, then it exits 0; the file holds both entries, `parseLegacy` with `plugin loader` and `runLegacy` with `debt`, the text lists `runLegacy` as new, and its last line is `git commit -m 'chore(knip): raise knip-baseline.json, 1 added' -- knip-baseline.json`. (refs §5.1, §5.9, §5.10, §5.18, §5.19)

### The printed command commits the raised baseline alone

Given a repository with another change already staged, and a raise with entries to add, when `raise` runs and the `git commit` line it printed is run as copied, then the new commit holds the baseline file alone, its message is the one line `chore(<tool>): raise <file>, N added[, M raised]` with `<tool>` the raised tool's name and no body, the other change is still staged, and the text printed no `git add` and no push. (refs §5.19)

### TypeScript: one configuration raised, the others untouched

Given `tsconfig-baseline.json` at `HEAD` listing `tsconfig.json` and `tsconfig.test.json`, and a piped `tsconfig.json` that sets one option of the set looser than its entries accept, when `holdline tsconfig raise` runs, then it exits 0; the file holds a new `tsconfig.json` entry for that option with the reason `debt`, the `configs` list and every `tsconfig.test.json` entry are unchanged, and the text ends with `git commit -m 'chore(tsconfig): raise tsconfig-baseline.json, 1 added' -- tsconfig-baseline.json`. (refs §5.1, §5.9, §5.10, §5.19)

### An unlisted configuration is init's

Given `tsconfig-baseline.json` at `HEAD` that does not list `tsconfig.e2e.json`, when `holdline tsconfig raise --project tsconfig.e2e.json` runs, then it exits 2, names `holdline tsconfig init`, and the file is unchanged. (refs §5.8)

### --reason names every added entry, and only them

Given the setup of `ac-oxlint-raise`, when `holdline oxlint raise --reason "Turned on in December"` runs, then `src/b.ts eqeqeq diagnostic` carries `Turned on in December`, and `src/a.ts no-console line` still carries `CLI output`. (refs §5.12)

### An empty --reason is refused

Given any tool and a report with findings past the baseline, when `raise` runs with `--reason "  "`, then it exits 64 and the baseline file is byte for byte as before. (refs §5.13)

### An entry gone is kept and named

Given HEAD's Oxlint baseline with `src/legacy/old.ts unicorn/no-process-exit line` count 1 and a report in which that file has none, plus one finding past the baseline, when `holdline oxlint raise` runs, then it exits 0; the entry is in the written file with its count and reason; the warning lists `src/legacy/old.ts  unicorn/no-process-exit  line  1 → 0` after the raised rows; under `--json`, it is in `raised.gone`. (refs §5.14, §5.10, §5.15)

### Nothing past, nothing raised

Given a report with nothing past HEAD's baseline, one gone entry, and the working copy equal to HEAD's, when `raise` runs for any tool, then it exits 0, says nothing was raised, still lists the gone entry, prints no closing line and no `git commit` command, and the file is byte for byte as before. (refs §5.17, §5.14, §5.4)

### An uncommitted edit is refused

Given a working copy baseline with an entry whose reason was edited and not committed, then one deleted, then one that does not parse, when `raise` runs for that tool in each, then each exits 2 with the reason `baseline-modified` on stderr, and the working copy is as before (the file still absent where it was deleted). (refs §5.3)

### A raise run again keeps the project's formatting

Given a working copy baseline that `raise` wrote, then reformatted by the project's formatter, and not committed, when the same `raise` runs again on the same report, then it is not refused, exits 0, prints the same rows as the first run, and the file is byte for byte as the formatter left it. (refs §5.3, §5.4, §5.2)

### No git, no HEAD baseline: no raise

Given a folder in no work tree, then a repository whose `HEAD` holds no baseline, then one whose HEAD's baseline has two entries for one key, when `raise` runs in each, then each exits 2, with `no-git`, `no-baseline` (naming `init`) and `duplicate-entries` respectively, and no file is written. (refs §5.6)

### A report prune refuses, raise refuses

Given an empty stdin, then an Oxlint report covering fewer files than git lists, then a Knip report carrying a configuration hint, when each is piped into its tool's `raise`, then each exits 2 with the reason `prune` gives for it, and the baseline is unchanged. (refs §5.7)

### A directive that names no rule

Given a finding past the baseline and a file holding `// oxlint-disable-next-line` with no rule, when `holdline oxlint raise` runs, then it exits 1, names the directive's file and line, and the file holds the added entry. (refs §5.16, §5.15)

### Only the baseline file changes

Given a repository with a branch checked out, a modified `.oxlintrc.json`, and a raise with entries to add, when `holdline oxlint raise` runs, then `HEAD` and every ref are unchanged, `git diff --cached` is empty, and `git status` shows only `oxlint-baseline.json` changed beside `.oxlintrc.json`. (refs §5.20, §5.5)

### The answers carry the raise at 0.2.0

Given a raise with an added, a raised and a gone Oxlint entry, and a Knip and a TypeScript raise with one added and one gone entry each, when each `raise --json` runs, then stdout holds one answer of the tool's format whose `$schema` names stamp 0.2.0, with `command` `raise` and `raised` holding `from` (ref `HEAD` and its full commit), `reason`, `added`, `gone`, and for Oxlint `raised`; each validates against its published 0.2.0 JSON Schema, and a 0.1.0 answer upgrades to 0.2.0. (refs §5.21)

### A raise is growth until the base holds it

Given a branch whose last commit holds a raise that added one Oxlint entry, and `origin/main` at the commit before it, when `holdline oxlint check --base origin/main` runs, then it exits 1 and lists the added entry as grown, new; nothing the raise wrote changes that verdict. (refs §5.22)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-next — What does the text tell the maintainer to do after a raise that changed the file?

- next-line — One closing line, the same for the three tools: the file is written and not committed; format it as the project does, commit it, and land it on the base; `check --base` reports it as grown until then — abandons: A terse output: every raise ends with a line the maintainer learns once and then reads again on every run.
- no-next — Header, rows and warning only; the docs page says what follows — abandons: Saying that the raise is red against the base where it happens: a maintainer who opens a pull request with it learns from a red CI, not from holdline.
- next-commands — A closing block that prints the commands to run (`git add <file>`, `git commit -m …`, `git push origin main`) — abandons: Not guessing the project's workflow: holdline does not know the formatter, the base branch or whether the maintainer pushes or overrides, so the commands it prints are wrong for many projects.

Recommendation: next-line — Dropping `--commit` makes the steps after a raise the maintainer's, and the one surprising fact, that the raise is red against the base until it lands there, belongs where the raise happens. One line says it without guessing the project's commands. The line is printed only when the file differs from HEAD's, so a rerun with nothing to do stays quiet.

Decision: next-commands — by operator (Rémy Loubradou), 2026-12-11
Why: The maintainer's variant: when the file differs from HEAD's, the text ends with one line (format the file as the project does; check --base reports the raise as grown until it lands on the base), then the one git command that commits the raised baseline alone, ready to copy: git commit -m '<subject>' -- <file>, the subject being 'raise <file>: N added[, M raised]', shell-quoted. No git add, no push: the pathspec commits that file alone whatever else is staged, and holdline does not guess how the maintainer lands it. Advocate: The strongest case for next-line: it says what remains to do without printing any command, so nothing holdline prints can be wrong for a project's workflow, or be copied before the file is formatted. Principles: S2, S10. Reversibility: cheap. Revised: requirements, surface, acceptanceCriteria, planningNote, docsPage.

### q-stream — Which stream carries the warning for gone entries?

- stdout — stdout, with the header and the rows, as `check` prints its failing sections — abandons: Seeing the warning when stdout is redirected: a maintainer who sends the output to a file does not see the gone entries on the terminal.
- stderr — stderr, apart from the raised rows — abandons: The rule that stderr holds only a refusal: a run that wrote prints on two streams, which can interleave, and a refused run can no longer be told from a successful one by an empty stdout.

Recommendation: stdout — Today's commands put every verdict line on stdout and only a refusal's sentence on stderr, and that is how a caller tells a refused run from one that wrote. The warning is part of the raise's verdict. `--json` carries it in `raised.gone` for a script.

Decision: stdout — by operator (Rémy Loubradou), 2026-12-11
Why: The warning is part of the raise's verdict; stderr stays the refusal's. Advocate: The strongest case for stderr: a warning stays on the terminal even when the raised rows are redirected to a file, so the gone entries are not missed. Principles: S1, C1. Reversibility: cheap. Revised: none.

### q-above — Does the warning also name an Oxlint entry the code still has but below its count (above, not gone)?

- gone-only — Only entries found 0 times; an entry above but not 0 is kept as it is and not named — abandons: A complete list of what the next `check` reports as above: an entry lowered by an ordinary fix is not named by the raise, although `check` already named it before the raise.
- above-too — Every entry above what the code has, those at 0 marked gone — abandons: A warning that means 'a rule renamed or turned off?': counts lowered by ordinary fixes would fill it, and the few entries a rule change emptied would be lost among them.

Recommendation: gone-only — The warning exists to show the trace a rule change leaves, an entry that is now empty. An entry still found, but fewer times, was already above before the raise and is `prune`'s ordinary work. Naming it would dilute the one signal the brief asks for.

Decision: gone-only — by operator (Rémy Loubradou), 2026-12-11
Why: The warning is the trace of a rule renamed or turned off. Advocate: The strongest case for above-too: the maintainer would see in one place everything the next `check` will report as above, before committing the raise. Principles: S1, S5. Reversibility: cheap. Revised: none.

### q-nothing-header — What does the header say when nothing is past HEAD's baseline?

- nothing-line — Its own line, `✓ nothing past <file> at HEAD (<short commit>): nothing raised`, with no closing line — abandons: One header shape for every raise: the text has two header forms to keep in step across the three tools.
- zero-counts — The same header with zero counts, `✓ raised <file> from HEAD (…): 0 added` — abandons: Saying plainly that nothing was accepted: a header that starts 'raised' reads as a change even when the file is as committed.

Recommendation: nothing-line — A raise with nothing to add is the common case of running it to look, for example after renaming a rule. A header that says 'raised' when nothing was raised misleads, and a second header form is a small cost.

Decision: nothing-line — by operator (Rémy Loubradou), 2026-12-11
Why: A header that says raised when nothing was raised misleads. Advocate: The strongest case for zero-counts: one header shape for every raise, with a single form to keep in step across the three tools. Principles: S1, S10. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The brief's six settled points and its five decisions from the first spec: one `raise` per tool reading the report as `check` and `prune` do; it only adds; it warns on gone entries without removing them; it commits nothing; a raise stays red against the base with no marker; it changes nothing about who can raise; it starts from `HEAD` and refuses `baseline-modified`; added entries take `init`'s reason, `--reason` gives one to every added entry; it exits 0 with the warning; the answers carry `raised` at 0.2.0; one run and one pull request for the three tools.
- `raise` takes no `--base`: it always starts from `HEAD`. `check`, `prune` and `init` are unchanged.
- The working copy is compared by entries, counts and reasons, never by bytes. A file whose entries already equal the raised baseline is left untouched, so formatting the project applied survives a rerun. An absent or unparsable working-copy file is `baseline-modified`.
- For Oxlint, an entry whose count is above what the code has but not 0 is kept as it is and is neither raised nor gone (q-above's recommendation): `check` reports it as above, and `prune` lowers it.
- An entry with no reason, and the TypeScript `configs` list, are left as HEAD holds them: `check` reports the former, and `init` owns the latter.
- When the file differs from HEAD's, the text ends with one line, then `git commit -m '<subject>' -- <file>` ready to copy. The subject is a one-line, shell-quoted Conventional Commits subject, `chore(<tool>): raise <file>, N added[, M raised]` with `<tool>` being `oxlint`, `knip` or `tsconfig`, and there is no body. The pathspec commits that file alone whatever else is staged. holdline prints no `git add` and no push, does not run the command, and does not guess how the maintainer lands the raise.
- The Conventional Commits subject comes from the maintainer's amendment of 2026-12-11. The q-next verdict, left as recorded, spells the earlier subject `raise <file>: N added[, M raised]`; r-next's subject supersedes it.

Left open:

- The spelling of the header, rows, warning heading and closing line (indicative in Surface). The shape is the same for the three tools (r-text, r-next), and the form of the `git commit` command and its subject is fixed by r-next.
- The name of the new refusal reason `baseline-modified` in each answer's closed list at 0.2.0, and whether `no-baseline` reuses an existing reason.
- Whether an answer for a raise that left the file untouched says so (for example a `written: false`), or the reader compares `added` and `raised` with empty.

Constraints:

- Adding what is past to a baseline is shared by the three tools, as `prune`'s lowering is, and is pure. git is reached only from the adapters, and only to read: `raise` adds no write through git.
- Refusals keep `prune`'s order (the call, the report, git and HEAD's baseline, the unlisted configuration, then the working copy), and none writes a file.
- The answers change through the release cycle: new modules under `src/contracts/frozen/{check-answer,knip-answer,tsconfig-answer}/v0.2.0.ts` with their upgrades from 0.1.0; the released 0.1.0 modules are never edited; `pnpm gen:json-schemas`. The baseline formats do not change.
- No `as`, `!`, `any` or disable comment. HEAD's baseline and the working copy's are decoded with the same parse as any baseline.
- Protected paths (the tsconfigs, the tools' configurations, `phax.json`, `.github/`, the boundaries, the `*-baseline.json`) are the maintainer's. This change edits none of them and adds no wiring or package script that runs `raise`.
- One run and one pull request carry the three tools, naming the departure from 'one tool per pull request' as `shrink-against-base` did.
- Regenerate `holdline.usage.kdl` and `docs/cli/reference.md`. Update `docs/oxlint.md`, `docs/knip.md` and `docs/tsconfig.md` ('Accept an exception', the exit codes, `--json`, and the 'What holdline does not do' line 'It does not raise a baseline', which becomes false), `docs/against-the-base.md` ('Raising a baseline') and `docs/formats.md`. Tick the ROADMAP item.

## 11. Docs page

Page: docs/against-the-base.md, section 'Raising a baseline', linked from 'Accept an exception' in docs/oxlint.md, docs/knip.md and docs/tsconfig.md

Reader: The maintainer who has just turned a rule on, made a Knip mode stricter or upgraded holdline to a stricter set, and sees hundreds of findings past the baseline.

Example: $ { oxlint --type-aware -f json . || true; } | holdline oxlint raise
✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `debt`
  src/cli/run.ts     no-console                    line        0 → 1, new
  src/core/io.ts     unicorn/prefer-node-protocol  diagnostic  0 → 4, new
  src/core/parse.ts  typescript/no-explicit-any    diagnostic  2 → 3
! no longer found, kept: a rule renamed or turned off? `prune` drops them once the raise is on the base
  src/legacy/old.ts  unicorn/no-process-exit       line        1 → 0
→ format oxlint-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base
  git commit -m 'chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised' -- oxlint-baseline.json
$ pnpm exec oxfmt oxlint-baseline.json
$ git commit -m 'chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised' -- oxlint-baseline.json
$ git push origin main   # the raise lands on the base; until then, check --base origin/main reports it as grown

## 12. Decision log

- 2026-12-11 q-next decided next-commands — operator (Rémy Loubradou) — revised 5 sections
- 2026-12-11 q-stream decided stdout — operator (Rémy Loubradou)
- 2026-12-11 q-above decided gone-only — operator (Rémy Loubradou)
- 2026-12-11 q-nothing-header decided nothing-line — operator (Rémy Loubradou)
