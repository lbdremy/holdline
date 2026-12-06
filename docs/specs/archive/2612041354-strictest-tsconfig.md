---
status: Completed
date: 2026-12-04
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-06
  baseline: 77149bd
---
# The strictest tsconfig: holdline tsconfig check, init and prune

## 1. Context

holdline holds Oxlint's findings: `holdline oxlint check`, `prune` and `init` read Oxlint's JSON report on stdin, compare it with `oxlint-baseline.json`, and exit 0 (nothing fails), 1 (something fails) or 2 (no verdict, nothing written), with 64 for a refused call and 70 for a defect. `prune` starts from the baseline committed at `HEAD` (or `--base <ref>`, capped by `HEAD`'s), overwrites the file and exits 0; `init` writes the baseline once. Every entry carries a reason: `debt`, or a sentence saying why the exception stays. The formats are stamped (`$schema`, `$comment`), and a tool's report is read unstamped against a schema naming the tool versions accepted.

A TypeScript project's compiler options live in one or more `tsconfig.json` files, JSON with comments, often one extending another (holdline has `tsconfig.json`, and `tsconfig.test.json` and `tsconfig.build.json` that extend it). `tsc --showConfig -p <config>` prints the configuration TypeScript resolves for one of them, `extends` chains included, as JSON on stdout; TypeScript 7 (`tsc` 7.0.2) does.

The brief settles the strictest set: the union of phax's `tsconfig.json` (at `a5bbcf4`), steme's TypeScript pack (`tsconfig.strict`, `tsconfig.declarations`), phax's `type-escapes` brief and steme's `typescript-soundness-holes` brief. It is the `strict` family (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `strictBuiltinIteratorReturn`, `useUnknownInCatchVariables`, `alwaysStrict`); `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `allowUnreachableCode: false`, `allowUnusedLabels: false`; `verbatimModuleSyntax`, `isolatedModules`, `erasableSyntaxOnly`, `noUncheckedSideEffectImports`, `forceConsistentCasingInFileNames`, `skipLibCheck: false`; and, for a project that emits declarations, `declaration` and `isolatedDeclarations`. None of them may be weakened by a configuration that extends the one setting it.

holdline's own `tsconfig.json`, written on 3 December 2026 to be "at its strictest", already misses three of them: it lacks `erasableSyntaxOnly`, keeps `skipLibCheck: true`, and emits declarations without `isolatedDeclarations`.

Ground read:

- `docs/briefs/strictest-tsconfig.md` — The brief: `tsc --showConfig` piped into `holdline tsconfig check`; the strictest set as the union of four sources; exceptions in a baseline that only shrinks; `init` writes the options and keeps comments and layout. Leaves open the TypeScript versions, the configurations checked, the library case, the options outside the sources and the base branch.
- `ROADMAP.md` — `strictest-tsconfig` comes after `oxlint-baseline`, which brought the baseline's core; Oxlint's configuration and holdline's Oxlint plugin are later items of their own.
- `docs/specs/archive/2612031848-oxlint-baseline.md` — The pattern this spec repeats: a report on stdin, never running the tool; exit 0, 1, 2 (with 64 and 70); every failure in one answer; `check` never writes; `prune` from the baseline committed at a base (`HEAD` by default, `--base <ref>`), overwriting the file and exiting 0; `init` once; refusals write nothing.
- `docs/oxlint.md` — How the Oxlint commands answer today, and that `prune` is capped by `HEAD`'s baseline when `--base` names another commit.
- `docs/formats.md` — The stamped formats: a written format carries `$schema` and `$comment`, a tool's report is read unstamped against a schema naming the tool versions accepted; each format has a JSON Schema under `json/`.
- `src/contracts/checkAnswer.ts` — `check-answer` at 0.1.0 is Oxlint-shaped: `tool` is the literal `oxlint`, its failures are counted per file, rule and kind.
- `src/core/baseline/entries.logic.ts` — The shared baseline core: entries named by file, rule and kind with a count and a reason; `debt` as the reason of an exception to be paid.
- `tsconfig.json` — holdline's own configuration, written 3 December 2026 to be at its strictest: it lacks `erasableSyntaxOnly`, sets `skipLibCheck: true`, and sets `declaration: true` without `isolatedDeclarations`.
- `tsconfig.test.json` — A configuration that extends `tsconfig.json` and adds `noEmit` and `rootDir`: the case of several configurations, one beneath another.
- `tsconfig.build.json` — A third configuration of the same project, extending `tsconfig.json`.
- `docs/briefs/shrink-against-base.md` — The check of a baseline against the git base, part of `check` once it lands; not yet written.
- `docs/briefs/npm-release.md` — The runtime dependencies are `effect`, `commander`, `oxc-parser`, and nothing else without a reason in that brief: the JSONC editor must be named there.
- `package.json` — TypeScript ^7.0.2 is a dev dependency; `exports` has `./schemas` and `./json/*`.

## 2. Problem

A baseline is only as strong as the rules under it, and the compiler's options are the first of those rules. Each TypeScript release adds some (`noUncheckedSideEffectImports` and `strictBuiltinIteratorReturn` in 5.6, `erasableSyntaxOnly` in 5.8), `strict` turns most of them on not at all, and nothing tells a project its configuration fell behind: holdline's own fell behind within a day of being written.

Nothing holds the configuration either. phax's protected paths stop a phase from loosening `tsconfig.json`, but not a maintainer's change that drops an option by mistake, not a test configuration that extends the strict one and turns `strict` off, and not a project without phax. A looser option today is a silent edit: there is no list of the options a project turned off on purpose, no reason beside each, and no check that fails when one more is added.

Reading the resolved configuration from a pipe brings the risks the Oxlint port met: nothing on stdin, garbage, tsc's error text, a configuration from another file than the one named, or a field that moved in a TypeScript release. Read naively, each looks like a configuration with nothing looser.

## 3. Product goal

A project pipes `tsc --showConfig` into `holdline tsconfig check` for each of its configurations and learns, against the strictest set of the TypeScript it runs, every option that is looser and is not an exception its committed baseline accepts with a reason: such an option, an exception the configuration no longer needs, and an exception without a reason fail the check. `init` adds the options a configuration lacks, keeping its comments and layout, and records as `debt` the ones it turned off; `prune` drops the exceptions no longer needed; nothing else writes the baseline. A configuration holdline cannot trust is refused, never read as one with nothing looser.

> An option looser than the strictest stands only because an entry with its reason accepts it, and nothing holdline is given makes the configuration or the baseline looser.

## 4. Terminology

- **Resolved configuration** — What `tsc --showConfig -p <config>` prints for one configuration, `extends` chains included, piped on stdin. holdline reads its `compilerOptions` and ignores every other field.
- **Configuration** — One TypeScript configuration file of the project (`tsconfig.json`, `tsconfig.test.json`, …), named by `--project <path>`, relative to the folder holdline runs in; `tsconfig.json` when not given.
- **Strictest set** — The options of §6's table, each with its strictest value, that the running TypeScript knows. `isolatedDeclarations` is in it only for a configuration that emits declarations.
- **Running TypeScript** — The TypeScript version the set is chosen for: the `typescript` package installed where holdline runs, or the version given by `--typescript <version>`.
- **Effective value** — The value an option has in the resolved configuration: the value it sets; for a member of the `strict` family it does not set, the value of `strict`; otherwise the running TypeScript's default for that option.
- **Looser** — An option of the strictest set whose effective value is not its strictest value.
- **Emits declarations** — A resolved configuration whose `declaration` or `composite` is true.
- **Baseline** — `tsconfig-baseline.json`, committed at the root of the project: the configurations holdline holds, and the looser options each one accepts, as entries.
- **Listed configuration** — A configuration named in the baseline's `configs`: `init` has been run for it.
- **Entry** — One accepted exception: a configuration, an option and a reason. There is at most one entry per configuration and option.
- **Stale entry** — An entry whose option is no longer looser in its configuration, or is not in the strictest set of the running TypeScript.
- **Reason** — `debt`, to be paid by turning the option on, or a sentence saying why the option stays looser.
- **Base** — The commit whose committed `tsconfig-baseline.json` `prune` starts from: `HEAD` by default, or the commit named by `--base <ref>`. The working copy of the file is never the base.

## 5. Functional requirements

### 5.1 The configuration comes from stdin

The system shall read the resolved configuration from stdin for `holdline tsconfig check`, `prune` and `init`, and shall never run `tsc`.

### 5.2 No configuration, no verdict

IF stdin is a terminal, is empty, is not JSON, or is JSON that is not a resolved configuration THEN the system SHALL exit 2, naming which, and write no file.

### 5.3 A field that moved is named

IF an option of the strictest set holds another type than a boolean in the resolved configuration, or `compilerOptions` is missing or not an object, THEN the system SHALL exit 2, naming the field's path and the `tsc` versions the resolved-configuration schema accepts, and write no file.

### 5.4 The named configuration is read

IF the configuration named by `--project` does not exist or is not JSON with comments THEN the system SHALL exit 2, naming the file, and write no file.

### 5.5 The pipe is the named configuration

IF a boolean compiler option that the named configuration sets itself has another value in the resolved configuration THEN the system SHALL exit 2, naming the option, both values and the file, and write no file.

### 5.6 The running TypeScript

IF `--typescript` is not given and no `typescript` package is installed where holdline runs THEN the system SHALL exit 2, naming `--typescript`, and write no file.

### 5.7 The set of the running TypeScript

The system shall hold the resolved configuration to the strictest set of the running TypeScript, asking no option that version does not know, using the newest set it ships for a newer version, and naming the version in every answer.

### 5.8 Effective values

The system shall judge each option of the strictest set by its effective value, so that `strict: true` satisfies every member of the `strict` family the resolved configuration does not set otherwise.

### 5.9 Declarations asked of what emits them

WHILE a resolved configuration emits declarations THE system SHALL ask `isolatedDeclarations: true` of it.

### 5.10 A looser option without an entry fails

WHEN an option is looser in the resolved configuration and the baseline has no entry for that configuration and option THE system SHALL make `check` exit 1, naming the configuration, the option, its effective value and its strictest value.

### 5.11 A stale entry fails

WHEN an entry of the checked configuration is stale THE system SHALL make `check` exit 1, naming the entry and `holdline tsconfig prune`.

### 5.12 An entry without a reason fails

IF an entry of the checked configuration has a reason that is empty or only whitespace THEN `check` SHALL exit 1, naming the entry.

### 5.13 Every failure in one answer

The system shall report every looser option, stale entry and entry without a reason of a `check` run in one answer, not the first one only.

### 5.14 Nothing looser passes

WHEN every looser option has its entry, no entry is stale and every entry has a reason THE system SHALL make `check` exit 0, naming how many exceptions the configuration has and how many are `debt`.

### 5.15 check never writes

The `check` command shall never write a file, neither the baseline nor a configuration.

### 5.16 A configuration not listed

IF `check` or `prune` runs for a configuration the baseline does not list, or no baseline exists, THEN the system SHALL exit 2, naming the configuration and `holdline tsconfig init`, and write no file.

### 5.17 A baseline holdline cannot read

IF the baseline read fails to parse as `tsconfig-baseline`, or holds two entries for the same configuration and option, THEN the system SHALL exit 2, naming the failure's kind and message or the repeated entry, and write no file.

### 5.18 init adds the absent options

WHEN `init` runs for a configuration the baseline does not list THE system SHALL add to the named configuration's `compilerOptions`, at its strictest value, every option of the strictest set that the resolved configuration does not set and whose effective value is looser, writing `"strict": true` instead of the `strict` family's members when the resolved configuration sets no `strict`.

### 5.19 init records what was turned off as debt

WHEN `init` runs for a configuration the baseline does not list THE system SHALL list the configuration in the baseline and write one entry with the reason `debt` for every option the resolved configuration sets to a looser value, a member of the `strict` family counting as set when `strict` is set.

### 5.20 init keeps the configuration's text

The `init` command shall leave every byte of the named configuration outside the options it adds unchanged, its comments, trailing commas, order and indentation included.

### 5.21 init beside other configurations

WHEN `init` runs for a configuration the baseline does not list and the baseline exists THE system SHALL add that configuration and its entries and leave every other configuration's entries unchanged.

### 5.22 init refuses a listed configuration

IF `init` runs for a configuration the baseline already lists THEN the system SHALL exit 2, naming `holdline tsconfig prune`, and leave the baseline's and the configuration's bytes unchanged.

### 5.23 prune starts from the base

WHEN `prune` runs THE system SHALL read the baseline committed at the base, `HEAD` unless `--base <ref>` names another commit, capped by the baseline committed at `HEAD`, and never the working copy of the file.

### 5.24 prune drops stale entries

WHEN `prune` runs THE system SHALL drop the stale entries of the checked configuration, keep every other entry with its reason and every listed configuration, add no entry and overwrite the baseline file with the result.

### 5.25 prune's exit

WHEN `prune` has written the baseline THE system SHALL exit 0, whether or not it dropped anything and whatever is looser or without a reason, and report none of these.

### 5.26 The baseline as written

The system shall write the baseline in the current shape of `tsconfig-baseline`, with its `$schema` and `$comment` first, its configurations ordered, and its entries ordered by configuration and option.

### 5.27 The answer under --json

WHERE `--json` is given THE system SHALL answer `check`, `prune` and `init` with one stamped answer document on stdout, a refusal included, with the exit code it gives without `--json`.

### 5.28 The formats in the door

The system shall expose `tsconfig-baseline` as a written format and `tsconfig-resolved` as a read format through `holdline/schemas`, each with its JSON Schema reachable as `holdline/json/<format>.schema.json`.

## 6. Surface

### cli: holdline tsconfig check — normative

Summary: Piping `tsc --showConfig` into `holdline tsconfig check` fails the build on any compiler option looser than the strictest that the baseline does not accept with a reason.

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig check
    ✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (2 exceptions, 1 debt)
    $? = 0

    $ tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json
    ✗ looser than the strictest for TypeScript 7.0.2
      tsconfig.test.json  noUnusedLocals        false   strictest: true
      tsconfig.test.json  isolatedDeclarations  false   strictest: true (declarations are emitted)
    ✗ no longer needed — run `holdline tsconfig prune`
      tsconfig.test.json  skipLibCheck
    ✗ without a reason
      tsconfig.test.json  erasableSyntaxOnly
    $? = 1

    $ printf '' | holdline tsconfig check
    ✗ no configuration on stdin: pipe `tsc --showConfig -p tsconfig.json` into `holdline tsconfig check`
    $? = 2

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig check --project tsconfig.test.json
    ✗ tsconfig.test.json sets noEmit: true; the piped configuration has noEmit: false. Pipe `tsc --showConfig -p tsconfig.test.json`.
    $? = 2

### cli: holdline tsconfig init — normative

Summary: A project adopting holdline runs `holdline tsconfig init` once per configuration: the options it lacks are added, and the ones it turned off are recorded as `debt`.

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig init
    ✓ tsconfig.json: added erasableSyntaxOnly, isolatedDeclarations (TypeScript 7.0.2)
    ✓ wrote tsconfig-baseline.json: tsconfig.json with 1 exception, each with the reason `debt`
      skipLibCheck
      Run `tsc` and fix what the added options reveal.
    $? = 0

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig init
    ✗ tsconfig-baseline.json already holds tsconfig.json; `init` runs once per configuration. Run `holdline tsconfig prune` to lower it.
    $? = 2

### cli: holdline tsconfig prune — normative

Summary: After turning an option back on, `holdline tsconfig prune` drops the exception from the committed baseline and erases anything added since.

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig prune
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  skipLibCheck
    $? = 0

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base origin/main
    ✓ pruned tsconfig-baseline.json from origin/main: tsconfig.json, 0 dropped
    $? = 0

### file: tsconfig-baseline.json — normative

Summary: The committed baseline names the configurations holdline holds and each compiler option a configuration keeps looser than the strictest, with why.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/tsconfig-baseline.schema.json",
      "$comment": "Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.",
      "configs": ["tsconfig.json", "tsconfig.test.json"],
      "entries": [
        { "config": "tsconfig.json", "option": "isolatedDeclarations", "reason": "debt" },
        { "config": "tsconfig.json", "option": "skipLibCheck", "reason": "A dependency's declarations do not compile under exactOptionalPropertyTypes until its next release." }
      ]
    }

### cli: the strictest set — normative

Summary: A user sees which compiler options holdline asks for, at which value, and from which TypeScript release each is asked.

    option                              strictest  asked from TypeScript
    noImplicitAny                       true       always
    strictNullChecks                    true       always
    strictFunctionTypes                 true       always
    strictBindCallApply                 true       always
    strictPropertyInitialization        true       always
    strictBuiltinIteratorReturn         true       5.6
    useUnknownInCatchVariables          true       4.4
    alwaysStrict                        true       always
    noUncheckedIndexedAccess            true       4.1
    exactOptionalPropertyTypes          true       4.4
    noPropertyAccessFromIndexSignature  true       4.2
    noImplicitOverride                  true       4.3
    noImplicitReturns                   true       always
    noFallthroughCasesInSwitch          true       always
    noUnusedLocals                      true       always
    noUnusedParameters                  true       always
    allowUnreachableCode                false      always
    allowUnusedLabels                   false      always
    verbatimModuleSyntax                true       5.0
    isolatedModules                     true       always
    erasableSyntaxOnly                  true       5.8
    noUncheckedSideEffectImports        true       5.6
    forceConsistentCasingInFileNames    true       always
    skipLibCheck                        false      always
    isolatedDeclarations                true       5.5, when declaration or composite is true

### file: tsconfig.json — indicative

Summary: After `init`, the project's configuration gains the options it lacked, and every comment and line it had stays as it was.

before:

    {
      // The project's options.
      "compilerOptions": {
        "strict": true,
        "skipLibCheck": true, // a dependency's types fail
        "declaration": true,
      },
    }

after:

    {
      // The project's options.
      "compilerOptions": {
        "strict": true,
        "skipLibCheck": true, // a dependency's types fail
        "declaration": true,
        "noUncheckedIndexedAccess": true,
        "exactOptionalPropertyTypes": true,
        …
        "erasableSyntaxOnly": true,
        "isolatedDeclarations": true,
      },
    }

### cli: holdline tsconfig check --json — indicative

Summary: A script or an agent reads the verdict as one stamped document naming the TypeScript version and every looser option, stale entry and entry without a reason.

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig check --json
    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/check-answer.schema.json",
      "tool": "tsconfig",
      "command": "check",
      "ok": false,
      "typescript": "7.0.2",
      "config": "tsconfig.json",
      "looser": [{ "option": "erasableSyntaxOnly", "value": false, "strictest": true }],
      "stale": [{ "option": "skipLibCheck", "reason": "debt" }],
      "unreasoned": [],
      "baseline": { "entries": 2, "debt": 1 }
    }
    $? = 1

### file: json/tsconfig-resolved.schema.json — indicative

Summary: A user sees which `tsc` versions holdline reads the resolved configuration of, and which fields it relies on.

    $ jq .description json/tsconfig-resolved.schema.json
    "The configuration `tsc --showConfig` prints, as tsc 7.0.2 writes it. Read, never written; carries no stamp."

    # the field read
    {
      "compilerOptions": { "strict": true, "skipLibCheck": true, … },
      …
    }

### cli: holdline --help — indicative

Summary: `holdline --help` lists the three TypeScript configuration commands beside the Oxlint ones.

before:

    Commands:
      oxlint check   Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing
      oxlint prune   Rewrite oxlint-baseline.json from the base's, lowered to what the code has
      oxlint init    Write oxlint-baseline.json from Oxlint's report, once

after:

    Commands:
      oxlint check     Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing
      oxlint prune     Rewrite oxlint-baseline.json from the base's, lowered to what the code has
      oxlint init      Write oxlint-baseline.json from Oxlint's report, once
      tsconfig check   Compare tsc --showConfig on stdin with the strictest set and tsconfig-baseline.json; write nothing
      tsconfig prune   Rewrite tsconfig-baseline.json from the base's, without the exceptions no longer needed
      tsconfig init    Add the missing options to a configuration and list it in tsconfig-baseline.json, once

### package: holdline — indicative

Summary: Installing holdline brings the JSON-with-comments editor `init` writes configurations with.

before:

    "dependencies": { "commander": "^15.1.0", "effect": "^4.1.6", "oxc-parser": "^0.156.0" }

after:

    "dependencies": { "commander": "^15.1.0", "effect": "^4.1.6", "jsonc-parser": "^…", "oxc-parser": "^0.156.0" }

## 7. Non-goals

- The type errors the stricter options reveal: holding them is a baseline of the compiler's diagnostics, a brief of its own if wanted (`tsc` has no JSON report).
- What no compiler option closes (`typescript-soundness-holes`): the Oxlint rules and holdline's Oxlint plugin, for type predicates, assertion functions, `declare`, writable arrays, thrown errors, looser overload implementations and the definite-assignment `!`. Their briefs come later.
- Oxlint's configuration and any other tool's.
- Running `tsc`, resolving `extends` or reading TypeScript's defaults from its sources at run time: holdline reads the piped configuration and ships the set.
- Finding a project's configurations: each is piped in turn, named by `--project`; a configuration never piped is never checked.
- Options outside the strictest set (`target`, `module`, `lib`, `paths`, `types`, …): never judged, never written.
- Options outside the four sources (`libReplacement: false`, `checkJs`): not in the set unless the maintainer decides otherwise.
- Writing an option into a file other than the one named by `--project`, such as the configuration it extends.
- Comparing the configuration or the baseline with the git base: `shrink-against-base` covers `tsconfig-baseline.json` when it lands.
- A command that adds an entry to a listed configuration (an `accept`): only the maintainer adds one, by hand, with its reason.
- Changing holdline's own `tsconfig.json` or adding a gate that holds it: both are protected paths, the maintainer's decision, and the 'holdline holds itself' item.

## 8. Acceptance criteria

### A configuration at its strictest passes and writes nothing

Given a fixture project whose `tsconfig.json` sets every option of the strictest set at its strictest value, and a baseline listing `tsconfig.json` with no entry, when its resolved configuration is piped into `holdline tsconfig check --typescript 7.0.2`, then the exit is 0, the answer names TypeScript 7.0.2 and 0 exceptions, and neither the baseline's nor the configuration's bytes change. (refs §5.1, §5.14, §5.15, §5.7)

### holdline's own configuration is looser on three options

Given a fixture copy of holdline's `tsconfig.json` of 3 December 2026 and a baseline listing it with no entry, when `tsc` 7.0.2's resolved configuration of it is piped into `holdline tsconfig check`, then the exit is 1 and the one answer names exactly `erasableSyntaxOnly` (false, strictest true), `isolatedDeclarations` (false, strictest true) and `skipLibCheck` (true, strictest false), each with `tsconfig.json`. (refs §5.10, §5.9, §5.8, §5.13)

### strict covers its family unless a member is turned off

Given a configuration setting `strict: true` and every other option of the set at its strictest, then the same with `strictNullChecks: false` added, when each resolved configuration is piped into `holdline tsconfig check`, then the first exits 0 naming no member of the `strict` family, and the second exits 1 naming `strictNullChecks` only. (refs §5.8, §5.10)

### A configuration beneath that weakens an option fails

Given `tsconfig.json` at its strictest and `tsconfig.test.json` extending it with `noUnusedLocals: false`, both listed with no entry, when `tsc --showConfig -p tsconfig.json | holdline tsconfig check` and `tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json` run, then the first exits 0, and the second exits 1 naming `tsconfig.test.json`, `noUnusedLocals`, false and true. (refs §5.10, §5.4)

### An exception with its reason is accepted

Given `skipLibCheck: true` in `tsconfig.json` and an entry for `tsconfig.json`, `skipLibCheck` with a written reason, every other option at its strictest, when `holdline tsconfig check` reads its resolved configuration, then the exit is 0 and the answer names 1 exception and 0 debt. (refs §5.14)

### An exception no longer needed fails and names prune

Given an entry for `tsconfig.json`, `skipLibCheck` with `skipLibCheck: false` in the configuration, then an entry for `erasableSyntaxOnly` checked with `--typescript 5.7.3`, when `holdline tsconfig check` runs on each, then each exits 1, naming the entry and `holdline tsconfig prune`. (refs §5.11, §5.7)

### An exception without a reason fails

Given a configuration whose one looser option has an entry with the reason `"  "`, when `holdline tsconfig check` runs, then the exit is 1 and the answer names that entry as without a reason. (refs §5.12)

### Every failure in one answer, the same as JSON

Given a configuration with one looser option without an entry, one stale entry and one entry without a reason, when `holdline tsconfig check` runs with and without `--json`, then both exit 1; with `--json` stdout is one document whose first key is `$schema`, naming the TypeScript version and listing all three failures, each under its own key. (refs §5.13, §5.27)

### The set follows the running TypeScript

Given a configuration without `erasableSyntaxOnly` and otherwise at its strictest, listed with no entry, when `holdline tsconfig check` runs with `--typescript 5.7.3`, with `--typescript 9.0.0`, with no flag where `typescript` 7.0.2 is installed, and with no flag where no `typescript` is installed, then the first exits 0 naming 5.7.3; the second exits 1 naming `erasableSyntaxOnly` and the newest set holdline ships; the third exits 1 naming 7.0.2; the fourth exits 2 naming `--typescript` and writes nothing. (refs §5.7, §5.6)

### isolatedDeclarations is asked of what emits declarations

Given three configurations otherwise at their strictest, without `isolatedDeclarations`: one with `declaration: true`, one with `composite: true`, one with neither, when each is piped into `holdline tsconfig check`, then the first two exit 1 naming `isolatedDeclarations`, and the third exits 0 naming neither `isolatedDeclarations` nor `declaration`. (refs §5.9)

### No configuration is never a configuration with nothing looser

Given a project with a baseline listing `tsconfig.json`, when `holdline tsconfig check`, `prune` and `init` each read empty stdin, `{oops`, an Oxlint JSON report, the text `tsc` prints for a configuration that does not parse, and a terminal, then each exits 2, naming an empty input, text that is not JSON, JSON that is not a resolved configuration, or no pipe, and no file's bytes change. (refs §5.2, §5.1)

### A field that moved is named

Given a recorded resolved configuration whose `strict` is the string `"yes"`, and one without `compilerOptions`, when each is piped into `holdline tsconfig check`, then each exits 2, naming `compilerOptions.strict` or `compilerOptions` and the `tsc` versions the resolved-configuration schema accepts. (refs §5.3)

### A pipe of another configuration changes nothing

Given `tsconfig.test.json` setting `noEmit: true` and `tsconfig.json` without it, and then `--project missing.json`, and then a named configuration that is not JSON with comments, when `tsc --showConfig -p tsconfig.json` is piped into `holdline tsconfig check`, `prune` and `init`, each with `--project tsconfig.test.json`, then each with the other two names, then each exits 2 and writes nothing; the first names `noEmit`, true, false and `tsconfig.test.json`, the others name the file. (refs §5.5, §5.4)

### A configuration not listed names init

Given a baseline listing only `tsconfig.json`, and then no baseline at all, when `holdline tsconfig check --project tsconfig.build.json` and `holdline tsconfig prune --project tsconfig.build.json` run, then `holdline tsconfig check` without a baseline, then each exits 2, naming the configuration and `holdline tsconfig init`, and no file is written. (refs §5.16)

### A baseline holdline cannot read

Given a baseline stamped `https://unpkg.com/holdline@0.5.0/json/tsconfig-baseline.schema.json`, one whose first entry's `option` is a number, and one with two entries for `tsconfig.json` and `skipLibCheck`, when `holdline tsconfig check` and `holdline tsconfig prune` run on each, then each exits 2 and writes nothing: the first naming `newer-release`, the second `invalid` and `entries[0].option`, the third the repeated configuration and option. (refs §5.17)

### init adds the absent options, keeps the text and records debt

Given a project without a baseline whose `tsconfig.json` has a comment, a trailing comma, `strict: true`, `skipLibCheck: true` and `declaration: true`, and no other option of the set, when `holdline tsconfig init` reads its resolved configuration, then `tsc --showConfig` is piped again into `holdline tsconfig check`, then init exits 0; `tsconfig.json` gains every other option of the set at its strictest, `isolatedDeclarations` included, and every byte it had is unchanged, `skipLibCheck: true` and the comment included; `tsconfig-baseline.json` has `$schema` `https://unpkg.com/holdline@0.1.0/json/tsconfig-baseline.schema.json` first, `$comment` second, `configs` `["tsconfig.json"]` and one entry, `skipLibCheck` with the reason `debt`; and check exits 0. (refs §5.18, §5.19, §5.20, §5.26)

### init writes strict, and records strict turned off as debt

Given a configuration without `strict` and without any member of its family, then one with `strict: false`, when `holdline tsconfig init` runs on each, in projects without a baseline, then the first gains `"strict": true` and no member of the family by name; the second's `strict: false` stays, and the baseline holds one `debt` entry per member of the `strict` family the running TypeScript knows. (refs §5.18, §5.19)

### init once per configuration

Given a baseline listing `tsconfig.json` with one entry, and `tsconfig.test.json` extending it with `noUnusedParameters: false`, when `holdline tsconfig init --project tsconfig.test.json` runs, then `holdline tsconfig init` runs on `tsconfig.json`, then the first exits 0, lists `tsconfig.test.json` with an entry for `noUnusedParameters` and the reason `debt`, and leaves `tsconfig.json`'s entry unchanged; the second exits 2 naming `holdline tsconfig prune`, and neither file's bytes change. (refs §5.21, §5.22, §5.26)

### prune drops what is no longer needed and nothing else

Given a baseline committed at `HEAD` listing `tsconfig.json` and `tsconfig.test.json`, with entries for `tsconfig.json`'s `skipLibCheck` (now false in the configuration) and `isolatedDeclarations` (still looser), and one for `tsconfig.test.json`, and `erasableSyntaxOnly` looser without an entry, when `holdline tsconfig prune` runs, then `holdline tsconfig check`, then prune exits 0 and reports nothing looser; the `skipLibCheck` entry is gone, the two others and both configurations stay with their reasons; check exits 1 naming `erasableSyntaxOnly` only. (refs §5.24, §5.25, §5.23)

### prune erases what the base does not have

Given a working copy of `tsconfig-baseline.json` with an entry added by hand and not committed, and a branch `main` whose committed baseline lacks an entry that `HEAD`'s has, when `holdline tsconfig prune` runs, then `holdline tsconfig prune --base main`, then each exits 0; the first writes `HEAD`'s entries, the added one gone; the second writes `HEAD`'s entries without the one `main` lacks, and adds none `HEAD` lacks. (refs §5.23, §5.24)

### The formats in the door

Given holdline built from source, when `formats` is read from `holdline/schemas` and `parseDocument` reads a baseline written by `init`, then `formats` lists `tsconfig-baseline` as written and `tsconfig-resolved` as read, the read succeeds with format `tsconfig-baseline` and stamp 0.1.0, and `json/<format>.schema.json` exists for both, reachable as `holdline/json/<format>.schema.json`. (refs §5.28, §5.26)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-versions — How does holdline know the running TypeScript, since `tsc --showConfig` prints no version?

- installed — Read the version of the `typescript` package installed where holdline runs; `--typescript <version>` overrides it; neither gives exit 2. A version newer than holdline knows uses the newest set, named in the answer — abandons: a check that reads only the pipe: holdline reads one file outside it, and a pipe from another `tsc` than the installed one is judged by the wrong set unless the flag is given
- flag-only — `--typescript <version>` is required on every call — abandons: the one-line pipe: every CI line repeats a version that drifts from the lockfile, and a stale flag asks too little after an upgrade
- newest-only — One set, the newest holdline ships, whatever TypeScript runs — abandons: projects on an older TypeScript: they are asked for options their compiler rejects as unknown, which they can only accept as exceptions forever

Recommendation: installed — The installed package is the compiler that printed the pipe in nearly every project, and the flag covers the rest. Using the newest set for a newer TypeScript, and saying so, keeps an upgrade from breaking every check; an option holdline does not know yet is simply not asked until a release adds it.

Decision: installed — by operator (Rémy Loubradou), 2026-12-06
Why: The installed package is the compiler that printed the pipe in nearly every project, and the flag covers the rest. Using the newest set for a newer TypeScript, and saying so, keeps an upgrade from breaking every check; an option holdline does not know yet is simply not asked until a release adds it. Advocate: The strongest case for flag-only: the pipe alone then decides, holdline reads nothing outside it, and a pipe from a different `tsc` than the installed one is never judged by the wrong set. Principles: S1, C1. Reversibility: cheap. Revised: none.

### q-configs — Which configurations are checked, and how is one weakened beneath another seen when only the resolved one is piped?

- project-flag — Each configuration is piped in turn and named by `--project <path>` (default `tsconfig.json`); the baseline lists the configurations `init` ran for and keys entries by configuration; a weakening beneath shows as a looser option of the configuration that extends — abandons: one command for the whole project: CI runs one line per configuration, and a configuration never piped is never checked
- root-only — Only `tsconfig.json` is held — abandons: weakening beneath: a test or build configuration that turns `strict` off passes, the case the brief names first
- holdline-resolves — holdline reads every configuration and resolves `extends` itself, naming which file lowered an option — abandons: the pipe the brief settles: holdline re-implements TypeScript's resolution and breaks when TypeScript changes it

Recommendation: project-flag — The resolved configuration shows the effect, and the effect is what the compiler applies: an option lowered beneath is a looser option of the file that extends, accepted or not by its own entry. Listing the configurations in the baseline makes `check` refuse one never initialised rather than pass it, and the guard on the options the named file sets catches a pipe from the wrong file.

Decision: project-flag — by operator (Rémy Loubradou), 2026-12-06
Why: The resolved configuration shows the effect, and the effect is what the compiler applies: an option lowered beneath is a looser option of the file that extends, accepted or not by its own entry. Listing the configurations in the baseline makes `check` refuse one never initialised rather than pass it, and the guard on the options the named file sets catches a pipe from the wrong file. Advocate: The strongest case for holdline-resolves: one command would cover the whole project and name the very file that lowered an option, so no configuration goes unchecked because its CI line was never written. Principles: S1, C2, C3. Reversibility: costly. Revised: none.

### q-library — How does holdline know a configuration emits declarations, so that `isolatedDeclarations` is asked of it?

- resolved-declaration — From the resolved configuration: `declaration` or `composite` true; `declaration` itself is never asked — abandons: telling a library that does not emit declarations that it should: `declaration` is the trigger, never a requirement
- package-types — From the `package.json` beside the configuration: `types`, or a `types` condition in `exports`; then both `declaration` and `isolatedDeclarations` are asked — abandons: a verdict from the pipe alone: holdline reads a second file, and a package shipping hand-written declarations is asked to emit them
- library-flag — A `--library` flag on the command — abandons: an automatic answer: a library whose CI line forgets the flag is never asked

Recommendation: resolved-declaration — `isolatedDeclarations` only means something where declarations are emitted, and the resolved configuration says so exactly, for every configuration including one that extends a library's. A library that forgets `declaration` fails to publish its types, which its consumers notice before any check would.

Decision: resolved-declaration — by operator (Rémy Loubradou), 2026-12-06
Why: `isolatedDeclarations` only means something where declarations are emitted, and the resolved configuration says so exactly, for every configuration including one that extends a library's. A library that forgets `declaration` fails to publish its types, which its consumers notice before any check would. Advocate: The strongest case for package-types: `package.json` says what the project publishes, so a library that forgot `declaration` is still asked for both options instead of slipping through. Principles: S1, C1, C4. Reversibility: cheap. Revised: none.

### q-init — Which looser options does `init` turn on, and which does it record as debt?

- add-absent — An option the resolved configuration does not set is added at its strictest; one it sets looser stays, recorded as `debt` — abandons: a type check that passes right after `init`: an absent option the code cannot meet yet breaks it, and the maintainer sets it back and writes its entry by hand
- turn-all-on — Every looser option is set at its strictest, the explicit ones flipped; no entry is written — abandons: the project's own choices: every option it turned off on purpose is turned on, with all their type errors at once and no record of why they were off

Recommendation: add-absent — An option set looser is a decision the project made, so it becomes an exception to pay, visible as `debt`; an absent option is one nobody decided on, so it is turned on. Adoption then goes option by option, as the brief settles, and `prune` follows each one turned on.

Decision: add-absent — by operator (Rémy Loubradou), 2026-12-06
Why: An option set looser is a decision the project made, so it becomes an exception to pay, visible as `debt`; an absent option is one nobody decided on, so it is turned on. Adoption then goes option by option, as the brief settles, and `prune` follows each one turned on. Advocate: The strongest case for turn-all-on: one run leaves the configuration at its strictest with nothing to prune later, and no entry that could be mistaken for an accepted decision. Principles: S1, E0, C1. Reversibility: cheap. Revised: none.

### q-outside — Do options outside the four sources join the set, such as `libReplacement: false` (5.8) or `checkJs` for a project with JavaScript?

- propose-first — Not in the set; proposed to the sources first, and added by a later spec once a source asks for them — abandons: closing them now: a project keeps `libReplacement` at its default and unchecked JavaScript until a source takes them
- add-now — In the set now, traced to this spec — abandons: the rule that every option is traced to a source that asks for it, the brief's settled definition of the set

Recommendation: propose-first — The brief defines the set as the union of the four sources, each option traced to one; adding options here would make holdline a fifth source nobody reviewed. Neither option closes a type escape: `libReplacement` concerns where the standard library is loaded from, and `checkJs` matters only to projects with JavaScript.

Decision: propose-first — by operator (Rémy Loubradou), 2026-12-06
Why: The brief defines the set as the union of the four sources, each option traced to one; adding options here would make holdline a fifth source nobody reviewed. Neither option closes a type escape: `libReplacement` concerns where the standard library is loaded from, and `checkJs` matters only to projects with JavaScript. Advocate: The strongest case for add-now: the two options are stricter checks available today, and every project that adopts holdline before a source takes them runs without them. Principles: S1, E0, C1. Reversibility: cheap. Revised: none.

### q-base — Does `check` also fail when a configuration got looser than on the base branch, or only against the strictest set and the exceptions?

- set-only — Only against the strictest set and the baseline; `shrink-against-base`, when it lands, holds `tsconfig-baseline.json` against the base — abandons: a check of the configuration file itself against the base: an option loosened and accepted by an entry in the same change passes until `shrink-against-base` exists
- base-too — `check` also reads the configuration at the base and fails on any option looser than there — abandons: one place for the base: `check` resolves a base and reads `tsc`'s view of an older file, which only a second pipe can give, before `shrink-against-base` settles which base

Recommendation: set-only — A looser option can only pass with an entry, so holding the baseline against the base holds the configuration too; that is `shrink-against-base`'s job for every baseline. Resolving the base's configuration would need a second `tsc` run, against the pipe the brief settles.

Decision: set-only — by operator (Rémy Loubradou), 2026-12-06
Why: A looser option can only pass with an entry, so holding the baseline against the base holds the configuration too; that is `shrink-against-base`'s job for every baseline. Resolving the base's configuration would need a second `tsc` run, against the pipe the brief settles. Advocate: The strongest case for base-too: `check` would fail on a loosened option the moment it is loosened, without waiting for `shrink-against-base` to exist. Principles: S1, S4, C1. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The commands `holdline tsconfig check`, `prune` and `init`, the options `--project <path>` (default `tsconfig.json`), `--typescript <version>` and `prune`'s `--base <ref>`, the file `tsconfig-baseline.json` at the root of the folder holdline runs in, and the exit codes 0, 1 and 2 (with the program's 64 and 70) are normative; the sentences of the text answers are indicative.
- The strictest set's options and strictest values are normative and are the brief's; the 'asked from TypeScript' column is indicative, to be checked against TypeScript's release notes, and each option is traced to the source the brief names for it.
- The baseline's keys `configs`, `entries`, `config`, `option` and `reason` are normative; `tsconfig-baseline` is a written format stamped 0.1.0, `tsconfig-resolved` a read format naming the `tsc` versions recorded in the tests.
- Every refusal (stdin, the resolved configuration, the named file, the version, the baseline) writes no file; `check` never writes; `prune` reads the base as `holdline oxlint prune` does, capped by `HEAD`, and exits 0 once written.
- The requirements follow the recommendations of the open questions; a decision that differs revises them.

Left open:

- Whether `tsc` 7.0.2's `--showConfig` prints values implied by other options, and so how the effective value is computed for each recorded `tsc` version; TypeScript's default per option and version (TypeScript 6 and 7 changed some defaults and removed some options).
- Whether the `--json` answer extends `check-answer` with `tool: "tsconfig"` and its own lists, or is a format of its own; its fields are indicative.
- How the shared baseline core serves entries keyed by configuration and option, which have no count.
- Where in `compilerOptions` `init` places the options it adds, and how it formats them to match the file's indentation.
- How the version is read from the installed `typescript` package (its `package.json` as Node resolves it from the working folder).

Constraints:

- The comparison is pure; stdin, the file system, git, the installed TypeScript's version and the JSON-with-comments editor are reached from adapters. The boundaries are the maintainer's.
- The JSON-with-comments editor joins the runtime dependencies only with its reason named in the `npm-release` brief's list, which the plan updates.
- No `as`, `!` or `any`: the resolved configuration, the named configuration and the baseline are decoded with Effect Schema.
- A resolved configuration or a baseline that does not decode is a declared failure with exit 2, never the command library's 64.
- The tests record `tsc --showConfig` outputs from the `tsc` versions the read format names, at least 7.0.2, rather than spawning `tsc` per test.
- `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated; `docs/formats.md` lists the two formats.
- holdline's own `tsconfig*.json` files are protected paths and are not changed by this work; Knip in both modes and every other check pass with empty baselines.

## 11. Docs page

Page: docs/tsconfig.md

Reader: A maintainer holding a TypeScript project's compiler options to the strictest, and the agent working in it: the set and why each option is in it, how to initialise each configuration, check it in CI, accept an exception with its reason, and prune it once the option is on.

Example: tsc --showConfig -p tsconfig.json | holdline tsconfig init
tsc --showConfig -p tsconfig.test.json | holdline tsconfig init --project tsconfig.test.json
git add tsconfig.json tsconfig.test.json tsconfig-baseline.json

# in CI, one line per configuration
tsc --showConfig -p tsconfig.json | holdline tsconfig check
tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json

# after turning an option on
tsc --showConfig -p tsconfig.json | holdline tsconfig prune

## 12. Decision log

- 2026-12-06 q-versions decided installed — operator (Rémy Loubradou)
- 2026-12-06 q-configs decided project-flag — operator (Rémy Loubradou)
- 2026-12-06 q-library decided resolved-declaration — operator (Rémy Loubradou)
- 2026-12-06 q-init decided add-absent — operator (Rémy Loubradou)
- 2026-12-06 q-outside decided propose-first — operator (Rémy Loubradou)
- 2026-12-06 q-base decided set-only — operator (Rémy Loubradou)
