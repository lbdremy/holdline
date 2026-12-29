---
status: Completed
date: 2026-12-28
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-29
  baseline: ce2dc1e
---
# holdline on the published command library

## 1. Context

holdline's command line runs on a copy of phax's command library, taken on 2026-12-02 and kept in `src/commands/`. The library has since become its own package, `@lbdremy/command-contract`. Version 0.1.0 was published on npm on 2026-12-28 from the tag `v0.1.0` of the `lbdremy/command-contract` repository. It has three entries (`.`, `./conformance`, `./commander`). Its Node floor is 22.12.0 and its `effect` peer range is `^4.1.6`, both the same as holdline's. Its one dependency is `commander` `^15.1.0`.

holdline has 12 commands: `check`, `init`, `prune` and `raise` for each of `oxlint`, `tsconfig` and `knip`. Its program declares 64 for a refused call and 70 for a defect, and all twelve commands share the codes 1 and 2. Each command's long help lists its codes in prose. The usage spec has no other trace of a command's codes.

The copy also shapes the tooling. `.oxlintrc.json` has two overrides for it, one of which allows `any` in two files. `knip.json` has two entries and two exclusions, and the boundaries have a `commands` scope. Nine of the ten entries of `oxlint-baseline.json` are the copy's.

holdline was run on the package beside the copy, and 80 calls were compared on exit code, stdout and stderr. These are all the differences:

- The package requires `exitLabels`, declared once on the program: one label per code, for every command that declares it. A command's `--help` shows its codes in a block of their own.
- The usage spec holds the codes as `exit_code` nodes, for the program and for each command. The reference generated from it gains an "Exit Status" table for the program, each group and each command.
- A stray lone `-` is still refused with 64, but the message calls it an argument too many instead of an unknown option.

The rest is the same. `--json-schema` is byte for byte the same when the declared codes are. `--base -` and `--reason -` are refused with 64 as before, and the attached forms `--base=-` and `--reason=-` do not change. The package also asks for a description of each variable a command reads, but holdline reads none.

holdline compiles against the package with no type error, and the package exports everything holdline imports. All 117 cases of its conformance suite hold with the versions of `effect` and `commander` that holdline installs. With the import paths changed and the labels added, 637 of the 638 tests under `src/cli` pass. The one that fails checks that the usage spec is fresh, and passes once the spec is regenerated.

Ground read:

- `docs/briefs/command-contract-package.md` — The brief, with its settled points and its state on 2026-12-28.
- `https://github.com/lbdremy/command-contract (tag v0.1.0)` — The package, read and tried before approval: holdline at main f7e105334 was run on the published 0.1.0 beside the copy, and 80 calls were compared on exit code, stdout and stderr. The differences in this spec are the ones measured there.
- `src/commands/contract/` — The copy's contract side: command.ts and define.ts (the named `any`s, requiredOf), usage.ts (writes no exit code node per command), catalogue.ts (writes each command's `verdicts` codes in --json-schema), and the conformance suite, which takes a runner and judges it on commands of its own.
- `src/commands/commander/` — The copy's runner. undeclared.ts reads a lone `-` as an option, except after a repeatable flag; run.ts holds the refusal texts.
- `src/commands/testing/` — Test helpers: boundedSpawn, renameTodo and the property harness. Only the harness is used outside the copy, by src/contracts/formats.property.test.ts.
- `src/cli/main.ts` — Imports processIo, runner, defineProgram and usageSpec from the copy; sends the root help to stderr by replacing `out` and `argv` of the process handed to the runner.
- `src/cli/oxlint.command.ts, src/cli/tsconfig.command.ts, src/cli/knip.command.ts` — The 12 commands: `check`, `init`, `prune` and `raise` for each tool. None declares a positional argument, a stdin source or an environment variable. All twelve share the verdict codes 1 and 2.
- `src/cli/verdicts.contract.ts` — The shared verdicts: 2 when refused, 1 when the answer is not ok, else 0.
- `src/core/*/{init,prune,raise}.command.ts` — What these commands answer. Only `oxlint init` and `oxlint raise` can answer not ok without a refusal, through a directive that names no rule.
- `src/cli/base.command.ts` — The preflight; it imports PreflightRefused and PreflightCall from the copy and repeats the library's text for a required option.
- `src/cli/main.test.ts` — Holds holdline.usage.kdl and docs/cli/reference.md fresh. Help and --json-schema are checked in part, not byte for byte.
- `src/cli/onlyHoldlineNamed.test.ts` — Checks that the copy names no other project; its subject goes with the copy.
- `.oxlintrc.json, knip.json, steme.unit.json, standard/steme.standard.json, oxlint-baseline.json` — What names the copy: two Oxlint overrides, two Knip entries and two Knip exclusions, the `commands` scope and its imports, nine of the ten baseline entries. No tsconfig file names it, and phax.json only runs `steme audit`.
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
- **Exit label** — The short, general text that says what an exit code means. holdline declares one per code, once for the whole program, and it is the same for every command that declares the code: 0 is `done: nothing fails, or the file is written`, 1 is `something fails`, 2 is `refused: an input cannot be used`.
- **Named difference** — A change of holdline's output or exit codes that this spec's Surface section shows.
- **Conformance suite** — The library's own cases, which prove that a runner applies what commands declare. It takes a runner and judges it on sample commands, not on holdline's 12.

