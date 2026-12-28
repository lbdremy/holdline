---
status: Draft
date: 2026-12-28
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
---
# holdline on the published command library

## 1. Context

holdline's command line runs on a copy of phax's command library, taken on 2026-12-02 and kept in `src/commands/`. The library has since become its own package, `@lbdremy/command-contract`. Version 0.1.0 was published on npm on 2026-12-28 from the tag `v0.1.0` of the `lbdremy/command-contract` repository. It has three entries (`.`, `./conformance`, `./commander`), takes `effect` as a peer dependency and `commander` as a dependency.

holdline has 13 commands in three groups. Its program declares 64 for a refused call and 70 for a defect. Twelve commands share the codes 1 and 2, and `tsconfig split` declares 2. Each command's long help lists its codes in prose. The usage spec has no other trace of them.

The copy also shapes the tooling. `.oxlintrc.json` has two overrides for it, one of which allows `any` in two files. `knip.json` has two entries and two exclusions, and steme has a `commands` scope. Nine of the ten entries of `oxlint-baseline.json` are the copy's.

What the brief says of the package's differences, set against holdline's commands:

- `exitLabels` is required, with a label for 0 and for every code a command declares, and the codes are written in the usage spec as `exit_code` nodes. This reaches all 13 commands.
- A variable a command reads must have a description, and is written as an `env` node. No holdline command and no program setting reads a variable, so nothing changes.
- A lone `-` is read as an argument. No holdline command takes one, so the effect is limited to how a stray `-` is refused, and possibly to `-` given as an option's value.
- Help topics and `manual` are additions that holdline does not use here.
- `processIo` is typed by what it reads of the process. holdline hands it the whole Node process.

The package itself was not readable while this spec was written. These five points come from the brief, and the list is not known to be complete (see q-unread).

Ground read:

- `docs/briefs/command-contract-package.md` — The brief, with its settled points and its state on 2026-12-28. It is this spec's only source on the package: the lbdremy/command-contract repository could not be read in the authoring session, and no copy of the package is installed here.
- `src/commands/contract/` — The copy's contract side: command.ts and define.ts (the named `any`s, requiredOf), usage.ts (writes no exit code node per command), catalogue.ts (writes each command's `verdicts` codes in --json-schema), and the conformance suite, which takes a runner and judges it on commands of its own.
- `src/commands/commander/` — The copy's runner. undeclared.ts reads a lone `-` as an option, except after a repeatable flag; run.ts holds the refusal texts.
- `src/commands/testing/` — Test helpers: boundedSpawn, renameTodo and the property harness. Only the harness is used outside the copy, by src/contracts/formats.property.test.ts.
- `src/cli/main.ts` — Imports processIo, runner, defineProgram and usageSpec from the copy; sends the root help to stderr by replacing `out` and `argv` of the process handed to the runner.
- `src/cli/oxlint.command.ts, src/cli/tsconfig.command.ts, src/cli/knip.command.ts` — The 13 commands. None declares a positional argument, a stdin source or an environment variable. Twelve share the verdict codes 1 and 2; `tsconfig split` declares 2 for its one error.
- `src/cli/verdicts.contract.ts` — The shared verdicts: 2 when refused, 1 when the answer is not ok, else 0.
- `src/core/*/{init,prune,raise}.command.ts` — What these commands answer. Only `oxlint init` and `oxlint raise` can answer not ok without a refusal, through a directive that names no rule.
- `src/cli/base.command.ts` — The preflight; it imports PreflightRefused and PreflightCall from the copy and repeats the library's text for a required option.
- `src/cli/main.test.ts` — Holds holdline.usage.kdl and docs/cli/reference.md fresh. Help and --json-schema are checked in part, not byte for byte.
- `src/cli/onlyHoldlineNamed.test.ts` — Checks that the copy names no other project; its subject goes with the copy.
- `.oxlintrc.json, knip.json, steme.package.json, standard/steme.standard.json, oxlint-baseline.json` — What names the copy: two Oxlint overrides, two Knip entries and two Knip exclusions, the `commands` scope and its imports, nine of the ten baseline entries. No tsconfig file names it, and phax.json only runs `steme audit`.
- `phax.json` — All five of those paths are protected; a run prunes oxlint-baseline.json and writes none of the others.
- `scripts/package/verify.sh` — Installs the packed tarball in an empty project and pins the dependency list to commander, effect, jsonc-parser and oxc-parser.
- `ROADMAP.md` — The items "The copy's remaining hidden assertions", "command-contract-package" and "The commands' manual".

