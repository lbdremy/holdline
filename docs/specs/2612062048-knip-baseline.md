---
status: Draft
date: 2026-12-06
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
---
# The Knip baseline: holdline knip check, prune and init

## 1. Context

holdline holds two tools today. `holdline oxlint init|check|prune` reads Oxlint's JSON report on stdin and `holdline tsconfig init|check|prune` reads what `tsc --showConfig` prints; neither runs its tool. Each compares what it reads with a baseline committed at the root (`oxlint-baseline.json`, `tsconfig-baseline.json`), every entry with its reason (`debt` for what `init` writes), and exits 0 (nothing fails), 1 (something is past the baseline, an entry is no longer needed, or an entry has no reason), 2 (an input or a baseline it cannot trust or read; nothing is written), 64 (a refused call) or 70 (a defect). `check` lists every failure in one run, grouped, in aligned columns, and never writes; under `--json` it prints a stamped answer, `check-answer` for Oxlint and `tsconfig-answer` for TypeScript, which chose a format of its own. `prune` starts from the baseline committed at `--base <ref>` (default `HEAD`), capped by `HEAD`'s so that it never holds more than either, overwrites the file and exits 0 whatever is still past; `init` writes once and, when a baseline exists, refuses and names `prune`. Every file holdline writes or reads is a format behind `holdline/schemas` with its JSON Schema under `json/`. The documented invocation keeps the tool's exit out of the pipe: `{ oxlint … || true; } | holdline oxlint check`.

phax holds its dead code with Knip (at phax `a5bbcf4`; phax's sources were not readable in this session, and this spec relies on the brief's account of them). It runs Knip twice, in its default mode and with `--production --strict` (which leaves the tests out, so an export that only its own test uses shows up), and merges the two reports, counting each finding and each hint once. It then compares them with a baseline. A finding is named by its issue type, its file and its name, never its line; an enum's or a namespace's member is named `<parent>.<member>`; the order is by file, type and name, by code point. A finding outside the baseline, an entry no finding matches, an entry whose reason is blank after trimming, and any configuration hint fail. phax loads its own reporter into Knip, printing `{ findings: [{type, file, name}], hints: [{type, identifier}] }` and keeping only the reported issue types and the issues of severity `error`. It exists because Knip's own JSON reporter leaves the hints out.

Measured on Knip 6.48.0, holdline's pin: `knip --reporter json` prints one row per file with one array per issue type (`{"issues":[{"file":"src/b.ts","exports":[{"name":"unusedB","line":2,…}],…}]}`). It carries no configuration hint and no severity. Of Knip's built-in reporters, only the default text (`symbols`) and `github-actions` print hints. Knip exits 1 when it finds anything, and under `treatConfigHintsAsErrors` hints count too, so its exit cannot tell a hint from a finding. Knip loads a reporter by path or package specifier (`--reporter <specifier>`, repeatable, with `--output-file`). The reporter receives the issues (each with its severity and parent symbol), the issue types the run reports, the configuration hints and whether they are disabled, the working folder, and whether the run is `--production`. Knip files each issue under its file, relative to its working folder, and under a name: the symbol; `<parent>.<member>` for a member; the file's own path for an unused file; the package for a dependency or an unlisted one; the names joined by `|` for a duplicate export. There is at most one issue per type, file and name.

Ground read:

- `docs/briefs/knip-baseline.md` — The brief: one report on stdin or several with `--report <file>`, each finding once; a configuration hint fails; the commands and exit codes of Oxlint's; the entry's reason, file and order shared with Oxlint. Leaves open Knip's JSON or a reporter of holdline's, the name of a finding with no symbol, and the Knip versions accepted.
- `AGENTS.md` — holdline reads a tool's report and never runs the tool; no `as`, `!` or `any`; file suffixes by role; the checks and the boundaries are the maintainer's.
- `ROADMAP.md` — `knip-baseline` is the last adapter before holdline holds itself; `shrink-against-base` and `prune`'s report rework come after, and are out of scope here.
- `docs/specs/archive/2612031848-oxlint-baseline.md` — The pattern repeated: stdin, never the tool; exit 0, 1, 2 (64, 70); every failure in one answer; `check` never writes; `prune` from the base, overwriting, exit 0; `init` once; a report of part of the project refused (the file-count guard); the report versions accepted are the recorded ones (q-versions).
- `docs/specs/archive/2612041354-strictest-tsconfig.md` — The second adapter: it chose an answer format of its own (`tsconfig-answer`) rather than widening Oxlint-shaped `check-answer`, and refuses an input that is not the configuration named.
- `docs/oxlint.md` — How the Oxlint commands answer today: the text layout, `|| true` under `pipefail`, `prune --base` capped by `HEAD`'s baseline, the exit-2 list, the advice to pipe the same command into init, check and prune.
- `docs/tsconfig.md` — The same pattern for compiler options, and the order refusals are checked in.
- `docs/formats.md` — Every file holdline writes is stamped (`$schema`, a `$comment` for a baseline); a tool's own report is read unstamped against a schema naming the versions accepted; each format has its JSON Schema under `json/`.
- `src/core/baseline/index.ts` — The shared baseline facade: entries counted per file, rule and kind, compare, prune, `cappedBy`, `DEBT`, `isUnreasoned`; it already names Knip as a future user of the counted entries.
- `src/core/baseline/entries.logic.ts` — Entries keyed by file, rule and kind with a count, ordered by plain string comparison.
- `src/core/baseline/prune.logic.ts` — Prune lowers to the counts found, optionally capped by `HEAD`'s entries.
- `src/contracts/checkAnswer.ts` — `check-answer` is Oxlint's shape: `tool` the literal `oxlint`, counted items, `ruleless`, Oxlint's refusal reasons.
- `src/contracts/tsconfigAnswer.ts` — `tsconfig-answer`, a format of its own sharing `tool`, `command`, `ok`, `refused`, `stale`, `unreasoned`, `baseline`, `written`, `pruned`.
- `knip.json` — holdline's own Knip configuration, run in both modes with `treatConfigHintsAsErrors`; a protected path.
- `package.json` — `exports` holds `./schemas` and `./json/*`; Knip ^6.45.1 is a dev dependency, 6.48.0 in the lockfile.
- `node_modules/knip/dist/types/issues.d.ts` — Knip 6.48.0's reporter contract: a reporter receives `report` (the issue types reported), `issues` (per type, per file, per name, each with its `severity` `error`, `warn` or `off` and its `parentSymbol`), `configurationHints` (`type`, `identifier`, optional `filePath`, `workspaceName`), `isDisableConfigHints`, `isProduction`, `cwd` and a `write` function.
- `node_modules/knip/dist/IssueCollector.js` — Knip files each issue under its file relative to its working folder and a name: the symbol, `<parent>.<member>` for a member, the relative path itself for an unused file; one issue per type, file and name.
- `node_modules/knip/dist/graph/analyze.js` — A duplicate export is named by its names joined with `|`, a cycle by its files joined with ` → `, an unlisted dependency by its package.
- `node_modules/knip/dist/util/reporter.js` — Knip loads a reporter that is not built in by path or package specifier, and `--output-file` sends a reporter's `write` to a file.
- `node_modules/knip/dist/util/cli-arguments.js` — `--reporter` can be repeated; built-in reporters: symbols, compact, codeowners, cycles, json, codeclimate, markdown, disclosure, github-actions, sarif.