## 5. Functional requirements

### 5.1 The package as a dependency

The holdline package SHALL declare `@lbdremy/command-contract` at exactly `0.1.0` among its runtime dependencies.

### 5.2 No copy of the library

The holdline repository SHALL hold no copy of the command library, its tests or its test helpers.

### 5.3 The same command line

WHEN holdline is given a call for which this spec names no difference THE system SHALL answer with the exit code, stdout and stderr that the copy gave for that call.

### 5.4 A command's exit codes in the usage spec

WHEN `holdline --usage` runs THE system SHALL write, for each command, one `exit_code` node with its exit label for 0 and one for each declared code of that command, as the last nodes of the command's block.

### 5.5 The program's exit codes in the usage spec

WHEN `holdline --usage` runs THE system SHALL write the program's 64 and 70 as two `exit_code` nodes at the root, in place of the "Exit codes:" text.

### 5.6 Exit codes in a command's help

WHEN `--help` is asked of a command THE system SHALL print, after its options and before its examples, an "Exit codes:" block with the exit label of 0 and of each declared code of that command.

### 5.7 Only the codes a command can answer

Each holdline command SHALL declare exactly the codes other than 0 and 64 that its help's detailed list holds.

### 5.8 The reference follows the usage spec

The committed command reference SHALL be what the pinned `usage` CLI writes from the committed usage spec.

### 5.9 A stray lone dash

IF a call gives a lone `-` where the command takes no argument THEN the system SHALL refuse the call with exit code 64 before the command runs.

### 5.10 The package's conformance suite

holdline's test suite SHALL run the package's conformance suite against the runner that runs holdline's program, and fail on any case that does not hold.

### 5.11 holdline installs with the package

WHEN the packed holdline is installed in an empty project with npm THE system SHALL install and answer its commands on the lowest Node version it declares.

### 5.12 No exception left for the copy

The configurations of Oxlint, Knip and the boundaries SHALL hold no entry, exclusion, override or scope for the copy.

### 5.13 The copy's accepted findings go

holdline's Oxlint baseline SHALL hold no entry for a file of the copy, and no entry that it did not hold before this change.

### 5.14 Where the package may be imported

IF code other than the command definitions, the program's composition or the tests imports the package THEN the boundaries gate SHALL fail.

### 5.15 The formats' properties keep their report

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

### cli: holdline <tool> <command> --help — normative

Summary: The help of each command now sums up its exit codes in a short block after its options, beside the detailed list its text already gives.

before:

    $ holdline oxlint check --help
    …
    Options:
      --base <ref>  …
      --json        …

    Examples:
      …

after:

    $ holdline oxlint check --help
    …
    Options:
      --base <ref>  …
      --json        …

    Exit codes:
      0  done: nothing fails, or the file is written
      1  something fails
      2  refused: an input cannot be used

    Examples:
      …

### file: holdline.usage.kdl — normative

Summary: The usage spec that `holdline --usage` prints now holds the exit codes of the program and of each command as nodes a tool can read, each with what it means.

before:

    min_usage_version "1.0.0"
    after_long_help "Exit codes:\n  64  refused: …\n  70  defect: …"
    …
        cmd check help="…" long_help="…" {
            example "… | holdline oxlint check --base origin/main"
            …
        }

after:

    min_usage_version "1.0.0"
    exit_code 64 "refused: an unknown command, an undeclared argument or option, an input that does not decode"
    exit_code 70 "defect: what no command declared, a bug"
    …
        cmd check help="…" long_help="…" {
            example "… | holdline oxlint check --base origin/main"
            …
            exit_code 0 "done: nothing fails, or the file is written"
            exit_code 1 "something fails"
            exit_code 2 "refused: an input cannot be used"
        }