## 2. Problem

holdline maintains a copy of code that now has an owner. The copy and the package diverge, so each fix made in the package has to be ported by hand or is missed. holdline also needs what only the package has: a command's `manual`, which the ROADMAP's next item waits on.

The copy costs holdline its own strictness. It carries the only named exception to the ban on `any`, forty Oxlint rules turned off over its folder, nine accepted lint findings, and hidden assertions that neither the compiler nor Oxlint can see.

## 3. Product goal

holdline runs on the published `@lbdremy/command-contract`, its copy of the library is gone, and with it every exception the copy needed. Someone who calls holdline sees the same command line, except for the differences this spec names.

> The library changes owner; the command line does not change, except where this spec says so.

## 4. Terminology

- **The package** — `@lbdremy/command-contract` 0.1.0, as published on npm.
- **The copy** — The command library under `src/commands/`, with its conformance suite, its tests and its test helpers.
- **Declared code** — An exit code a command itself declares, through a verdict or an error. The program's 64 and 70 are not declared codes of a command.
- **Exit label** — The short text that says what one exit code of a command means. The package requires one for 0 and for each declared code.
- **Named difference** — A change of holdline's output or exit codes that this spec's Surface section shows.
- **Conformance suite** — The library's own cases, which prove that a runner applies what commands declare. The copy's suite takes a runner and judges it on sample commands, not on holdline's 13.

## 5. Functional requirements

### 5.1 The package as a dependency

The holdline package SHALL declare `@lbdremy/command-contract` at exactly `0.1.0` among its runtime dependencies.

### 5.2 No copy of the library

The holdline repository SHALL hold no copy of the command library, its tests or its test helpers.

### 5.3 The same command line

WHEN holdline is given a call for which this spec names no difference THE system SHALL answer with the exit code, stdout and stderr that the copy gave for that call.

### 5.4 Exit codes in the usage spec

WHEN `holdline --usage` runs THE system SHALL write, for each command, one labelled `exit_code` node for 0 and one for each declared code of that command.

### 5.5 Only the codes a command can answer

Each holdline command SHALL declare exactly the codes other than 0 and 64 that its help lists.

### 5.6 The reference follows the usage spec

The committed command reference SHALL be what the pinned `usage` CLI writes from the committed usage spec.

### 5.7 A stray lone dash

IF a call gives a lone `-` where the command takes no argument THEN the system SHALL refuse the call with exit code 64 before the command runs.

### 5.8 A lone dash as an option's value

WHEN a lone `-` follows `--base` or `--reason` THE system SHALL read it as it reads the attached form, `--base=-` or `--reason=-`.

### 5.9 The package's conformance suite

holdline's test suite SHALL run the package's conformance suite against the runner that runs holdline's program, and fail on any case that does not hold.

### 5.10 holdline installs with the package

WHEN the packed holdline is installed in an empty project with npm THE system SHALL install and answer its commands on the lowest Node version it declares.

### 5.11 No exception left for the copy

The configurations of Oxlint, Knip and the boundaries SHALL hold no entry, exclusion, override or scope for the copy.

### 5.12 The copy's accepted findings go

holdline's Oxlint baseline SHALL hold no entry for a file of the copy, and no entry that it did not hold before this change.

### 5.13 Where the package may be imported