## 2. Problem

holdline cannot hold dead code yet. An agent that rewrites a function and leaves the old one exported gets past every gate except Knip's, and Knip's gate is all or nothing. A project that accepts any dead code either turns the issue type off or ignores the file in Knip's configuration. Nothing records why, and nothing fails when one more comes in. phax solves this for itself only, with a runner that spawns Knip with phax's own flags.

Taking that logic out of phax hits three problems. First, the input comes from the user's Knip runs, and the two modes give two reports, so holdline must read more than one report where Oxlint's commands read one stdin. Second, the brief settles that a configuration hint fails, and Knip's public JSON carries no hint, while Knip's exit cannot tell a hint from a finding. Third, a report can be untrusted or partial: nothing, garbage, the output of another reporter, a run restricted to some issue types (`--include exports`), or a run that does not report a type the baseline holds. Read naively, each of these looks like dead code removed, and a `prune` on it would erase entries the project still needs, with their reasons.

## 3. Product goal

A project runs Knip in each of its modes with holdline's reporter and gives the reports to `holdline knip check`, on stdin or with `--report`. In one answer it learns every finding its committed baseline does not hold, every entry no finding matches, every entry without a reason, and every configuration hint. `prune` drops the entries no finding matches, starting from the baseline committed at a base; `init` writes the baseline once; nothing else writes it. A report holdline cannot trust, one that does not cover what the baseline holds, or one from a Knip that is not reading the project as configured, is refused. It is never read as dead code removed.

> Dead code stays only because an entry holds it with its reason, and nothing holdline is given can make the baseline grow.

## 4. Terminology

- **Knip report** — A `knip-report` document: what holdline's reporter prints for one Knip run. It holds the run's findings, the issue types the run reported, and its configuration hints.
- **holdline's reporter** — The package export `holdline/knip-reporter`, which Knip loads with `--reporter holdline/knip-reporter` and calls with its results. It prints one Knip report and never runs Knip.
- **Mode** — One way of running Knip: the default (`knip`) or production (`knip --production --strict`). Each mode gives its own report.
- **Issue type** — Knip's name for a kind of finding, used verbatim: `files`, `dependencies`, `devDependencies`, `optionalPeerDependencies`, `unlisted`, `binaries`, `unresolved`, `exports`, `types`, `nsExports`, `nsTypes`, `enumMembers`, `namespaceMembers`, `duplicates`, and any other type Knip reports.
- **Finding** — One issue of severity `error` that Knip reports, named by its file, its issue type and its name, never by its line, column or position.
- **Name** — What Knip files an issue under within its file: a symbol; `<parent>.<member>` for an enum's or a namespace's member; the file's own path for an unused file; a package for a dependency or an unlisted one; a specifier for an unresolved import; a binary; or the names joined by `|` for a duplicate export.
- **Reported types** — The issue types a Knip run reports once its configuration, its rules and flags such as `--include`, `--exclude` or `--production` are applied. A type is reported by a set of reports when any of them reports it.
- **Configuration hint** — A hint Knip gives about its own configuration, such as an entry pattern that matches nothing, a redundant pattern, or an ignore no longer needed. It is named by its type and identifier, and it means Knip is not reading the project as configured.
- **Baseline** — `knip-baseline.json`, committed at the root of the folder Knip and holdline run in: the findings the project accepts, as entries.
- **Entry** — One accepted finding: a file, an issue type, a name and a reason. There is at most one entry per file, type and name, and an entry has no count.
- **Past** — A finding of the reports that no entry holds.
- **Stale entry** — An entry whose issue type the reports report and that no finding of the reports matches.
- **Reason** — `debt`, to be paid by removing the dead code, or a sentence saying why it stays.
- **Base** — The commit whose committed `knip-baseline.json` `prune` starts from: `HEAD` by default, or the commit named by `--base <ref>`. The working copy of the file is never the base.

## 5. Functional requirements

### 5.1 The reports come from stdin or --report

The system shall read the Knip reports of `holdline knip check`, `prune` and `init` from the files named by `--report <file>` when at least one is given, without reading stdin, and from stdin otherwise, and shall never run Knip.