### file: docs/cli/reference.md — normative

Summary: The command reference shows an exit status table for the program, each group and each command, with the program's codes first and then the command's own.

before:

    ## `holdline oxlint check`
    …

after:

    ## `holdline oxlint check`
    …
    ### Exit Status

    | Code | Meaning |
    | ---- | ------- |
    | `64` | refused: an unknown command, an undeclared argument or option, an input that does not decode |
    | `70` | defect: what no command declared, a bug |
    | `0` | done: nothing fails, or the file is written |
    | `1` | something fails |
    | `2` | refused: an input cannot be used |
    …

### cli: holdline --json-schema — indicative

Summary: The contracts of `oxlint prune`, `tsconfig init`, `tsconfig prune`, `tsconfig raise`, `knip init`, `knip prune` and `knip raise` no longer announce exit code 1, which these commands never answer.

before:

    $ holdline --json-schema | jq -c '.commands[] | select(.name == ["knip","prune"]) | .verdicts'
    [1,2]

after:

    $ holdline --json-schema | jq -c '.commands[] | select(.name == ["knip","prune"]) | .verdicts'
    [2]

### cli: a lone - in a call — normative

Summary: A stray `-` is still refused with 64, and the message now calls it an argument too many instead of an unknown option.

before:

    $ holdline knip check -
    error: unknown option '-'
    Run `holdline --help` for usage.
    $? = 64

after:

    $ holdline knip check -
    error: too many arguments: -
    Run `holdline --help` for usage.
    $? = 64

## 7. Non-goals

- Writing the commands' manuals, or using the package's help topics: the manuals are the next ROADMAP item.
- Any change to the package. A gap found in it is written down for its repository, never patched or worked around by a private copy in holdline.
- Exit labels of a command's own: 0.1.0 takes one label per code for the whole program, and this change does not wait for a version that takes more.
- Removing the detailed exit code lists from the commands' long help, although the help and the reference will then say the codes twice.
- New commands, options or formats, and any change to the stamped answers or the JSON Schemas under `json/`.
- Following later versions of the package: this change pins 0.1.0.
- Paying off `isolatedDeclarations`.

## 8. Acceptance criteria

### The manifest

Given holdline's `package.json`, when its runtime dependencies are read, then `@lbdremy/command-contract` is `0.1.0` with no range, and `commander` is not listed. (refs §5.1)

### The copy is gone

Given the repository after the change, when its files and imports are listed, then there is no file under `src/commands/`, and no file of `src/` imports from it. (refs §5.2)

### Answers kept

Given the exit code, stdout and stderr recorded from the copy before the change for `--help` at the root, for every group and for every command, `--version`, no argument, `--json-schema`, an unknown command and an unknown option with and without `--json`, `--usage --colour`, a `check` without `--base` in a git repository, `oxlint check` with `--base -` and `--base=-`, and `oxlint raise` with `--reason -` and `--reason=-`, when the same calls run on the package, then every one is byte for byte the same, except the "Exit codes:" block added to each command's `--help`, the seven `verdicts` lists shown for `holdline --json-schema`, and the stderr of `--base -` and `--reason -`, whose first two lines become the missing value, then `error: too many arguments: -`. (refs §5.3)

### Commands behave as before

Given holdline's existing tests of the `oxlint`, `tsconfig` and `knip` commands, when they run on the package, then they all pass with no expectation changed. (refs §5.3)

### Exit codes written

Given holdline's 12 commands, when `holdline --usage` runs, then each command has, as the last nodes of its block, one `exit_code` node for 0 and for each of its declared codes and no other, labelled `done: nothing fails, or the file is written` for 0, `something fails` for 1 and `refused: an input cannot be used` for 2, and the output equals the committed `holdline.usage.kdl` below its header. (refs §5.4)

### Program codes written

Given holdline's program, when `holdline --usage` runs, then the root has `exit_code 64 "refused: an unknown command, an undeclared argument or option, an input that does not decode"` and `exit_code 70 "defect: what no command declared, a bug"`, has no `after_long_help`, and `min_usage_version` is still `"1.0.0"`. (refs §5.5)

### Exit codes in help

Given `holdline oxlint check`, which declares 1 and 2, and `holdline knip prune`, which declares 2, when each runs with `--help`, then the "Exit codes:" block stands after the options and before the examples, with the labels of 0, 1 and 2 for the first and of 0 and 2 for the second. (refs §5.6)

### Declared codes match the help

