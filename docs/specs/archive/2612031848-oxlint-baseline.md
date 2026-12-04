---
status: Completed
date: 2026-12-03
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-04
  baseline: c5b02ef
---
# The Oxlint baseline: holdline oxlint check, prune and init

## 1. Context

holdline has its command line (the copy of phax's command library: `--version`, `--help`, `--json-schema`, `--usage`, refused calls 64, defects 70) and its stamped-formats mechanism (`holdline/schemas`, stamps, the history lock, the JSON Schemas under `json/`), with no command and no format registered yet. The `core` scope is empty.

phax holds its own lint this way since November 2026 (at phax `a5bbcf4`): a pure module (`scripts/lintBaseline.ts`) reads the disable directives from the comments (`oxlint-disable…` and `eslint-disable…`, kind `line` or `file`, a reason after ` -- `) and the diagnostics from Oxlint's report (kind `diagnostic`), counts each per file and rule, never by line, and compares the counts with `lint-baseline.json`; a runner (`scripts/lint-baseline.ts`) spawns Oxlint itself, exits 0 when nothing is past, 1 when something is, 2 when there is no report or a mismatch, and checks that Oxlint's `number_of_files` equals the files it reads the directives of (git's tracked and untracked files, with a linted extension, outside Oxlint's `ignorePatterns`). Its tests are `tests/unit/lintBaseline.test.ts`. phax's sources were not readable in this session; this spec relies on the brief's description of them.

Oxlint's JSON report (`oxlint -f json`) is an object with a `diagnostics` array (each with its `filename`, its rule as `code`, e.g. `eslint(no-console)`, its `severity`, its message and its spans) and `number_of_files`, a count. It carries no list of the files it linted.

The formats-and-stamps spec decided the baseline's name and place (`oxlint-baseline.json`, at the root), its `$schema` and `$comment`, and left each format's fields and the mapping of parse failures to exit codes to the adapters.

Ground read:

- `docs/briefs/oxlint-baseline.md` — The brief: Oxlint's report on stdin, the directives of the linted files, an entry per file, rule and kind with a count and a reason; exit 0, 1, 2; the file-count guard; `check`, `prune`, `init`; phax's tests pass on the port. Leaves open the listed files, `prune` from a pipe, the accepted Oxlint versions, and an exception to the whole repository.
- `docs/briefs/baseline-an-agent-cannot-grow.md` — The product brief: a pipe, never a wrapper; a reason per entry; the disable comments count; the file only shrinks, `prune` removes or lowers, `init` writes once, nothing else writes it.
- `docs/specs/archive/2612031412-formats-and-stamps.md` — The stamped-formats mechanism this spec adds its first real formats to: `oxlint-baseline` and `check-answer` (written, stamped 0.1.0), `oxlint-report` (read, unstamped); the baseline at the root as `oxlint-baseline.json`; a `$comment` as second key, any text read; each adapter maps the parse failure kinds to its exit codes.
- `docs/specs/archive/2612031059-command-contracts.md` — The command library the commands are declared on: text by default, `--json` on request, 64 for a refused call, 70 for a defect, the usage spec and the reference generated and held fresh.
- `docs/formats.md` — The formats page: no format yet; reports are read against a schema naming the tool versions accepted, and a moved field gives `invalid` with its path.
- `docs/briefs/knip-baseline.md` — The next adapter shares the commands, the exit codes and the entry's reason, file and order: what this spec settles for them becomes the shared shape.
- `docs/briefs/shrink-against-base.md` — The check against the git base, out of scope here; it compares entries by count and reason, which this spec's entry shape must support.
- `docs/briefs/strictest-tsconfig.md` — Comes after this spec because this spec brings the baseline's core (entries, reasons, prune).
- `ROADMAP.md` — `oxlint-baseline` adds the first real format, so `package.json` gains its `./json/*` export now (deferred from the formats-and-stamps review).
- `src/contracts/holdline.ts` — holdline's formats: none registered yet; each adapter adds its own.
- `src/cli/main.ts` — The program with no command yet; exits 64 and 70.
- `steme.package.json` — The scopes: `core` cut in one module per tool beside a shared one, `adapters` for side effects, `contracts` for the formats.
- `.oxlintrc.json` — holdline's own Oxlint configuration: `overrides` and `ignorePatterns` are what change the set of files Oxlint lints.
- `package.json` — `exports` has only `./schemas`; runtime dependencies `commander` and `effect`; Oxlint ^1.93 as a dev dependency.

## 2. Problem

holdline has no command: a project cannot yet hold its Oxlint findings in it. An agent that meets a lint error today can add `// oxlint-disable-next-line` above it, and the gate passes with nothing telling the maintainer that an exception came in. phax closes that door for itself only, with a script that spawns Oxlint with phax's flags and reads phax's layout.

Taking that logic out of phax changes how it gets its input: the report comes from a pipe, produced by whatever flags the user gave Oxlint. A pipe can carry nothing, garbage, a report from a different tool or from an Oxlint release that moved a field, or a report of part of the project. Read naively, each of these looks like 'zero findings', and a `prune` run on it would empty a baseline the rest of the project still needs. The port has to refuse each of them as loudly as phax refuses a failed spawn.

## 3. Product goal

A project pipes Oxlint's JSON report into `holdline oxlint check` and gets, for every file and rule, the diagnostics and the disable directives its code has, compared with the exceptions its committed baseline accepts, each with its reason: anything past the baseline, any entry the code no longer reaches, any entry without a reason and any directive that names no rule fails the check. `prune` rewrites the baseline from the one committed at a base, lowered by what the code no longer reaches, `init` writes it once, and nothing else writes it. A report holdline cannot trust is refused, never read as zero findings.

> An exception stands only because an entry with its reason accepts it, and nothing holdline is given can make the baseline grow.

## 4. Terminology

- **Report** — Oxlint's JSON report (`oxlint -f json`), piped on stdin. holdline reads its diagnostics' file and rule and its `number_of_files`, and ignores every other field.
- **Baseline** — `oxlint-baseline.json`, committed at the root of the project: the Oxlint exceptions the project accepts, as entries.
- **Base** — The commit whose committed `oxlint-baseline.json` `prune` starts from: `HEAD` by default, or the commit named by `--base <ref>`. The working copy of the file is never the base.
- **Entry** — One accepted exception in the baseline: a file, a rule, a kind, a count and a reason. There is at most one entry per file, rule and kind.
- **Kind** — `diagnostic` (a finding in the report), `line` (a directive that turns a rule off for one line: `…-disable-next-line`, `…-disable-line`) or `file` (a directive that turns a rule off from where it stands: `…-disable`).
- **Directive** — A comment in the code that starts with `oxlint-disable` or `eslint-disable`, names the rules it turns off, and may carry its own reason after ` -- `.
- **Ruleless directive** — A directive that names no rule, and so turns every rule off. Never accepted by any entry.
- **Found count** — For a file, a rule and a kind: the number of diagnostics in the report, or of directives in the code naming that rule. Never tied to a line.
- **Past** — A found count above its entry's count, a missing entry counting as 0.
- **Stale entry** — An entry whose count is above the found count: the code no longer has what it accepts.
- **Reason** — `debt`, to be paid by a clean-up, or a sentence saying why the exception stays.
- **Listed files** — The files holdline reads the directives of; their number must equal the report's `number_of_files`.

## 5. Functional requirements

### 5.1 The report comes from stdin

The system shall read Oxlint's report from stdin for `holdline oxlint check`, `prune` and `init`, and shall never run Oxlint.

### 5.2 No report, no verdict

IF stdin is a terminal, is empty, is not JSON, or is JSON that is not an Oxlint report THEN the system SHALL exit 2, naming which, and write no file.

### 5.3 A field that moved is named

IF a field the report schema reads is missing from the report or holds another type THEN the system SHALL exit 2, naming the field's path and the Oxlint versions the report schema accepts.

### 5.4 Same files or nothing

IF the report's `number_of_files` differs from the number of listed files THEN the system SHALL exit 2, naming both numbers, and write no file.

### 5.5 The listed files

The system shall list the files git tracks and the untracked files git does not ignore, with an extension Oxlint lints, outside the `ignorePatterns` of the Oxlint configuration at the root.

### 5.6 Directives counted per file, rule and kind

The system shall count, in each listed file, every `oxlint-disable…` and `eslint-disable…` directive once per rule it names, under kind `line` or `file`, never by line.

### 5.7 Diagnostics counted per file and rule

The system shall count every diagnostic of the report, whatever its severity, per file and rule under kind `diagnostic`, never by line.

### 5.8 Past the baseline fails

WHEN a found count is past its entry THE system SHALL make `check` exit 1, naming the file, the rule, the kind, the entry's count and the found count.

### 5.9 A stale entry fails

WHEN an entry is stale THE system SHALL make `check` exit 1, naming the entry, its count, the found count and `holdline oxlint prune`.

### 5.10 An entry without a reason fails

IF an entry's reason is empty or only whitespace THEN `check` SHALL exit 1, naming the entry.

### 5.11 A ruleless directive fails

IF a listed file holds a ruleless directive THEN `check` and `init` SHALL exit 1, naming the file and the line, whatever the baseline holds.

### 5.12 Every failure in one answer

The system shall report every past count, stale entry, entry without a reason and ruleless directive of a `check` run in one answer, not the first one only.

### 5.13 Nothing past passes

WHEN no count is past, no entry is stale or without a reason, and no directive is ruleless THE system SHALL make `check` exit 0.

### 5.14 check never writes

The `check` command shall never write a file.

### 5.15 prune starts from the base

WHEN `prune` runs THE system SHALL read the baseline committed at the base, `HEAD` unless `--base <ref>` names another commit, and never the working copy of the file.

### 5.16 prune lowers and drops

WHEN `prune` runs THE system SHALL lower each entry of the base's baseline that is stale to its found count, drop the entries lowered to 0, keep every reason, and add or raise no entry.

### 5.17 prune overwrites the file

WHEN `prune` has its result THE system SHALL overwrite the baseline file with it, whatever the file holds or whether it exists, so that an entry or an edit absent from the base is erased.

### 5.18 prune's exit

WHEN `prune` has written the baseline THE system SHALL exit 0, whether or not it lowered anything and whatever is past, without a reason or ruleless, and report none of these.

### 5.19 init writes the baseline once

WHEN `init` runs and no baseline exists THE system SHALL write one entry per file, rule and kind whose found count is above 0, with that count and the reason `debt`.

### 5.20 init refuses an existing baseline

IF `init` runs and the baseline exists THEN the system SHALL exit 2, naming `holdline oxlint prune`, and leave the baseline's bytes unchanged.

### 5.21 No baseline to compare with

IF `check` finds no baseline file, or `prune` finds no baseline committed at the base or cannot resolve the base, THEN the system SHALL exit 2, naming what is missing and `holdline oxlint init`, and write no file.

### 5.22 A baseline that does not parse

IF the baseline that `check` reads from the file, or `prune` reads from the base, fails to parse as `oxlint-baseline` THEN the system SHALL exit 2, naming the failure's kind and message, and write no file.

### 5.23 One entry per file, rule and kind

IF the baseline read holds two entries with the same file, rule and kind THEN the system SHALL exit 2, naming them, and write no file.

### 5.24 The baseline as written

The system shall write the baseline in the current shape of `oxlint-baseline`, with its `$schema` and `$comment` first and its entries ordered by file, rule and kind.

### 5.25 The answer under --json

WHERE `--json` is given THE system SHALL answer `check`, `prune` and `init` with one `check-answer` document on stdout, with the exit code it gives without `--json`.

### 5.26 phax's tests on the port

The comparison, the prune and the initial baseline shall pass phax's `lintBaseline` tests, adapted only where the input moves from a spawned process to stdin.

### 5.27 The formats in the door

The system shall expose `oxlint-baseline` and `check-answer` as written formats and `oxlint-report` as a read format through `holdline/schemas`, each with its JSON Schema under `json/`, reachable as `holdline/json/<format>.schema.json`.

## 6. Surface

### cli: holdline oxlint check — normative

Summary: Piping Oxlint's JSON report into `holdline oxlint check` fails the build on any exception the baseline does not accept, and on any entry the code no longer needs.

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check
    ✓ oxlint: nothing past the baseline (42 entries, 30 debt)
    $? = 0

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check
    ✗ past the baseline
      src/cli/run.ts      eslint/no-console           line        0 → 1
      src/core/parse.ts   typescript/no-explicit-any  diagnostic  2 → 3
    ✗ above what the code has — run `holdline oxlint prune`
      src/legacy/old.ts   unicorn/no-process-exit     line        2 → 1
    ✗ without a reason
      src/core/io.ts      eslint/no-await-in-loop     diagnostic
    ✗ a directive that names no rule
      src/adapters/git.ts:14  // oxlint-disable-next-line
    $? = 1

    $ printf '' | holdline oxlint check
    ✗ no Oxlint report on stdin: pipe `oxlint -f json .` into `holdline oxlint check`
    $? = 2

    $ { oxlint -f json src || true; } | holdline oxlint check
    ✗ Oxlint linted 118 files; holdline reads the directives of 164. Lint the whole project (`oxlint -f json .`).
    $? = 2

    # `|| true`: under `pipefail` (GitHub Actions' `shell: bash`), Oxlint's own exit 1 would fail
    # the pipeline even when the baseline accepts everything. holdline judges; a crashed Oxlint
    # gives no valid report, which holdline refuses with 2.

### cli: holdline oxlint prune — normative

Summary: After fixing code, `holdline oxlint prune` rewrites the baseline from the committed one, lowering or dropping what the code no longer reaches and erasing anything added since.

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint prune
    ✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 1 dropped
      src/legacy/old.ts   unicorn/no-process-exit     line        2 → 1
      src/core/parse.ts   typescript/no-explicit-any  diagnostic  1 → 0, dropped
    $? = 0

    # start from another commit's baseline
    $ { oxlint -f json . || true; } | holdline oxlint prune --base origin/main
    ✓ pruned oxlint-baseline.json from origin/main: 0 lowered, 0 dropped
    $? = 0

    $ printf '' | holdline oxlint prune
    ✗ no Oxlint report on stdin: pipe `oxlint -f json .` into `holdline oxlint prune`
    $? = 2

### cli: holdline oxlint init — normative

Summary: A project adopting holdline writes its baseline once with `holdline oxlint init`, every exception it has today recorded as `debt`.

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint init
    ✓ wrote oxlint-baseline.json: 42 entries, each with the reason `debt`
    $? = 0

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint init
    ✗ oxlint-baseline.json exists; `init` writes it once. Run `holdline oxlint prune` to lower it.
    $? = 2

### file: oxlint-baseline.json — normative

Summary: The committed baseline lists each accepted Oxlint exception by file, rule and kind, with how many the code may have and why.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json",
      "$comment": "Written by holdline: the Oxlint findings and disable directives this repository accepts, each with its reason. Fix the code and run `holdline oxlint prune` to remove an entry; only the maintainer adds one, by hand, with its reason.",
      "entries": [
        { "file": "src/core/parse.ts", "rule": "typescript/no-explicit-any", "kind": "diagnostic", "count": 2, "reason": "debt" },
        { "file": "src/legacy/old.ts", "rule": "unicorn/no-process-exit", "kind": "line", "count": 1, "reason": "The legacy entry point ends the process with its own code until it is removed." },
        { "file": "src/vendor/shim.ts", "rule": "typescript/ban-ts-comment", "kind": "file", "count": 1, "reason": "A vendored file, kept byte for byte with its upstream." }
      ]
    }