IF code other than the command definitions, the program's composition or the tests imports the package THEN the boundaries gate SHALL fail.

### 5.14 The formats' properties keep their report

IF a property of holdline's formats does not hold THEN the test suite SHALL fail and print the seed, the path and the counter-example.

## 6. Surface

### package: @lbdremy/holdline dependencies — normative

Summary: Installing holdline now brings the published command library, and `commander` arrives through it instead of being a dependency of holdline's own.

before:

    "dependencies": {
      "commander": "^15.1.0",
      "effect": "^4.1.6",
      "jsonc-parser": "^3.3.1",
      "oxc-parser": "^0.161.0"
    }

after:

    "dependencies": {
      "@lbdremy/command-contract": "0.1.0",
      "effect": "^4.1.6",
      "jsonc-parser": "^3.3.1",
      "oxc-parser": "^0.161.0"
    }

### file: holdline.usage.kdl — indicative

Summary: The usage spec that `holdline --usage` prints now lists each command's exit codes, each with what it means.

before:

    cmd check help="Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing" long_help="…" {
        example "… | holdline oxlint check --base origin/main"
        flag "--base <ref>" help="…"
        flag --json help="…"
    }

after:

    cmd check help="Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing" long_help="…" {
        exit_code 0 "Nothing fails"
        exit_code 1 "Something fails, growth included"
        exit_code 2 "Refused: the report, the baseline or the base cannot be used"
        example "… | holdline oxlint check --base origin/main"
        flag "--base <ref>" help="…"
        flag --json help="…"
    }

    cmd prune help="Rewrite oxlint-baseline.json from the base's, lowered to what the code has" long_help="…" {
        exit_code 0 "The file is written"
        exit_code 2 "Refused: nothing is written"
        …
    }

### file: docs/cli/reference.md — indicative

Summary: The command reference shows each command's exit codes as a section of their own, beside the list its text already gives.

before:

    ## `holdline oxlint check`
    …
    ### Flags
    - **`--base <ref>`** — …

    ### Examples
    …

after:

    ## `holdline oxlint check`
    …
    ### Flags
    - **`--base <ref>`** — …

    ### Exit codes
    - `0` — Nothing fails
    - `1` — Something fails, growth included
    - `2` — Refused: the report, the baseline or the base cannot be used

    ### Examples
    …

### cli: holdline --json-schema — indicative

Summary: The contracts of `oxlint prune`, `tsconfig init`, `tsconfig prune`, `tsconfig raise`, `knip init`, `knip prune` and `knip raise` no longer announce exit code 1, which these commands never answer.

before:

    $ holdline --json-schema | jq -c '.commands[] | select(.name == ["knip","prune"]) | .verdicts'
    [1,2]

after:

    $ holdline --json-schema | jq -c '.commands[] | select(.name == ["knip","prune"]) | .verdicts'
    [2]

### cli: a lone - in a call — indicative

Summary: A stray `-` is still refused with 64 but is now called an argument, and `-` after `--base` or `--reason` is taken as the value.

before:

    $ holdline knip check -
    error: unknown option '-'
    Run `holdline --help` for usage.
    $? = 64

    $ holdline oxlint check --base -
    error: option '--base <ref>' argument missing
    Run `holdline --help` for usage.
    $? = 64

after:

    $ holdline knip check -
    error: too many arguments: -
    Run `holdline --help` for usage.
    $? = 64

    $ … | holdline oxlint check --base -
    ✗ --base `-` names no commit
    $? = 2

## 7. Non-goals

- Writing the commands' manuals, or using the package's help topics: the manuals are the next ROADMAP item.
- Any change to the package. A gap found in it is written down for its repository, never patched or worked around by a private copy in holdline.
- Removing the exit code lists from the commands' long help, although the reference will then say the codes twice.
- New commands, options or formats, and any change to the stamped answers or the JSON Schemas under `json/`.
- Following later versions of the package: this change pins 0.1.0.
- Paying off `isolatedDeclarations`.