### 5.2 No report, no verdict

IF stdin is a terminal, is empty, is not JSON, or is JSON that is not a Knip report THEN the system SHALL exit 2, naming which and the `knip --reporter holdline/knip-reporter` invocation, and write no file.

### 5.3 One unreadable report refuses the run

IF a file named by `--report` does not exist, cannot be read, is empty, is not JSON or is not a Knip report THEN the system SHALL exit 2, naming the file and which, compare none of the reports, and write no file.

### 5.4 A report that does not parse

IF a Knip report fails to parse as `knip-report`, because a newer holdline's reporter wrote it or a field does not match its shape, THEN the system SHALL exit 2, naming the report, the failure's kind and the field's path, and write no file.

### 5.5 holdline's reporter prints one report

WHEN Knip calls holdline's reporter THE reporter SHALL print one Knip report holding: every issue of severity `error` of the reported types, as a finding named by its issue type, its file (relative to Knip's working folder, with `/` between folders) and its name; the reported types; and the configuration hints, unless the run disables them.

### 5.6 A reporter input that moved is named

IF what Knip gives holdline's reporter does not match the shape the reporter reads THEN the reporter SHALL print no report on stdout and SHALL name on stderr the field's path and the Knip versions it accepts.

### 5.7 What names a finding

The system shall name each finding by the name Knip files it under, never by a line, a column or a position: the symbol for an export, a type or a class member; `<parent>.<member>` for an enum's or a namespace's member; the file's own path for an unused file, so that its file and name are equal; the package for a dependency of any kind or an unlisted one, whose file is the `package.json` that lists it or the file that imports it; the specifier for an unresolved import; the binary for a binary; and the names joined by `|` for a duplicate export.

### 5.8 Several reports, one comparison

The system shall compare the findings of all the reports given as one set, counting each finding and each configuration hint once however many reports hold it, and counting a type as reported when any report reports it.

### 5.9 An entry no report covers

IF the baseline read holds an entry whose issue type none of the reports reports THEN the system SHALL exit 2, naming the type and the number of its entries, and write no file.

### 5.10 A finding past the baseline fails

WHEN a finding is past THE system SHALL make `check` exit 1, naming its file, issue type and name.

### 5.11 A stale entry fails

WHEN an entry is stale THE system SHALL make `check` exit 1, naming the entry and `holdline knip prune`.

### 5.12 An entry without a reason fails

IF an entry's reason is empty or only whitespace THEN `check` SHALL exit 1, naming the entry.

### 5.13 A configuration hint fails

IF a report holds a configuration hint THEN `check` SHALL exit 1, naming the hint's type and identifier, whatever the baseline holds and whether or not Knip's configuration treats hints as errors.

### 5.14 Every failure in one answer

The system shall report every past finding, stale entry, entry without a reason and configuration hint of a `check` run in one answer, each group under its own heading.

### 5.15 Nothing past passes

WHEN no finding is past, no entry is stale or without a reason, and no report holds a configuration hint THE system SHALL make `check` exit 0, naming how many entries the baseline holds and how many of them are `debt`.

### 5.16 check never writes

The `check` command shall never write a file.

### 5.17 prune starts from the base

WHEN `prune` runs THE system SHALL start from the baseline committed at the base (`HEAD` unless `--base <ref>` names another commit), keep only the entries that the baseline committed at `HEAD` also holds, and never read the working copy of the file.

### 5.18 prune drops stale entries

WHEN `prune` runs THE system SHALL drop the stale entries, keep every other entry with its reason, add no entry, and overwrite the baseline file with the result, whatever the file holds and whether or not it exists.

### 5.19 prune's exit

WHEN `prune` has written the baseline THE system SHALL exit 0, whether or not it dropped anything and whatever is past or without a reason, and report neither.

### 5.20 No baseline written from a run with a hint

IF a report given to `init` or `prune` holds a configuration hint THEN the system SHALL exit 2, naming each hint and Knip's configuration as what to fix, and write no file.

### 5.21 init writes the baseline once

WHEN `init` runs and no baseline exists THE system SHALL write one entry per finding of the reports, with the reason `debt`.

### 5.22 init refuses an existing baseline

IF `init` runs and the baseline exists THEN the system SHALL exit 2, naming `holdline knip prune`, and leave the baseline's bytes unchanged.

### 5.23 No baseline to compare with

IF `check` finds no baseline file, or `prune` finds no baseline committed at the base or at `HEAD` or cannot resolve the base, THEN the system SHALL exit 2, naming what is missing and `holdline knip init`, and write no file.

### 5.24 A baseline holdline cannot read

IF the baseline read fails to parse as `knip-baseline`, or holds two entries for the same file, issue type and name, THEN the system SHALL exit 2, naming the failure's kind and message or the repeated entry, and write no file.

### 5.25 The baseline as written

The system shall write the baseline in the current shape of `knip-baseline`, with its `$schema` and `$comment` first and its entries ordered by file, issue type and name, each compared by code point.

### 5.26 The answer under --json

WHERE `--json` is given THE system SHALL answer `check`, `prune` and `init` with one `knip-answer` document on stdout, a refusal included, with the exit code it gives without `--json`.

### 5.27 phax's tests on the port

The naming, the merge, the comparison and the prune shall pass phax's `knipBaseline` tests at `a5bbcf4`, adapted only where the reports move from a Knip that phax spawns to the reports given.

### 5.28 The formats and the reporter in the package

The system shall expose `knip-baseline`, `knip-answer` and `knip-report` through `holdline/schemas`, each with its JSON Schema reachable as `holdline/json/<format>.schema.json`, and shall expose holdline's reporter as the package export `holdline/knip-reporter`.

## 6. Surface

### cli: holdline knip check — normative