### cli: holdline oxlint check --json — indicative

Summary: A script or an agent reads the verdict as one stamped `check-answer` document listing every failure by file, rule and kind.

    $ { oxlint --type-aware -f json . || true; } | holdline oxlint check --json
    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/check-answer.schema.json",
      "tool": "oxlint",
      "command": "check",
      "ok": false,
      "past": [{ "file": "src/cli/run.ts", "rule": "eslint/no-console", "kind": "line", "baseline": 0, "found": 1 }],
      "stale": [{ "file": "src/legacy/old.ts", "rule": "unicorn/no-process-exit", "kind": "line", "baseline": 2, "found": 1 }],
      "unreasoned": [],
      "ruleless": [{ "file": "src/adapters/git.ts", "line": 14, "directive": "oxlint-disable-next-line" }]
    }
    $? = 1

### file: json/oxlint-report.schema.json — indicative

Summary: A user sees which Oxlint versions holdline reads the report of, and which report fields it relies on.

    $ jq .description json/oxlint-report.schema.json
    "Oxlint's JSON report (`-f json`), as Oxlint 1.93 to 1.96 write it. Read, never written; carries no stamp."

    # the fields read, in Oxlint's report
    {
      "diagnostics": [
        { "filename": "src/cli/run.ts", "code": "eslint(no-console)", "severity": "error", … }
      ],
      "number_of_files": 164,
      …
    }