## 8. Acceptance criteria

### The manifest

Given holdline's `package.json`, when its runtime dependencies are read, then `@lbdremy/command-contract` is `0.1.0` with no range, and `commander` is not listed. (refs §5.1)

### The copy is gone

Given the repository after the change, when its files and imports are listed, then there is no file under `src/commands/`, and no file of `src/` imports from it. (refs §5.2)

### Answers kept

Given the exit code, stdout and stderr recorded from the copy before the change for `--help` at the root, for every group and for every command, `--version`, no argument, `--json-schema`, an unknown command and an unknown option with and without `--json`, `--usage --colour`, and a `check` without `--base` in a git repository, when the same calls run on the package, then every one is byte for byte the same, except the seven `verdicts` lists shown for `holdline --json-schema`. (refs §5.3)

### Commands behave as before

Given holdline's existing tests of the `oxlint`, `tsconfig` and `knip` commands, when they run on the package, then they all pass with no expectation changed. (refs §5.3)

### Exit codes written

Given holdline's 13 commands, when `holdline --usage` runs, then each command has one `exit_code` node with a non-empty label for 0 and for each of its declared codes and no other, and the output equals the committed `holdline.usage.kdl` below its header. (refs §5.4)

### Declared codes match the help

Given each command's declared codes and the list under "Exit codes:" in its help, when the two are compared, leaving out 0 and 64, then they are the same: 1 and 2 for the three `check` commands, `oxlint init` and `oxlint raise`, and 2 alone for the other eight. (refs §5.5)

### Reference fresh

Given the committed `holdline.usage.kdl`, when the pinned `usage` CLI generates the reference from it, then the result equals the committed `docs/cli/reference.md`. (refs §5.6)

### Stray dash refused

Given a git repository with a baseline, when `holdline knip check - --base HEAD` runs, then it exits 64, stdout is empty, stderr names `-`, and no file is changed. (refs §5.7)

### Dash read as a value

Given a git repository with a committed baseline and a report on stdin, when `holdline oxlint check --base -` and `holdline oxlint check --base=-` run, then `holdline oxlint raise --reason -` and `holdline oxlint raise --reason=-` run from the same starting state, then the two calls of each pair give the same exit code, stdout, stderr and written file. (refs §5.8)

### Conformance held

Given the conformance suite from `@lbdremy/command-contract/conformance` and the runner holdline's program is run with, when holdline's tests run, then every case holds, and a case that does not hold fails the tests with its id and its reason. (refs §5.9)

### Packed and installed

Given the packed tarball and an empty project on Node 22.12.0, when `scripts/package/verify.sh` runs, then it passes with `@lbdremy/command-contract` in place of `commander` in the expected dependencies, and `holdline --version` prints the package's version. (refs §5.10, §5.1)

### Configurations clean

Given `.oxlintrc.json`, `knip.json`, `steme.package.json` and `standard/steme.standard.json`, when they are searched for `src/commands` and for the library's `commands` scope, then nothing is found, `typescript/no-explicit-any` is turned off for no file, and `pnpm lint`, `pnpm knip` and `steme audit` pass. (refs §5.11)

### Lint baseline lowered

Given `oxlint-baseline.json`, which held ten entries, when it is pruned after the copy is deleted, then it holds one entry, the one for `src/contracts/history.test.ts`, with its reason unchanged. (refs §5.12)

### Import refused elsewhere

Given an import of `@lbdremy/command-contract` added to a file of `src/core/`, and another added to a renderer of `src/cli/`, when `steme audit` runs, then it fails naming each import, and it passes once both are removed. (refs §5.13)

### Property failure reported

Given a property of `src/contracts/formats.property.test.ts` made false, when the tests run, then they fail, and the message holds the seed, the path and the shrunk counter-example. (refs §5.14)

## 9. Open questions

### q-unread — The package could not be read while this spec was written, so its list of differences rests on the brief. When is the list checked against the package's 0.1.0?