Summary: Giving Knip's reports, from one mode or both, to `holdline knip check` fails the build on any dead code the baseline does not hold, on any entry no longer needed, and on any configuration hint.

    $ { knip --reporter holdline/knip-reporter || true; } | holdline knip check
    ✓ knip: nothing past the baseline (12 entries, 9 debt)
    $? = 0

    # both modes, one comparison
    $ knip --reporter holdline/knip-reporter > /tmp/knip-default.json || true
    $ knip --production --strict --reporter holdline/knip-reporter > /tmp/knip-production.json || true
    $ holdline knip check --report /tmp/knip-default.json --report /tmp/knip-production.json
    ✗ past the baseline
      src/core/parse.ts  exports       parseLegacy
      src/shapes.ts      enumMembers   Color.Teal
    ✗ no longer found — run `holdline knip prune`
      src/legacy.ts      files         src/legacy.ts
    ✗ without a reason
      package.json       dependencies  left-pad
    ✗ a configuration hint — fix Knip's configuration
      entry-empty      src/nope.ts
      entry-redundant  src/index.ts
    $? = 1

    $ { knip --reporter json || true; } | holdline knip check
    ✗ stdin holds Knip's JSON reporter, which leaves the configuration hints out: pipe `knip --reporter holdline/knip-reporter` into `holdline knip check`
    $? = 2

### cli: holdline knip prune — normative

Summary: After removing dead code, `holdline knip prune` rewrites the baseline from the committed one, without the entries nothing matches any more and without anything added since.

    $ { knip --reporter holdline/knip-reporter || true; } | holdline knip prune
    ✓ pruned knip-baseline.json from HEAD: 2 dropped
      src/legacy.ts   files    src/legacy.ts
      src/core/io.ts  exports  readLegacy
    $? = 0

    $ holdline knip prune --base origin/main --report /tmp/knip-default.json --report /tmp/knip-production.json
    ✓ pruned knip-baseline.json from origin/main: 0 dropped
    $? = 0

    $ { knip --production --strict --reporter holdline/knip-reporter || true; } | holdline knip prune
    ✗ knip-baseline.json holds 3 devDependencies entries, and no report given reports devDependencies. Give the default run's report too.
    $? = 2

### cli: holdline knip init — normative

Summary: A project adopting holdline writes its baseline once with `holdline knip init`, every finding Knip has today recorded as `debt`, and only from a run with no configuration hint.

    $ holdline knip init --report /tmp/knip-default.json --report /tmp/knip-production.json
    ✓ wrote knip-baseline.json: 12 entries, each with the reason `debt`
    $? = 0

    $ holdline knip init --report /tmp/knip-default.json --report /tmp/knip-production.json
    ✗ knip-baseline.json exists; `init` writes it once. Run `holdline knip prune` to lower it.
    $? = 2

    # a project whose Knip configuration has an entry pattern that matches nothing
    $ { knip --reporter holdline/knip-reporter || true; } | holdline knip init
    ✗ Knip gave a configuration hint, so it is not reading the project as configured; holdline writes no baseline from it.
      entry-empty  src/nope.ts
      Fix Knip's configuration, then run `holdline knip init` again.
    $? = 2

### package: holdline/knip-reporter — normative

Summary: Knip loads holdline's reporter by its package name, and its output is what every `holdline knip` command reads.

    $ knip --reporter holdline/knip-reporter
    $ knip --production --strict --reporter holdline/knip-reporter

    # with Knip's own option, to a file instead of stdout
    $ knip --reporter holdline/knip-reporter --output-file /tmp/knip-default.json

### file: knip-report — indicative

Summary: A user sees what holdline's reporter keeps of a Knip run: each finding by file, type and name, the issue types reported, and the configuration hints.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/knip-report.schema.json",
      "reported": ["binaries", "dependencies", "devDependencies", "duplicates", "enumMembers", "exports", "files", "namespaceMembers", "nsExports", "nsTypes", "optionalPeerDependencies", "types", "unlisted", "unresolved"],
      "findings": [
        { "file": "package.json", "type": "dependencies", "name": "left-pad" },
        { "file": "src/a.ts", "type": "unlisted", "name": "lodash" },
        { "file": "src/b.ts", "type": "exports", "name": "unusedB" },
        { "file": "src/dup.ts", "type": "duplicates", "name": "a|b" },
        { "file": "src/orphan.ts", "type": "files", "name": "src/orphan.ts" },
        { "file": "src/shapes.ts", "type": "enumMembers", "name": "Color.Teal" }
      ],
      "hints": [{ "type": "entry-empty", "identifier": "src/nope.ts" }]
    }

### file: knip-baseline.json — normative

Summary: The committed baseline lists each piece of dead code the project accepts, by file, Knip issue type and name, with why it stays.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/knip-baseline.schema.json",
      "$comment": "Written by holdline: the dead code Knip finds that this repository accepts, each with its reason. Remove the code and run `holdline knip prune` to remove an entry; only the maintainer adds one, by hand, with its reason.",
      "entries": [
        { "file": "package.json", "type": "dependencies", "name": "left-pad", "reason": "debt" },
        { "file": "src/legacy.ts", "type": "files", "name": "src/legacy.ts", "reason": "The migration script imports it by path at run time, which Knip cannot see." },
        { "file": "src/shapes.ts", "type": "enumMembers", "name": "Color.Teal", "reason": "debt" }
      ]
    }

### cli: holdline knip check --json — indicative