### cli: holdline --help — indicative

Summary: `holdline --help` lists the three Oxlint commands.

before:

    Usage: holdline [options] [command]

    Holds a linter's accepted findings in a file that only shrinks.

    Options:
      -V, --version            output the version number
      …

after:

    Usage: holdline [options] [command]

    Holds a linter's accepted findings in a file that only shrinks.

    Options:
      -V, --version            output the version number
      …

    Commands:
      oxlint check   Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing
      oxlint prune   Rewrite oxlint-baseline.json from the base's, lowered to what the code has
      oxlint init    Write oxlint-baseline.json from Oxlint's report, once

### package: holdline — indicative

Summary: A dependent package can fetch holdline's JSON Schemas by import path, and installing holdline brings the parser it reads directives with.

before:

    "exports": { "./schemas": "./dist/contracts/index.js" },
    "dependencies": { "commander": "^15.1.0", "effect": "^4.1.6" }

after:

    "exports": {
      "./schemas": "./dist/contracts/index.js",
      "./json/*": "./json/*"
    },
    "dependencies": { "commander": "^15.1.0", "effect": "^4.1.6", "oxc-parser": "^…" }

## 7. Non-goals

- Running Oxlint, or choosing its flags: the user pipes the report; the documentation recommends `--type-aware --report-unused-disable-directives-severity=error -f json .`, wrapped as `{ … || true; }` so that holdline judges, not Oxlint's exit.
- Guarding Oxlint's configuration: holdline holds Oxlint's output against the baseline and does not read which rules the configuration turns on (only the root `ignorePatterns`, to list files), so a rule turned off makes its findings vanish and `prune` drops their entries. The configuration is held elsewhere: phax's protected paths today, a strictest Oxlint configuration check later.
- The check against the git base (`shrink-against-base`): `check` compares the baseline file with the code only; only `prune` reads the baseline at a base.
- Reading a gate request (phax's `base`): holdline takes the report on stdin and the base from `--base`.
- A command that adds or raises an entry (an `accept`): only the maintainer adds an entry, by hand, with its reason.
- Knip's baseline (`knip-baseline`) and any other tool's.
- Reading phax's `lint-baseline.json` or Oxlint's own baseline file (oxc #25093): the 'phax uses holdline' item, after the first release.
- A baseline at another path, or one baseline per package of a monorepo: one `oxlint-baseline.json` in the directory Oxlint ran in.
- Directives in files Oxlint lints whose comments are not JavaScript or TypeScript source (the script blocks of `.vue`, `.svelte`, `.astro`), unless phax's port already reads them.
- holdline holding its own lint through this command: the 'holdline holds itself' item.
- The README and its recommended flags (`npm-release`).

## 8. Acceptance criteria

### A baseline that matches passes and writes nothing

Given a fixture project whose baseline accepts exactly its diagnostics and directives, when its Oxlint report is piped into `holdline oxlint check`, then the exit is 0, stdout says nothing is past, and the baseline's bytes are unchanged. (refs §5.13, §5.14, §5.1)

### A new directive is past the baseline

Given a fixture project whose baseline has no entry for `src/a.ts`, `eslint/no-console`, `line`, and `src/a.ts` holding `// oxlint-disable-next-line no-console -- logged on purpose`, when `holdline oxlint check` reads the project's report, then the exit is 1 and the answer names `src/a.ts`, the rule, `line`, 0 and 1, and the baseline's bytes are unchanged. (refs §5.6, §5.8, §5.14)

### Every directive form counted, once per rule

Given a file holding `// eslint-disable-line no-console`, `/* oxlint-disable no-debugger, no-alert */` and `// oxlint-disable-next-line typescript/no-explicit-any`, when `holdline oxlint init` writes the baseline from its report, then the baseline holds `no-console` under `line`, `no-debugger` and `no-alert` each under `file` with count 1, and `typescript/no-explicit-any` under `line`. (refs §5.6, §5.19)

### Diagnostics counted per file and rule, never by line

Given an entry of count 2 for `src/core/parse.ts`, `typescript/no-explicit-any`, `diagnostic`, and a report with two such diagnostics on other lines than when the entry was written, one of them of severity `warning`, when `holdline oxlint check` reads it, then again with a third such diagnostic, then the first run exits 0, and the second exits 1 naming the file, the rule, `diagnostic`, 2 and 3. (refs §5.7, §5.8)

### An entry above the code fails and names prune

Given an entry of count 2 for `src/legacy/old.ts`, `unicorn/no-process-exit`, `line`, and one such directive left in the code, when `holdline oxlint check` runs, then the exit is 1 and the answer names the entry, 2, 1 and `holdline oxlint prune`. (refs §5.9)

### An entry without a reason fails

Given a baseline matching the code, one of whose entries has the reason `"  "`, when `holdline oxlint check` runs, then the exit is 1 and the answer names that entry as without a reason. (refs §5.10)

### A directive that names no rule fails, whatever the baseline

Given `src/adapters/git.ts` holding `// oxlint-disable-next-line` on line 14, with no rule, and a baseline otherwise matching, when `holdline oxlint check` and `holdline oxlint init` (on a project without a baseline) each run, then each exits 1 and names `src/adapters/git.ts` and line 14. (refs §5.11)

### Every failure in one answer

Given a project with one count past the baseline, one stale entry, one entry without a reason and one ruleless directive, when `holdline oxlint check --json` runs, then the exit is 1 and the one answer lists all four, each under its own heading. (refs §5.12, §5.25)

### No report is never zero findings

Given a project with a committed baseline, when `holdline oxlint check` and `holdline oxlint prune` each read empty stdin, `{oops`, `{"files":[]}` (Knip-like JSON), and run with stdin a terminal, then each exits 2, naming an empty input, text that is not JSON, JSON that is not an Oxlint report, or no pipe, and the baseline's bytes are unchanged. (refs §5.2, §5.1)

### A moved field is named

Given a recorded Oxlint report whose `number_of_files` is renamed `files_count`, and one whose first diagnostic's `filename` is a number, when each is piped into `holdline oxlint check`, then each exits 2, the message naming `number_of_files` or `diagnostics[0].filename` and the Oxlint versions the report schema accepts. (refs §5.3)

### A report of part of the project changes nothing

Given a fixture project with stale entries in `lib/` and a report of `oxlint -f json src`, when `holdline oxlint check`, `prune` and `init` (with and without a baseline) each read it, then each exits 2, naming the report's `number_of_files` and the number of listed files, and no file is written or changed. (refs §5.4)

### The listed files

Given a fixture git repository with a tracked `.ts` file, an untracked `.ts` file, a `.ts` file ignored by `.gitignore`, a `.ts` file under the root configuration's `ignorePatterns`, and a tracked `.md` file, each holding a directive, when `holdline oxlint init` reads a report whose `number_of_files` is 2, then it exits 0 and the baseline holds the directives of the tracked and the untracked `.ts` files only. (refs §5.5, §5.4)

### prune lowers, drops and keeps reasons

Given a baseline committed at `HEAD` with an entry of count 3 with a written reason whose code now has 1, and an entry of count 2 with the reason `debt` whose code now has 0, when `holdline oxlint prune` runs, then `holdline oxlint check`, then prune exits 0, the first entry has count 1 and its reason unchanged, the second is gone, and check exits 0. (refs §5.15, §5.16, §5.18)

### prune never grows the baseline and never reports

Given a committed stale entry, a count past the baseline for a file and rule it has no entry for, and a ruleless directive, when `holdline oxlint prune` runs, then the stale entry is lowered, no entry is added or raised, the exit is 0, and the answer reports neither the count past nor the ruleless directive. (refs §5.16, §5.18)

### prune erases what the base does not have

Given a working copy of `oxlint-baseline.json` that differs from `HEAD`'s by an entry added by hand, a raised count and an edited `$comment`, and then a working copy that is not JSON, and then none, when `holdline oxlint prune` runs on each, with nothing stale, then each exits 0 and the file holds `HEAD`'s entries, with the `$schema` and `$comment` holdline writes; the added entry and the raised count are gone. (refs §5.15, §5.17, §5.18, §5.24)

### prune starts from the named commit

Given a baseline at a branch `main` with a count of 3, a baseline at `HEAD` with a count of 2 for the same entry, and code that has 3, when `holdline oxlint prune --base main` runs, then `holdline oxlint prune`, then each exits 0; the first writes the count 3 and the second the count 2. (refs §5.15, §5.16)

### init writes the baseline once

Given a fixture project without a baseline, with diagnostics and directives in three files, when `holdline oxlint init` reads its report, then `holdline oxlint check` reads the same report, then init exits 0 and writes `oxlint-baseline.json` with `$schema` `https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json` first, `$comment` second, one entry per file, rule and kind ordered by file, rule and kind, each with its found count and the reason `debt`; and check exits 0. (refs §5.19, §5.24)

### init refuses an existing baseline

Given a project with a baseline, when `holdline oxlint init` runs, then the exit is 2, the message names `holdline oxlint prune`, and the baseline's bytes are unchanged. (refs §5.20)

### check and prune without a baseline

Given a project with no `oxlint-baseline.json` in its working copy or at `HEAD`, when `holdline oxlint check`, `holdline oxlint prune` and `holdline oxlint prune --base no-such-ref` each run, then each exits 2, naming what is missing and `holdline oxlint init`, and no file is written. (refs §5.21)

### A baseline holdline cannot read

Given a baseline stamped `https://unpkg.com/holdline@0.5.0/json/oxlint-baseline.schema.json`, one whose second entry's `count` is `"2"`, and one with two entries for the same file, rule and kind, each in the working copy and committed at `HEAD`, when `holdline oxlint check` and `holdline oxlint prune` run on each, then each exits 2 and writes nothing: the first naming `newer-release` and asking to upgrade holdline, the second naming `invalid` and `entries[1].count`, the third naming the duplicated file, rule and kind. (refs §5.22, §5.23)

### The same verdict as JSON

Given each of a passing, a failing and a refused run, when it runs with and without `--json`, then the exit codes are the same, and with `--json` stdout is one document whose first key is `$schema` with the value `https://unpkg.com/holdline@0.1.0/json/check-answer.schema.json`, which `parseDocument` reads. (refs §5.25)

### phax's tests pass on the port

Given phax's `tests/unit/lintBaseline.test.ts` at `a5bbcf4`, adapted only where its input moves from a spawned process to stdin, when `pnpm test` runs, then every one of its cases passes. (refs §5.26)

### The formats in the door

Given holdline built from source, when `formats` is read from `holdline/schemas` and `parseDocument` reads a baseline written by `init`, then `formats` lists `oxlint-baseline` and `check-answer` as written and `oxlint-report` as read, the read succeeds with format `oxlint-baseline` and stamp 0.1.0, `json/<format>.schema.json` exists for all three and is reachable as `holdline/json/<format>.schema.json`, and the formats-and-stamps criteria pass on them. (refs §5.27, §5.24)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-files — Which files does holdline list, to read their directives and to match the report's `number_of_files`? Oxlint's report carries a count, not a list, and this session found no Oxlint flag that prints the list.

- git-rule — phax's rule: git's tracked and untracked unignored files, with a linted extension, outside the root configuration's `ignorePatterns`; the count check catches any difference — abandons: projects whose Oxlint lints another set (nested configurations' `ignorePatterns`, `--ignore-path`, explicit paths): they get exit 2 with both counts and cannot use holdline until a later spec reads more of the configuration
- files-flag — The user gives the list (`--files-from <file|->`, e.g. from the same paths they give Oxlint), still checked against the count — abandons: the one-pipe call: every project writes and maintains a second command that must list exactly what Oxlint lints, the guess moved from holdline to the user
- read-config — holdline resolves Oxlint's configuration as Oxlint does: nested configurations, `overrides`, ignore files — abandons: following Oxlint's format, not its internals: holdline re-implements Oxlint's file walk and breaks whenever Oxlint changes it

Recommendation: git-rule — It is phax's rule, proved since November 2026, and the brief ports it unchanged; the count check makes any guess wrong loudly (exit 2, both counts) and never silently. A project it refuses is visible and can be served by a later option without changing this one.

Decision: git-rule — by operator (Rémy Loubradou), 2026-12-04
Why: It is phax's rule, proved since November 2026, and the brief ports it unchanged; the count check makes any guess wrong loudly (exit 2, both counts) and never silently. A project it refuses is visible and can be served by a later option without changing this one. Advocate: The strongest case for files-flag: the user knows what they gave Oxlint, so a list from them serves every layout without holdline guessing at a configuration. Principles: S1, C1. Reversibility: cheap. Revised: none.

### q-prune — Does `prune` write while something is still past the baseline, or only once nothing is past?

- prune-always — `prune` lowers what is stale whatever else the report holds, then exits 1 naming what is still past — abandons: the guarantee that a pruned baseline came from a run that passed: a change still red writes a lowered file
- prune-after-pass — `prune` writes nothing and exits 1 while any count is past or any directive is ruleless — abandons: lowering a fixed file while another is being worked on: an agent must clear every past count before the baseline may shrink

Recommendation: prune-always — Lowering never loosens the baseline, and the same-files check already stops a partial report from emptying it; a lower file from a red change only makes the next check stricter. Holding the shrink behind unrelated red findings delays the clean-up the tool exists to encourage.

Decision: other — by operator (Rémy Loubradou), 2026-12-04
Why: prune only shrinks, from a base, and never reports what is past. It reads the baseline as it is at a base (the file committed at HEAD by default, never the working copy; `--base <ref>` names another commit, which phax could pass from a gate request's `base` once holdline can take the report and the request from two places), subtracts what the report shows the code no longer reaches (an entry dropped, a count lowered), and overwrites the baseline file with the result, whatever the file's current state: an entry added by hand in the working copy, an agent's included, is erased. It exits 0 whether or not it lowered anything, and whatever is still past: reporting is check's job. Its one failure is a report it cannot trust (no report, one that does not decode, one that does not cover the same files): it writes nothing and exits 2, so an empty report can never empty the baseline. check keeps failing on a stale entry (5.9, an allowance above what the code has, which would let new findings in), and names `holdline oxlint prune`. Also carry into the spec: (1) under a shell with pipefail (GitHub Actions' `shell: bash`), oxlint's own exit 1 on errors fails the pipeline even when the baseline accepts everything; holdline judges, not oxlint, so the surface documents `{ oxlint -f json . || true; } | holdline oxlint check`, safe because a crashed oxlint gives holdline no valid report and holdline refuses it with 2; (2) a non-goal: holdline reads Oxlint's output and the baseline, never its configuration, so a rule turned off makes its findings vanish and prune drops their entries; the configuration is held elsewhere (phax's protected paths today, a strictest Oxlint configuration check later). Advocate: The strongest case for prune-always: one run both lowers the file and says what is still past, working on the file in front of the user without needing a commit to start from. Principles: S2, S4, C4. Reversibility: costly. Revised: productGoal, terminology, requirements, surface, nonGoals, acceptanceCriteria, planningNote, docsPage.

### q-versions — Which Oxlint versions does the report schema accept, and say it accepts?

- recorded — The versions whose reports are recorded as fixtures in holdline's tests, from the version in holdline's lockfile (1.93) to the latest at landing; widened as a fixture is recorded — abandons: a stated promise for an Oxlint released after holdline: its report is still read when its fields hold, but the schema does not name it until a fixture lands
- major — Oxlint 1.x as a whole — abandons: a range that is checked: a 1.x that moves a field is accepted by the description and refused by the parser
- lockfile-only — Only the version in holdline's lockfile — abandons: users on any other 1.x, told nothing about a report holdline reads the same

Recommendation: recorded — A version is named only when a recorded report proves it; a newer one is never refused for its number (the report carries none), only for a field that moved, which `invalid` names with its path.

Decision: recorded — by operator (Rémy Loubradou), 2026-12-04
Why: A version is named only when a recorded report proves it; a newer one is never refused for its number (the report carries none), only for a field that moved, which `invalid` names with its path. Advocate: The strongest case for major: users on any 1.x read one plain promise that needs no new fixture at each Oxlint release. Principles: S1, C3. Reversibility: cheap. Revised: none.

### q-repo-exception — How does a project accept a rule that is wrong for a whole kind of file (every test file, every script)?

- per-file — As phax: an entry per file (a directive per file with its reason, or a diagnostic entry), or the rule turned off for those files in Oxlint's own `overrides` — abandons: one line for a hundred files: a project that keeps the rule on carries a hundred directives and entries
- glob — A baseline entry whose `file` is a glob — abandons: per-file counting: a glob entry accepts any number of new findings in any new matching file, the door the baseline exists to close

Recommendation: per-file — A rule wrong for a kind of file is a configuration decision, and Oxlint's `overrides` already say it with a comment, as holdline's own configuration does; a glob in the baseline would let it grow without an edit.

Decision: per-file — by operator (Rémy Loubradou), 2026-12-04
Why: A rule wrong for a kind of file is a configuration decision, and Oxlint's `overrides` already say it with a comment, as holdline's own configuration does; a glob in the baseline would let it grow without an edit. Advocate: The strongest case for glob: one reviewed line with one reason is easier to read than a hundred identical entries. Principles: S1, C2. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The commands `holdline oxlint check`, `prune` and `init`, `prune`'s option `--base <ref>`, the file `oxlint-baseline.json` in the directory Oxlint ran in, and the exit codes 0, 1 and 2 (with the program's 64 and 70) are normative; the sentences of the text answers are indicative.
- The entry's keys `file`, `rule`, `kind`, `count`, `reason` and the kinds `diagnostic`, `line`, `file` are normative; the rule's spelling (`eslint/no-console` against the report's `eslint(no-console)`) follows phax's port.
- Every refusal of the report, the baseline or the file count writes no file.
- `prune` reads the baseline at the base, never the working copy, overwrites the file, exits 0 whatever is past, and reports nothing past; `check` alone judges. An empty or untrusted report writes nothing and exits 2.
- `prune` with no baseline at the base, an unresolvable base or an unreadable base baseline has nothing to start from: it exits 2 and writes nothing.
- This spec registers the first real formats: `oxlint-baseline` and `check-answer` (written, stamped 0.1.0) and `oxlint-report` (read). `check-answer`'s fields are indicative and shared with `knip-baseline`, which may add to them.
- `package.json` gains the `./json/*` export now (formats-and-stamps review, C3), and `oxc-parser` joins the runtime dependencies.
- Ported from phax's `scripts/lintBaseline.ts` and `scripts/lint-baseline.ts` at `a5bbcf4`, with phax's tests.

Left open:

- How the report's `filename` is normalised to the listed files' paths (relative, POSIX), as phax does.
- How the comparison is split between a shared baseline module and the Oxlint module of `core`, ready for `knip-baseline` and `strictest-tsconfig`.
- How the tests get Oxlint reports: recorded fixtures per accepted version, or Oxlint run in a fixture repository.
- The text answer's layout, and what `prune` and `init` add to `check-answer`.
- The roadmap's `prune-from-base` item overlaps `prune --base`: what remains of it is the maintainer's to settle.

Constraints:

- A report or a baseline that does not decode is a declared failure with exit 2, never the command library's 64 refusal for a stdin that does not decode.
- The comparison is pure; git (the base's baseline included), the file system, stdin and `oxc-parser` are reached from `adapters`. The boundaries are the maintainer's.
- No `as`, `!` or `any`: the report and the baseline are decoded with Effect Schema. The ported code answers to every rule of `.oxlintrc.json`; the command library's override does not extend to it.
- Where this spec and phax's tests disagree on a behaviour the brief ports unchanged (the reason `init` writes for a directive, a diagnostic's severity, the unused-directive diagnostics), phax's tests win and the plan names the difference for the maintainer. `prune`'s base, overwrite and exit are this spec's, not phax's.
- `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated; `docs/formats.md` lists the three formats.
- Knip in both modes and every other check pass with empty baselines.

## 11. Docs page

Page: docs/oxlint.md

Reader: A maintainer adding holdline to a project linted by Oxlint, and the agent working in it: how to write the baseline once, check it in CI, prune it after a clean-up, and accept an exception.

Example: { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint init
git add oxlint-baseline.json

# in CI, and before every commit
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check

# after fixing code: starts from the baseline committed at HEAD, so commit an entry added by hand first
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint prune

## 12. Decision log

- 2026-12-04 q-files decided git-rule — operator (Rémy Loubradou)
- 2026-12-04 q-prune decided other — operator (Rémy Loubradou) — revised 8 sections
- 2026-12-04 q-versions decided recorded — operator (Rémy Loubradou)
- 2026-12-04 q-repo-exception decided per-file — operator (Rémy Loubradou)