Given each command's declared codes and the detailed list of exit codes in its long help, when the two are compared, leaving out 0 and 64, then they are the same: 1 and 2 for the three `check` commands, `oxlint init` and `oxlint raise`, and 2 alone for the other seven. (refs §5.7)

### Reference fresh

Given the committed `holdline.usage.kdl`, when the pinned `usage` CLI generates the reference from it, then the result equals the committed `docs/cli/reference.md`, which holds an "Exit Status" table for the program, each group and each command. (refs §5.8)

### Stray dash refused

Given a git repository with a baseline, when `holdline knip check - --base HEAD` runs, then it exits 64, stdout is empty, stderr's first line is `error: too many arguments: -`, and no file is changed. (refs §5.9)

### Conformance held

Given the conformance suite from `@lbdremy/command-contract/conformance` and the runner holdline's program is run with, when holdline's tests run, then every case holds, and a case that does not hold fails the tests with its id and its reason. (refs §5.10)

### Packed and installed

Given the packed tarball and an empty project on Node 22.12.0, when `scripts/package/verify.sh` runs, then it passes with `@lbdremy/command-contract` in place of `commander` in the expected dependencies, and `holdline --version` prints the package's version. (refs §5.11, §5.1)

### Configurations clean

Given `.oxlintrc.json`, `knip.json`, `steme.unit.json` and `standard/steme.standard.json`, when they are searched for `src/commands` and for the library's `commands` scope, then nothing is found, `typescript/no-explicit-any` is turned off for no file, and `pnpm lint`, `pnpm knip` and `steme audit` pass. (refs §5.12)

### Lint baseline lowered

Given `oxlint-baseline.json`, which held ten entries, when it is pruned after the copy is deleted, then it holds one entry, the one for `src/contracts/history.test.ts`, with its reason unchanged. (refs §5.13)

### Import refused elsewhere

Given an import of `@lbdremy/command-contract` added to a file of `src/core/`, and another added to a renderer of `src/cli/`, when `steme audit` runs, then it fails naming each import, and it passes once both are removed. (refs §5.14)

### Property failure reported

Given a property of `src/contracts/formats.property.test.ts` made false, when the tests run, then they fail, and the message holds the seed, the path and the shrunk counter-example. (refs §5.15)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-unread — The package could not be read while this spec was written, so its list of differences rests on the brief. When is the list checked against the package's 0.1.0?

- before-approval — Before approval: the package's tag `v0.1.0` is compared with the copy, and this spec is revised with what is found — abandons: Approving and planning this spec as it stands today.
- in-the-run — During the run: the first phase records the copy's answers, and any difference the spec does not name stops the run — abandons: An approval that covers the whole change of surface: the maintainer would meet new differences in the middle of the run.

Recommendation: before-approval — The brief asks the spec to name each difference, and this one cannot claim it does. Reading the package costs little and comes before the only gate where the maintainer judges the surface. The points to check are listed in the planning note.

Decision: before-approval — by operator (Rémy Loubradou), 2026-12-28
Why: The published 0.1.0 was read and tried before approval: 80 calls compared, and the spec revised with every difference. Advocate: The strongest case for in-the-run: the first phase would compare the package with the very code the run changes, so the check could not go stale between approval and the run. Principles: S1, E0. Reversibility: cheap. Revised: none.

### q-code-one — Seven commands declare exit code 1 through the shared verdicts but never answer it, and their help does not list it. The package asks for a label for every declared code. What happens to that code?

- declare-true — Each command declares only the codes it can answer; the seven drop 1 — abandons: The safety net of the shared verdicts: if a bug made one of these seven answer not ok, it would exit 0. Their `verdicts` in `--json-schema` also change.
- label-shared — All twelve keep 1 and 2, and the seven get a label for 1 — abandons: A truthful reference: it would list a code the command never answers, next to a help text that leaves it out.

Recommendation: declare-true — The label would be read by every person and agent who opens the reference, and it would contradict the text above it. The lost safety net covers a case the core cannot produce today, since these commands build their answers with every failure list empty. If this is not acceptable, label-shared leaves `--json-schema` unchanged.

Decision: declare-true — by operator (Rémy Loubradou), 2026-12-28
Why: A script or an agent reads the list of codes to decide how to react, so it must be true. The seven commands declare 0 and 2 only. Advocate: The strongest case for label-shared: every command keeps the same verdicts, so a bug that made one of the seven answer not ok would still exit 1 instead of passing as success. Principles: S1, C5, E0. Reversibility: cheap. Revised: none.