Summary: A script or an agent reads the verdict as one stamped `knip-answer` document listing every finding past the baseline, stale entry, entry without a reason and configuration hint.

    $ holdline knip check --json --report /tmp/knip-default.json --report /tmp/knip-production.json
    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/knip-answer.schema.json",
      "tool": "knip",
      "command": "check",
      "ok": false,
      "past": [{ "file": "src/core/parse.ts", "type": "exports", "name": "parseLegacy" }],
      "stale": [{ "file": "src/legacy.ts", "type": "files", "name": "src/legacy.ts", "reason": "debt" }],
      "unreasoned": [],
      "hints": [{ "type": "entry-empty", "identifier": "src/nope.ts" }],
      "baseline": { "entries": 12, "debt": 9 }
    }
    $? = 1

### package: holdline — indicative

Summary: A project with holdline installed can name `holdline/knip-reporter` to Knip.

before:

    "exports": {
      "./schemas": "./dist/contracts/index.js",
      "./json/*": "./json/*"
    }

after:

    "exports": {
      "./schemas": "./dist/contracts/index.js",
      "./json/*": "./json/*",
      "./knip-reporter": "./dist/…"
    }

### cli: holdline --help — indicative

Summary: `holdline --help` lists the Knip commands beside the Oxlint and TypeScript ones.

before:

    Commands:
      oxlint     Holds Oxlint's findings against oxlint-baseline.json
      tsconfig   Holds the TypeScript compiler options against the strictest set and tsconfig-baseline.json

after:

    Commands:
      oxlint     Holds Oxlint's findings against oxlint-baseline.json
      tsconfig   Holds the TypeScript compiler options against the strictest set and tsconfig-baseline.json
      knip       Holds Knip's findings against knip-baseline.json

## 7. Non-goals

- Running Knip or choosing its flags. The documentation recommends both modes, each with `--reporter holdline/knip-reporter`, wrapped so that Knip's own exit is ignored. It warns against `--no-config-hints`, which empties the hints, and against giving `init`, `check` and `prune` different reports: a finding only the production run gives counts as removed when its report is left out.
- Guarding Knip's configuration. holdline reads what the reporter prints, never `knip.json`: an `ignore` widened or a rule turned to `warn` makes findings vanish, and `prune` then drops their entries. The configuration is held elsewhere (phax's protected paths today, a strictest-configuration item later).
- Knip's tag hints (`--treat-tag-hints-as-errors`) and its configuration load errors: neither is in phax's port.
- Reading Knip's own JSON reporter or its text output as input, under the recommended answer to q-input.
- Telling which mode a report comes from, or requiring both modes: holdline compares the reports it is given.
- The check against the git base (`shrink-against-base`) and the rework of `prune`'s report (ROADMAP, deferred from `strictest-tsconfig`'s review): `prune` reports against the base, as Oxlint's and TypeScript's do today.
- A command that adds an entry (an `accept`): only the maintainer adds one, by hand, with its reason.
- One baseline per workspace of a monorepo: one `knip-baseline.json` in the folder Knip runs in, with each workspace's findings named by their path from there.
- Reading phax's dead-code baseline as it is: that belongs to the 'phax uses holdline' item, after the first release.
- holdline holding its own dead code through this command: a later ROADMAP item.

## 8. Acceptance criteria

### A baseline that holds exactly the findings passes and writes nothing

Given a fixture project whose baseline holds exactly the findings of its default and production Knip reports, neither report holding a hint, when `holdline knip check --report default.json --report production.json` runs, then the exit is 0, the answer names the entries and how many are `debt`, and the baseline's bytes are unchanged. (refs §5.1, §5.15, §5.16)

### stdin, or the reports named

Given a baseline that holds exactly the findings of one Knip report, when the report is piped into `holdline knip check`, and then given with `--report` while stdin holds `{oops`, then both runs exit 0: the second run does not read stdin. (refs §5.1)

### Two reports, each finding once

Given a project without a baseline, a default report holding `src/b.ts` `exports` `unusedB` and `package.json` `devDependencies` `vitest`, and a production report holding `src/b.ts` `exports` `unusedB` and `src/c.ts` `exports` `onlyTested`, when `holdline knip init --report default.json --report production.json` runs, then the baseline holds exactly three entries, `unusedB` once. (refs §5.8, §5.21)

### What names each finding

Given a fixture project run under Knip 6.48.0 with holdline's reporter, holding an unused file `src/orphan.ts`, an unused export `unusedB` in `src/b.ts`, an unused member `Teal` of the enum `Color` in `src/shapes.ts`, `left-pad` unused in `package.json`'s dependencies, `lodash` imported by `src/a.ts` and not listed, an import of `./missing.js` in `src/a.ts` that does not resolve, and one export of `src/dup.ts` exported as both `a` and `b`, when `holdline knip init` reads its report, then the baseline holds `src/orphan.ts` `files` `src/orphan.ts`, `src/b.ts` `exports` `unusedB`, `src/shapes.ts` `enumMembers` `Color.Teal`, `package.json` `dependencies` `left-pad`, `src/a.ts` `unlisted` `lodash`, `src/a.ts` `unresolved` `./missing.js` and `src/dup.ts` `duplicates` `a|b`, and no entry or report carries a line, a column or a position. (refs §5.7, §5.5, §5.21)

### Moving code changes nothing

Given a fixture project whose baseline holds `src/core/parse.ts` `exports` `parseLegacy`, when Knip runs with holdline's reporter before and after ten lines are inserted above the export, and each report is piped into `holdline knip check`, then the two reports are byte-identical and both runs exit 0. (refs §5.7)

### The reporter keeps errors, the reported types and the hints

Given a fixture project whose Knip configuration sets the rule `types` to `warn` and has an entry pattern that matches nothing, with one unused type and one unused export, when `knip --reporter holdline/knip-reporter` runs, then again with `--no-config-hints`, then the first prints one document whose `$schema` is `https://unpkg.com/holdline@0.1.0/json/knip-report.schema.json`, holding the export and not the type as findings, the run's reported types, and the hint for the entry pattern; the second prints the same with no hint. (refs §5.5)

### A reporter input that moved is named