- before-approval — Before approval: the package's tag `v0.1.0` is compared with the copy, and this spec is revised with what is found — abandons: Approving and planning this spec as it stands today.
- in-the-run — During the run: the first phase records the copy's answers, and any difference the spec does not name stops the run — abandons: An approval that covers the whole change of surface: the maintainer would meet new differences in the middle of the run.

Recommendation: before-approval — The brief asks the spec to name each difference, and this one cannot claim it does. Reading the package costs little and comes before the only gate where the maintainer judges the surface. The points to check are listed in the planning note.

### q-code-one — Seven commands declare exit code 1 through the shared verdicts but never answer it, and their help does not list it. The package asks for a label for every declared code. What happens to that code?

- declare-true — Each command declares only the codes it can answer; the seven drop 1 — abandons: The safety net of the shared verdicts: if a bug made one of these seven answer not ok, it would exit 0. Their `verdicts` in `--json-schema` also change.
- label-shared — All twelve keep 1 and 2, and the seven get a label for 1 — abandons: A truthful reference: it would list a code the command never answers, next to a help text that leaves it out.

Recommendation: declare-true — The label would be read by every person and agent who opens the reference, and it would contradict the text above it. The lost safety net covers a case the core cannot produce today, since these commands build their answers with every failure list empty. If this is not acceptable, label-shared leaves `--json-schema` unchanged.

### q-dash-value — Today `--base -` and `--reason -` are refused with 64 as a missing value, while `--base=-` and `--reason=-` are accepted. If the package takes a lone `-` as a value, does holdline follow it?

- follow — Follow the package: the spaced form is read as the attached one — abandons: The refusal of `raise --reason -`: it would write entries whose reason is `-`. `check --base -` would exit 2 instead of 64.
- keep-refusal — holdline refuses the spaced form itself, as today — abandons: One reading of the call: holdline would parse the arguments a second time ahead of the library, to tell the spaced form from the attached one.

Recommendation: follow — The attached form already accepts `-`, so the refusal protects nothing today. Keeping it would put argument parsing back in holdline just as the library leaves it.

### q-protected — The files that name the copy (`.oxlintrc.json`, `knip.json`, `steme.package.json`, `standard/`) are protected paths, and the gates fail if the copy goes without them. Who edits them?

- maintainer-closes — The maintainer first allows the package in the boundaries; the run moves holdline to the package and leaves the copy unused; the maintainer then deletes the copy and its exceptions in a closing commit of the same pull request — abandons: A run that finishes the change: the deletion is done by hand and is judged by `pnpm check:full` and CI, not by a phase's gate.
- lift-for-run — The plan lifts protection on these files for the run, and the maintainer restores it after — abandons: The protection of the checks while an agent writes code. A phase could loosen the lint, dead-code or boundary rules that judge it, and `.oxlintrc.json` also names the plugin code Oxlint loads and runs.

Recommendation: maintainer-closes — Lifting is a security loss: an agent could edit files that decide what another command runs. The closing commit only deletes, so it is short to write and to review.

### q-harness — The copy's property harness is used by one test of holdline's own, `src/contracts/formats.property.test.ts`. What replaces it?

- fast-check — The test calls fast-check directly, as holdline's other property tests do — abandons: The fixed seed, the `PROPERTY_RUNS` deep pass and the ready-made replay command for the formats' properties.
- move-harness — The harness and its tests move beside the formats' tests — abandons: A clean end to the copy: about 260 lines of it stay for one test file and must be rewritten to pass every Oxlint rule the copy was excused from.

Recommendation: fast-check — Thirteen other test files already use fast-check directly, and its own failure report gives the seed, the path and the counter-example. The harness was the library's tool, not holdline's.

### q-boundary — Which code may import the package once the `commands` scope is gone?