### q-dash-value — Today `--base -` and `--reason -` are refused with 64 as a missing value, while `--base=-` and `--reason=-` are accepted. If the package takes a lone `-` as a value, does holdline follow it?

- follow — Follow the package: the spaced form is read as the attached one — abandons: The refusal of `raise --reason -`: it would write entries whose reason is `-`. `check --base -` would exit 2 instead of 64.
- keep-refusal — holdline refuses the spaced form itself, as today — abandons: One reading of the call: holdline would parse the arguments a second time ahead of the library, to tell the spaced form from the attached one.

Recommendation: follow — The attached form already accepts `-`, so the refusal protects nothing today. Keeping it would put argument parsing back in holdline just as the library leaves it.

Decision: follow — by operator (Rémy Loubradou), 2026-12-28
Why: 0.1.0 refuses `--base -` and `--reason -` as the copy did, so there is nothing to build. Advocate: The strongest case for keep-refusal: holdline would hold the refusal of `raise --reason -` whatever a later version of the package reads, so no entry could get `-` as its reason by the spaced form. Principles: S1, S4. Reversibility: cheap. Revised: none.

### q-protected — The files that name the copy (`.oxlintrc.json`, `knip.json`, `steme.package.json`, `standard/`) are protected paths, and the gates fail if the copy goes without them. Who edits them?

- maintainer-closes — The maintainer first allows the package in the boundaries; the run moves holdline to the package and leaves the copy unused; the maintainer then deletes the copy and its exceptions in a closing commit of the same pull request — abandons: A run that finishes the change: the deletion is done by hand and is judged by `pnpm check:full` and CI, not by a phase's gate.
- lift-for-run — The plan lifts protection on these files for the run, and the maintainer restores it after — abandons: The protection of the checks while an agent writes code. A phase could loosen the lint, dead-code or boundary rules that judge it, and `.oxlintrc.json` also names the plugin code Oxlint loads and runs.

Recommendation: maintainer-closes — Lifting is a security loss: an agent could edit files that decide what another command runs. The closing commit only deletes, so it is short to write and to review.

Decision: maintainer-closes — by operator (Rémy Loubradou), 2026-12-28
Why: The protected files stay protected during the run. The copy and its exceptions are deleted in a closing commit of the same pull request, outside the run. Advocate: The strongest case for lift-for-run: the run would finish the whole change, and a phase's gate would judge the deletion together with the code that replaces the copy. Principles: S1, C2, C4. Reversibility: cheap. Revised: none.

### q-harness — The copy's property harness is used by one test of holdline's own, `src/contracts/formats.property.test.ts`. What replaces it?

- fast-check — The test calls fast-check directly, as holdline's other property tests do — abandons: The fixed seed, the `PROPERTY_RUNS` deep pass and the ready-made replay command for the formats' properties.
- move-harness — The harness and its tests move beside the formats' tests — abandons: A clean end to the copy: about 260 lines of it stay for one test file and must be rewritten to pass every Oxlint rule the copy was excused from.

Recommendation: fast-check — Thirteen other test files already use fast-check directly, and its own failure report gives the seed, the path and the counter-example. The harness was the library's tool, not holdline's.

Decision: fast-check — by operator (Rémy Loubradou), 2026-12-28
Why: The other property tests already call fast-check directly, and its report is enough to replay a failure. Advocate: The strongest case for move-harness: the formats are what holdline promises to read forever, and a fixed seed, a deep pass and a ready-made replay command make their failures reproducible. Principles: S1, C1, S4. Reversibility: cheap. Revised: none.

### q-boundary — Which code may import the package once the `commands` scope is gone?

- narrow — The command definitions, the program's composition and the tests, which are the only ones that import the copy today — abandons: The command line's contract files' present right to import the library; one that needs it later needs a change by the maintainer.
- as-today — The same places as the `commands` scope today, the contract files included — abandons: A boundary that says what is true: it keeps a permission that no file uses.

Recommendation: narrow — The guardrails start at their strictest, and nothing has to change in the code to hold the narrower rule.