Given holdline's reporter called with reporter options recorded from Knip 6.48.0, once without `issues.exports` and once with `configurationHints` that is not an array, when each call runs, and its stdout is piped into `holdline knip check`, then each call prints nothing on stdout and names on stderr `issues.exports` or `configurationHints` and the Knip versions the reporter accepts, and `holdline knip check` exits 2 naming an empty input. (refs §5.6, §5.2)

### No report is never dead code removed

Given a project with a committed baseline, when `holdline knip check` and `holdline knip prune` each read empty stdin, `{oops`, an Oxlint JSON report, the output of `knip --reporter json`, and a terminal, then each exits 2, naming an empty input, text that is not JSON, JSON that is not a Knip report (Knip's own JSON reporter by that name), or no pipe, each message naming `knip --reporter holdline/knip-reporter`, and no file's bytes change. (refs §5.2, §5.1)

### One report holdline cannot read refuses the run

Given a readable default report, and a second `--report` naming `missing.json`, then naming a file holding `{oops`, when `holdline knip check`, `holdline knip prune` and (in a project without a baseline) `holdline knip init` run with both reports, then each exits 2 naming the second file and what is wrong with it, names no finding of the readable report, and writes or changes no file. (refs §5.3)

### A report that does not parse

Given a Knip report stamped `https://unpkg.com/holdline@0.5.0/json/knip-report.schema.json`, and one whose `findings[0].name` is a number, when each is piped into `holdline knip check`, and each is given as the second `--report`, then each exits 2 and writes nothing: the first naming `newer-release` and asking to upgrade holdline, the second naming `invalid` and `findings[0].name`, and with `--report`, the file. (refs §5.4)

### A new finding is past the baseline

Given a baseline with no entry for `src/core/parse.ts` `exports` `parseLegacy`, and a report holding that finding, when `holdline knip check` reads the report, then the exit is 1, the answer names `src/core/parse.ts`, `exports` and `parseLegacy` under past the baseline, and the baseline's bytes are unchanged. (refs §5.10, §5.16)

### An entry nothing matches fails and names prune

Given an entry for `src/legacy.ts` `files` `src/legacy.ts`, and a report that reports `files` without that finding, when `holdline knip check` runs, then the exit is 1 and the answer names the entry and `holdline knip prune`. (refs §5.11)

### An entry without a reason fails

Given a baseline matching the report, one of whose entries has the reason `"  "`, when `holdline knip check` runs, then the exit is 1 and the answer names that entry as without a reason. (refs §5.12)

### A configuration hint fails, once, whatever the baseline

Given a baseline that holds exactly the findings, a default report with the hints `entry-empty` `src/nope.ts` and `entry-redundant` `src/index.ts`, a production report with `entry-empty` `src/nope.ts`, and a Knip configuration without `treatConfigHintsAsErrors`, when `holdline knip check` reads both reports, then the exit is 1, the answer names both hints, `src/nope.ts` once, and no finding past the baseline. (refs §5.13, §5.8)

### Every failure in one answer

Given reports and a baseline with one finding past the baseline, one stale entry, one entry without a reason and one configuration hint, when `holdline knip check --json` runs, then the exit is 1 and the one answer lists all four, under `past`, `stale`, `unreasoned` and `hints`. (refs §5.14, §5.26)

### A report that does not cover the baseline changes nothing

Given a committed baseline holding an `exports` entry and the entry `package.json` `devDependencies` `vitest`, and a report whose reported types lack `devDependencies` (the production run's, or one of `knip --include exports`), when `holdline knip check` and `holdline knip prune` read that report alone, then `holdline knip check` reads it with the default run's report, then the first two exit 2, naming `devDependencies` and 1 entry, and write or change no file; the last exits 0. (refs §5.9)

### prune drops what nothing matches and nothing else

Given a baseline committed at `HEAD` holding `src/legacy.ts` `files` `src/legacy.ts` with a written reason, no longer found; `src/b.ts` `exports` `unusedB` as `debt` and `package.json` `dependencies` `left-pad` with a written reason, both still found; and a new finding `src/core/parse.ts` `exports` `parseLegacy` that no entry holds, when `holdline knip prune` runs, then `holdline knip check`, then prune exits 0, names `src/legacy.ts` as dropped and nothing past the baseline; the file holds the two other entries with their reasons unchanged, and nothing else; check exits 1 naming only `parseLegacy`. (refs §5.17, §5.18, §5.19)

### prune erases what the base does not hold

Given a working copy of `knip-baseline.json` with an entry added by hand and not committed, and a branch `main` whose committed baseline lacks an entry that `HEAD`'s holds, every entry still found, when `holdline knip prune` runs, then `holdline knip prune --base main`, then each exits 0; the first writes `HEAD`'s entries with the `$schema` and `$comment` holdline writes, without the added one; the second writes `HEAD`'s entries without the one `main` lacks, and none that `HEAD` lacks. (refs §5.17, §5.18, §5.25)

### No baseline written from a run with a hint

Given a project without a baseline whose report holds a hint, then a project whose committed baseline has a stale entry and whose report holds a hint, when `holdline knip init` runs on the first, and `holdline knip prune` on the second, then each exits 2, naming the hint and Knip's configuration, and no file is written or changed. (refs §5.20)

### init writes the baseline once, ordered

Given a project without a baseline, and default and production reports with findings in `src/a.ts`, `src/B.ts` and `package.json`, when `holdline knip init --report default.json --report production.json` runs, then `holdline knip check` with the same reports, then init exits 0 and writes `knip-baseline.json` with `$schema` `https://unpkg.com/holdline@0.1.0/json/knip-baseline.schema.json` first, `$comment` second, and one entry per finding, ordered by file, type and name by code point (`package.json`, `src/B.ts`, `src/a.ts`), each with the reason `debt`; check exits 0. (refs §5.21, §5.25)

### init refuses an existing baseline

Given a project with a baseline, when `holdline knip init` runs, then the exit is 2, the message names `holdline knip prune`, and the baseline's bytes are unchanged. (refs §5.22)

### check and prune without a baseline

Given a project with no `knip-baseline.json` in its working copy or at `HEAD`, when `holdline knip check`, `holdline knip prune` and `holdline knip prune --base no-such-ref` each run, then each exits 2, naming what is missing and `holdline knip init`, and no file is written. (refs §5.23)

### A baseline holdline cannot read

Given a baseline stamped `https://unpkg.com/holdline@0.5.0/json/knip-baseline.schema.json`, one whose `entries[1].name` is a number, and one with two entries for the same file, type and name, each in the working copy and committed at `HEAD`, when `holdline knip check` and `holdline knip prune` run on each, then each exits 2 and writes nothing: the first naming `newer-release` and asking to upgrade holdline, the second naming `invalid` and `entries[1].name`, the third naming the repeated file, type and name. (refs §5.24)

### The same verdict as JSON

Given a passing, a failing and a refused run, when each runs with and without `--json`, then the exit codes are the same, and with `--json` stdout is one document whose first key is `$schema` with the value `https://unpkg.com/holdline@0.1.0/json/knip-answer.schema.json` and whose `tool` is `knip`, which `parseDocument` reads. (refs §5.26)

### phax's tests pass on the port

Given phax's `tests/unit/knipBaseline.test.ts` at `a5bbcf4`, adapted only where its reports move from a spawned Knip to the reports given, when `pnpm test` runs, then every one of its cases passes. (refs §5.27)

### The formats and the reporter in the package

Given holdline packed and installed in a fixture project with Knip 6.48.0, when `formats` is read from `holdline/schemas`, `parseDocument` reads a baseline written by `init`, and `knip --reporter holdline/knip-reporter` runs in the fixture, then `formats` lists `knip-baseline`, `knip-answer` and `knip-report`, `json/<format>.schema.json` exists for each and is reachable as `holdline/json/<format>.schema.json`, the read succeeds with format `knip-baseline` and stamp 0.1.0, and Knip resolves the reporter and prints a Knip report. (refs §5.28)

## 9. Open questions

### q-input — How do the configuration hints reach holdline, given that Knip's JSON reporter carries none and Knip's exit cannot tell a hint from a finding?

- reporter — holdline ships a reporter that Knip loads, `holdline/knip-reporter`, printing a stamped `knip-report` that holdline reads: `{ knip --reporter holdline/knip-reporter || true; } | holdline knip check`, or each mode's report given with `--report` — abandons: independence from Knip's reporter interface: holdline ships code that runs inside Knip and reads what Knip hands a reporter, which any Knip release may change; and holdline must be installed where Knip runs for the specifier to resolve
- json-hints-to-knip — Knip's public JSON, with the hints left to Knip: `{ knip --reporter json || true; } | holdline knip check`, plus `treatConfigHintsAsErrors` in Knip's configuration — abandons: the settled rule that a hint fails: `|| true` already swallows Knip's exit 1 for its findings, so a hint passes holdline silently; and with no reported types in the JSON, a run restricted with `--include` reads as dead code removed
- json-plus-text — Knip's JSON for the findings and its default text for the hints: `{ knip --reporter symbols --reporter json --output-file json=/tmp/knip.json || true; } | holdline knip check --knip-json /tmp/knip.json` — abandons: reading only structured output: holdline parses Knip's human text, whose wording Knip changes freely, so a reworded hint is missed and passes

Recommendation: reporter — It is the only option that meets the settled rule from structured data, and phax has run it since November 2026. Its loss is bounded. The reporter decodes what Knip hands it and names the field that moved, so a change in Knip's interface is a loud refusal (a message on stderr, exit 2 in holdline), never zero findings. It is also the only option that gives the severity and the reported types, which the guard against a partial run needs. Both JSON options give up the rule the brief settles: one passes hints silently, the other depends on scraped text.

### q-hint-writes — What do `init` and `prune` do with a report that holds a configuration hint?

- refuse — Both exit 2, naming the hints, and write nothing: fix Knip's configuration first — abandons: adopting or pruning in one step: a project with a harmless hint (a redundant entry pattern) must edit Knip's configuration before its first baseline or its next prune
- write-and-fail — `init` writes the baseline and exits 1 naming the hints, as it does for Oxlint's directive that names no rule; `prune` writes and exits 0, as it does whatever is past — abandons: a baseline written from a run that reads the project as configured: an entry pattern that matches nothing makes every file unused, and `init` records them all as `debt`; an ignore that is too wide hides findings, and `prune` drops their entries, which only the maintainer can write back

Recommendation: refuse — A hint says Knip is not reading the project as configured, so its findings are not the project's. holdline refuses an input it cannot trust before writing, as it refuses an Oxlint report that covers only part of the files. The fix is one edit to Knip's configuration, whereas an entry dropped by a misread run needs the maintainer to write it back with its reason.

### q-uncovered — What happens to an entry whose issue type none of the reports reports (a run with `--include exports`, a run that does not report `devDependencies`, a type turned off)?

- refuse — `check` and `prune` exit 2 naming the type, and write nothing — abandons: turning an issue type off in one step: the maintainer removes its entries by hand in the same change, or no check passes
- stale — The entry is stale: `check` fails naming `prune`, and `prune` drops it — abandons: the guard against a partial run: a report of only some issue types reads as their dead code removed, and `prune` erases entries the project still needs, with their reasons
- ignored — The entry is left alone, neither checked nor dropped — abandons: an entry that can always go: a type turned off keeps its entries forever, and a check with a single report passes on parts of the baseline it never compared

Recommendation: refuse — It is the Knip counterpart of Oxlint's file-count guard: a report that does not cover what the baseline holds is never read as clean. holdline's reporter puts the reported types in each report, so the guard needs no configuration, and turning a type off is a change only the maintainer makes anyway.

### q-answer — Which document does `holdline knip … --json` answer with?

- knip-answer — A format of its own, `knip-answer`, as `tsconfig` chose `tsconfig-answer`: findings by file, type and name, stale entries with their reasons, and hints — abandons: one answer format for every tool: a script that reads both Oxlint's and Knip's answers handles two shapes
- check-answer — `check-answer` widened: `tool` becomes `oxlint` or `knip`, and each list admits Knip's items beside Oxlint's counted ones — abandons: a shape that says what each tool answers: `past` and `stale` admit an Oxlint item in a Knip answer and a count where Knip has none, and `ruleless` and `hints` sit empty in the other tool's answers

Recommendation: knip-answer — `check-answer` is Oxlint's shape (a literal `tool: "oxlint"`, counted items, `ruleless`). Widening it admits combinations no run produces, against the rule that the explicit beats the permissive, and `tsconfig` already chose a format of its own for the same reason. The answers still share `tool`, `command`, `ok`, `refused`, `stale`, `unreasoned` and `baseline`, so a script reading all three checks `tool` first.

## 9b. Arbitrated questions

None.

## 10. Implementation-planning note

Settled:

- Normative: the commands `holdline knip check`, `prune` and `init`; the options `--report <file>` (repeatable; stdin is not read when it is given) and `prune`'s `--base <ref>`; the file `knip-baseline.json` at the root of the folder holdline runs in; the reporter's specifier `holdline/knip-reporter`; and the exit codes 0, 1 and 2, with the program's 64 and 70. The sentences of the text answers are indicative.
- The entry's keys `file`, `type`, `name` and `reason` are normative, with no count: Knip files one issue per type, file and name. Issue types are Knip's names, verbatim.
- The formats `knip-baseline`, `knip-answer` and `knip-report` are written and stamped 0.1.0. `knip-report` is written by holdline's reporter and read by `holdline knip`; its keys and `knip-answer`'s are indicative.
- The Knip versions the reporter accepts are those whose reporter input is recorded in holdline's tests, from 6.48.0 (holdline's lockfile) to the newest at landing, as Oxlint's q-versions decided. A newer Knip is read as long as the fields hold.
- `prune` follows `holdline oxlint prune`'s base model: it reads the base's committed baseline, capped by `HEAD`'s, overwrites the file and exits 0. Every refusal writes nothing.
- The requirements follow the recommendations of the open questions, and a decision that differs revises them. Under json-hints-to-knip or json-plus-text, the reporter, `knip-report` and the uncovered-type guard go, and r-hint and r-hint-writes change.
- Ported from phax's `scripts/knipBaseline.ts`, `scripts/knip-baseline.ts` and `scripts/knip-reporter.ts` at `a5bbcf4`, with phax's tests.

Left open:

- What moves into `src/core/baseline/` so that Oxlint, TypeScript and Knip share it: `tool`, `Refusal`, `refused`, `Decision` and the baseline file's name, which the oxlint-baseline review deferred to this work. Also how the shared entries, today keyed by file, rule and kind with a count, serve entries keyed by file, type and name without one.
- How the reporter writes a hint whose identifier is a regular expression (its source text, presumably).
- Whether the reporter also records the run's mode (`isProduction`) and Knip's `hasConfigLoadErrors`, for a later guard.
- The text answer's layout, and what `prune` and `init` add to `knip-answer`.
- How the tests get their reports: recorded reporter options for each accepted Knip version, or Knip run in a fixture repository.

Constraints:

- The reporter decodes what Knip hands it with Effect Schema, with no `as`, `!` or `any`, and imports nothing from `knip` at run time. It writes through the `write` function Knip gives it, so that Knip's `--output-file` works.
- `knip` stays a dev dependency. The runtime dependencies are unchanged unless the npm-release brief's list names a new one with its reason.
- The comparison is pure; stdin, the report files, the file system and git are reached from adapters. The boundaries are the maintainer's.
- A report or a baseline that does not decode is a declared failure with exit 2, never the command library's 64.
- Where this spec and phax's tests disagree on a behaviour ported unchanged, phax's tests win and the plan names the difference. These are this spec's, not phax's: `prune`'s base, overwrite and exit, the uncovered-type guard, and the refusal of a hint at `init` and `prune`.
- Each phase leaves every gate green. Knip runs on holdline itself in both modes with hints as errors, so the reporter's module and its new package export must be entries Knip sees; `knip.json` is a protected path, so any change it needs is the maintainer's.
- `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated, `docs/formats.md` lists the three formats, and `docs/knip.md` is written.

## 11. Docs page

Page: docs/knip.md

Reader: A maintainer adding holdline to a project whose dead code Knip finds, and the agent working in it. The page shows how to run Knip in both modes with holdline's reporter, write the baseline once, check it in CI, prune it after removing dead code and accept a finding with its reason. It also says what a configuration hint means, and why the same reports go to every command.

Example: knip --reporter holdline/knip-reporter > /tmp/knip-default.json || true
knip --production --strict --reporter holdline/knip-reporter > /tmp/knip-production.json || true
holdline knip init --report /tmp/knip-default.json --report /tmp/knip-production.json
git add knip-baseline.json

# in CI, and before every commit: the same two Knip runs, then
holdline knip check --report /tmp/knip-default.json --report /tmp/knip-production.json

# after removing dead code: starts from the baseline committed at HEAD, so commit an entry added by hand first
holdline knip prune --report /tmp/knip-default.json --report /tmp/knip-production.json