- narrow — The command definitions, the program's composition and the tests, which are the only ones that import the copy today — abandons: The command line's contract files' present right to import the library; one that needs it later needs a change by the maintainer.
- as-today — The same places as the `commands` scope today, the contract files included — abandons: A boundary that says what is true: it keeps a permission that no file uses.

Recommendation: narrow — The guardrails start at their strictest, and nothing has to change in the code to hold the narrower rule.

## 9b. Arbitrated questions

None.

## 10. Implementation-planning note

Settled:

- The dependency is `@lbdremy/command-contract` at exactly 0.1.0, from npm, and `src/commands/` is deleted.
- The surface stays as it is, except for the named differences.
- The conformance suite judges a runner on its own sample commands, as the copy's does today. "Against holdline's program" in the brief is read as: against the runner that program is run with.
- The rule that a variable needs a description, and the `env` nodes, change nothing for holdline: no command and no program setting reads a variable.
- The two Oxlint overrides, the named `any`s included, leave with the copy, as do the Knip entries and exclusions, the `commands` scope, nine baseline entries and `src/cli/onlyHoldlineNamed.test.ts`.
- `boundedSpawn`, `renameTodo`, the argument generators and the runner's own tests leave with the copy; holdline uses none of them. holdline then relies on the package's own tests and on the conformance suite for the runner.
- For holdline, the ROADMAP item "The copy's remaining hidden assertions" closes with the deletion: every place it names is in the copy. What the package still has of them is noted for the package's repository.
- `src/cli/testing/typeEscapes/unwiredOxlintrc.jsonc.fixture` also names the copy. It is a snapshot of the configuration before the plugin was wired, and it stays as it is.

Left open:

- To check in the package's 0.1.0 before approval (q-unread): the shape of `exitLabels` and where it is declared; whether labels also appear in `--help` or `--json-schema`; the exact form of the `exit_code` node and its place in a command.
- Also to check there: whether the program's 64 and 70 need labels or are written differently at the root; the refusal text and the `refused` line for a lone `-`; whether `--base -` is taken as a value. If it is not, r-dash-value and its criterion are removed.
- Also to check there: that its entries export everything holdline imports (`defineCommand` with `expecting`, `defineGroup`, `defineProgram`, `reject`, `usageSpec`, `PreflightRefused`, `PreflightCall`, `Command`, `Group`, `Inputs`, `RunContext`, `runner`, `processIo`), and which hidden assertions it fixed.
- Also to check there: its Node floor against holdline's 22.12.0, and its `effect` peer range against holdline's `^4.1.6`.
- Whether usage CLI 7.4.1, pinned by mise, reads `exit_code` nodes and shows them in the reference, and whether `min_usage_version`, now 1.0.0, has to rise. A rise is one more named difference.
- The wording of the exit labels, which follow each command's help.

Constraints:

- 0.1.0 was published on 2026-12-28. It is installed only once it is past pnpm's minimum release age, with no bypass or exclusion unless the maintainer decides one.
- The copy's answers are recorded before any import changes, since help and `--json-schema` are not pinned byte for byte today.
- Every guardrail holds, with no baseline raised, no new override, and no `as`, `!` or `any`. A type of the package that does not fit is written down for the package.
- `skipLibCheck` is off, so the package's declarations are type-checked under holdline's options.
- `effect` must resolve to one instance shared with the package, since it is a peer dependency.
- `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated with `pnpm gen:usage-spec` and `pnpm gen:reference`, never edited by hand.
- `scripts/package/verify.sh` pins the dependency list and changes with the manifest.
- holdline's base preflight repeats the library's text for a missing required option, so a wording change in the package must be caught there too.
- `pnpm check:full`, `pnpm build` with `pnpm package:verify`, and `steme audit` pass at the end.

## 11. Docs page

Page: docs/cli/reference.md

Reader: A person or an agent who wires holdline into a script or CI and branches on its exit code.

Example: ## `holdline knip prune`

### Exit codes
- `0` — The file is written
- `2` — Refused: nothing is written