Decision: narrow — by operator (Rémy Loubradou), 2026-12-28
Why: The boundary says what is true: only the command definitions, the program's composition and the tests import the package. Advocate: The strongest case for as-today: the contract files hold output shapes and verdicts, so one may soon need the library, and keeping the present permission avoids a change to a protected file. Principles: S1, C2. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The dependency is `@lbdremy/command-contract` at exactly 0.1.0, from npm, and `src/commands/` is deleted.
- The surface stays as it is, except for the named differences. They are complete: nothing else differed in the 80 calls compared.
- General exit labels, on 0.1.0 (the maintainer, 2026-12-28), rather than waiting for a version with labels per command. They are declared once, on the program: 0 is `done: nothing fails, or the file is written`, 1 is `something fails`, 2 is `refused: an input cannot be used`. The detailed list in each command's help stays beside them.
- `min_usage_version` stays 1.0.0, and usage CLI 7.4.1, the pinned version, reads the `exit_code` nodes and renders the "Exit Status" tables.
- `--base -` and `--reason -` stay refused with 64, because the package refuses them as the copy did. holdline adds nothing for it.
- The conformance suite judges a runner on its own sample commands, as the copy's does today. "Against holdline's program" in the brief is read as: against the runner that program is run with.
- The rule that a variable needs a description, and the `env` nodes, change nothing for holdline: no command and no program setting reads a variable.
- The two Oxlint overrides, the named `any`s included, leave with the copy, as do the Knip entries and exclusions, the `commands` scope, nine baseline entries and `src/cli/onlyHoldlineNamed.test.ts`.
- `boundedSpawn`, `renameTodo`, the argument generators and the runner's own tests leave with the copy; holdline uses none of them. holdline then relies on the package's own tests and on the conformance suite for the runner.
- For holdline, the ROADMAP item "The copy's remaining hidden assertions" closes with the deletion: every place it names is in the copy. `requiredOf` is still in the package with an overload looser than its signature. That is written down for the package's repository and does not hold this change.
- `src/cli/testing/typeEscapes/unwiredOxlintrc.jsonc.fixture` also names the copy. It is a snapshot of the configuration before the plugin was wired, and it stays as it is.

Left open:

- q-unread is answered by the facts: the package was read and tried before approval, and this revision carries what was found. It stays listed only because a revision may not remove a question; the verdict to record is before-approval.
- q-dash-value no longer has an object: 0.1.0 does not take a lone `-` as a value. It stays listed for the same reason; the verdict follow records that holdline keeps the package's reading, with nothing to build.
- q-code-one: under general labels, label-shared would make the `--help` and the reference of the seven commands list `1  something fails`, though they never answer it. The requirement on declared codes and the `--json-schema` difference assume declare-true, and go if label-shared is chosen.
- q-protected: who edits the protected files. The file its text calls `steme.package.json` is now `steme.unit.json`.
- q-harness: what replaces the property harness. Twelve other test files now use fast-check directly, not thirteen.
- q-boundary: which code may import the package.

Constraints:

- 0.1.0 was published on 2026-12-28. It is installed only once it is past pnpm's minimum release age, with no bypass or exclusion unless the maintainer decides one.
- The copy's answers are recorded before any import changes, since help and `--json-schema` are not pinned byte for byte today.
- Every guardrail holds, with no baseline raised, no new override, and no `as`, `!` or `any`. A type of the package that does not fit is written down for the package.
- `skipLibCheck` is off, so the package's declarations are type-checked under holdline's options.
- `effect` must resolve to one instance shared with the package, since it is a peer dependency.
- `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated with `pnpm gen:usage-spec` and `pnpm gen:reference`, never edited by hand.
- `scripts/package/verify.sh` pins the dependency list and changes with the manifest.
- holdline's base preflight repeats the library's text for a missing required option. The package writes the same text today, and a later wording change must be caught there too.
- `pnpm check:full`, `pnpm build` with `pnpm package:verify`, and `steme audit` pass at the end.

## 11. Docs page

Page: docs/cli/reference.md

Reader: A person or an agent who wires holdline into a script or CI and branches on its exit code.

Example: ## `holdline knip prune`
…
### Exit Status

| Code | Meaning |
| ---- | ------- |
| `64` | refused: an unknown command, an undeclared argument or option, an input that does not decode |
| `70` | defect: what no command declared, a bug |
| `0` | done: nothing fails, or the file is written |
| `2` | refused: an input cannot be used |

## 12. Decision log

- 2026-12-28 q-unread decided before-approval — operator (Rémy Loubradou)
- 2026-12-28 q-code-one decided declare-true — operator (Rémy Loubradou)
- 2026-12-28 q-dash-value decided follow — operator (Rémy Loubradou)
- 2026-12-28 q-protected decided maintainer-closes — operator (Rémy Loubradou)
- 2026-12-28 q-harness decided fast-check — operator (Rémy Loubradou)
- 2026-12-28 q-boundary decided narrow — operator (Rémy Loubradou)
