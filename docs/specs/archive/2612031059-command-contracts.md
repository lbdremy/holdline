---
status: Completed
date: 2026-12-03
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-03
  baseline: 2c4d380
---
# The command line on contracts

## 1. Context

holdline has its guardrails and its boundaries, and no code yet. Its architecture gives the command library a scope of its own, `commands`, which may import `effect`, `commander` and a few `node:` modules, and nothing of holdline; `cli` holds holdline's commands, declared on that library.

phax's command library (`src/cli/commandLibrary/` at phax `a5bbcf4`, unchanged since) is about 9,800 lines with its conformance suite. It declares each command once, as a contract (arguments, options, environment variables, the document read on stdin, the answer on stdout, the declared failures and their exit codes), and a runner on commander applies it. Its program-level behaviour is what phax shows today:

    $ phax frobnicate
    error: unknown command 'frobnicate'
    Run `phax --help` for usage.
    $? = 64

    $ phax --json-schema | jq -c '{program, exits, messages: (.messages | keys)}'
    {"program":"phax","exits":{"refused":64,"defect":70},"messages":["defect","error","note","refused","written"]}

phax's `docs/json-output.md` states the conventions: answers on stdout, message lines on stderr under `--json`, 64 for a refused call, 70 for a defect. phax generates its usage spec (`phax.usage.kdl`) from the definitions, and its reference (`docs/cli/reference.md`) from the usage spec with the `usage` CLI, which holdline's `mise.toml` already pins; a test fails when either is stale.

The library is generic: the guard, the preflight and the notice are optional hooks of a program. It is not published yet.

phax's Oxlint configuration enables only the `correctness` and `suspicious` categories; holdline's enables every category but `nursery`. Linted under holdline's configuration, phax's library gives 944 findings in 18 files. About 330 are fixed by `oxlint --fix` (`array-type`, `curly`, most of `consistent-type-specifier-style`); the rest include 183 `prefer-readonly-parameter-types`, 66 missing return types, 45 functions over 50 lines and 19 type assertions (`as`).

Ground read:

- `docs/briefs/command-contracts.md` — The brief: holdline's command line built on a copy of phax's command library, kept apart, with effect and commander as runtime dependencies, comments naming no other project, and the usage spec, the reference and the README's summary generated and held fresh by a test. Leaves open what the copy leaves out and whether --json is the default.
- `../phax/src/cli/commandLibrary/` — phax's command library at a5bbcf4: contract/ (commands, programs, flags, messages, catalogue, usage spec) and commander/ (the runner), with its conformance suite. Its size and its Oxlint measurement under holdline's configuration are carried over from the hand-authored spec this document re-authors; the folder was not readable in this session.

## 2. Problem

holdline is called by agents and CI more than by people. An agent reads `--help`, sends a report on stdin, parses the answer and branches on the exit code; each of these has to be stated and to hold from the first command. Written command by command, each adapter would answer its own way. The `oxlint-baseline` and `knip-baseline` specs need a command line to declare their commands on, with these answers already settled.

## 3. Product goal

holdline has a command line before it has a command: the program answers its version, its help, its contracts and its usage spec, refuses what it does not know the way phax does, and gives the adapters a library on which a command is one declaration.

> holdline answers an agent the way phax does, from its first command.

## 4. Terminology

- **Command library** — The copy of phax's library, in the `commands` scope: contracts, runner, usage spec.
- **Contract** — One command's declaration: name words, arguments, options, environment, stdin, answer, failures.
- **Catalogue** — The JSON Schema of every contract, printed by `holdline --json-schema`.
- **Refused call** — A call stopped before any command runs (unknown command, undeclared option, input that does not decode); exit 64.
- **Defect** — A failure no command declared; exit 70.
- **Usage spec** — The KDL description of the program the `usage` CLI reads: `holdline.usage.kdl`.

## 5. Functional requirements

### 5.1 Version

WHEN `holdline --version` runs THE system SHALL print the version of holdline's `package.json` on stdout and exit 0.

### 5.2 Help

WHEN `holdline --help` runs THE system SHALL print the root help on stdout and exit 0.

### 5.3 No command

IF holdline runs with no command THEN the system SHALL print the root help on stderr and exit 64.

### 5.4 Refused calls

IF a call names an unknown command or an undeclared option THEN the system SHALL refuse it with exit 64 before any command runs, naming what it refused.

### 5.5 Refused calls under --json

WHEN a refused call carries `--json` THE system SHALL write exactly one `refused` message line on stderr and nothing on stdout.

### 5.6 Contracts

WHEN `holdline --json-schema` runs THE system SHALL print the catalogue, naming the program `holdline`, its version, its exits `refused` 64 and `defect` 70, its commands and the five message kinds, and run nothing.

### 5.7 Usage spec

WHEN `holdline --usage` runs THE system SHALL print the usage spec, equal to the committed `holdline.usage.kdl` under its header.

### 5.8 Generated files held fresh

IF `holdline.usage.kdl` or `docs/cli/reference.md` differs from what the generators write from the current commands THEN the test suite SHALL fail, naming the stale file and the command that regenerates it.

### 5.9 The runner applies the contracts

The command library's conformance suite SHALL pass in holdline's test suite: for each case, the runner answers what the contract declares (answers, message lines, exit codes, stdin, refusals, defects).

### 5.10 Answers on request

WHERE a command is called without `--json` THE system SHALL answer the text a person reads, with the same arguments, options and exit codes as with `--json`.

### 5.11 A copy that names only holdline

The command library's code, comments and messages SHALL name no project other than holdline.

### 5.12 A reader that stops early

IF stdout closes before holdline has written its answer (`holdline --usage | head -1`) THEN the system SHALL stop without writing a stack trace on stderr.

## 6. Surface

### cli: holdline (program level) — normative

Summary: Running `holdline` answers its version, help, contracts and usage spec, and refuses an unknown call with 64.

    $ holdline --version
    0.0.0

    $ holdline frobnicate
    error: unknown command 'frobnicate'
    Run `holdline --help` for usage.
    $? = 64

    $ holdline frobnicate --json
    {"kind":"refused","source":"command","path":["frobnicate"],"expected":"…","text":"error: unknown command 'frobnicate'","exit":64}

    $ holdline --json-schema
    {
      "program": "holdline",
      "version": "0.0.0",
      "exits": { "refused": 64, "defect": 70 },
      "commands": [],
      "messages": { "note": …, "written": …, "error": …, "refused": …, "defect": … }
    }

### cli: holdline --help — indicative

Summary: `holdline --help` lists the program's options and, once the adapters land, its commands.

    Usage: holdline [options] [command]

    Holds a linter's accepted findings in a file that only shrinks.

    Options:
      -V, --version            output the version number
      --usage                  Print the holdline.usage.kdl CLI spec and exit
      --usage-format <format>  Format for --usage output: kdl (default) or json (requires the usage CLI)
      --json-schema            Print the program's contracts as JSON Schema, or a command's after its name, and run nothing
      -h, --help               display help for command

    Exit codes:
      64  refused: an unknown command, an undeclared argument or option, an input that does not decode
      70  defect: what no command declared, a bug

### file: holdline.usage.kdl — normative

Summary: The repository holds holdline's usage spec, generated from its commands, which the `usage` CLI reads.

    // Generated from holdline's command definitions — do not edit by hand.
    // Regenerate with: pnpm gen:usage-spec

    name holdline
    bin holdline
    version "0.0.0"
    license "Apache-2.0"
    …

### file: docs/cli/reference.md — indicative

Summary: The repository holds the command reference, generated from the usage spec.

    <!-- Generated from holdline.usage.kdl — do not edit by hand. -->

    # holdline

    Holds a linter's accepted findings in a file that only shrinks.

    ## Global options

    - `--usage`: Print the holdline.usage.kdl CLI spec and exit
    - `--json-schema`: Print the program's contracts as JSON Schema, and run nothing
    …

### package: holdline's bin entry and runtime dependencies — normative

Summary: holdline's package declares the `holdline` command, from the program's compiled entry, and depends at run time on `effect` and `commander`, which the command line needs.

before:

    "dependencies": {}

after:

    "bin": { "holdline": "./dist/cli/main.js" },
    "dependencies": { "commander": "^15.1.0", "effect": "^4.1.4" }

### cli: holdline from source — indicative

Summary: Until the first release, `pnpm holdline …` runs the command line from source.

    $ pnpm holdline --version
    0.0.0

## 7. Non-goals

- Any command of holdline's own (`oxlint`, `knip`): each adapter's spec declares its commands.
- holdline's formats and their `$schema` stamps (`formats-and-stamps`).
- The README and its generated command summary, and the build that compiles the program to `dist/` (`npm-release`).
- Publishing holdline: the package stays private and nothing is published.
- Shell completions, and the program hooks no holdline command needs yet: no guard, no preflight, no notice, no program variable.
- Any change to what the library does, beyond its names: holdline's copy behaves as phax's.
- Publishing the library, or importing it from phax.

## 8. Acceptance criteria

### Version

Given holdline at version 0.0.0, when `holdline --version` runs, then stdout is `0.0.0` and the exit is 0. (refs §5.1)

### Help

Given holdline, when `holdline --help` runs, then stdout holds the root help with `--usage` and `--json-schema`, and the exit is 0. (refs §5.2)

### No command

Given holdline, when `holdline` runs with no argument, then stderr holds the root help, stdout is empty and the exit is 64. (refs §5.3)

### Unknown command and option

Given holdline, when `holdline frobnicate` runs and when `holdline --colour` runs, then each exits 64, stdout is empty and stderr names `frobnicate` and `--colour`. (refs §5.4)

### Refused under --json

Given holdline, when `holdline frobnicate --json` runs, then stderr is one line that parses as an object with `kind` `refused`, `source` `command`, `path` `["frobnicate"]` and `exit` 64, and stdout is empty. (refs §5.5)

### Catalogue

Given holdline, when `holdline --json-schema` runs, then stdout parses as JSON with `program` `holdline`, `version` equal to `package.json`'s, `exits` `{ "refused": 64, "defect": 70 }` and `messages` with the keys `note`, `written`, `error`, `refused`, `defect`, and the exit is 0. (refs §5.6)

### Usage spec

Given the committed `holdline.usage.kdl`, when `holdline --usage` runs, then stdout equals the file's content below its header. (refs §5.7)

### Stale generated files

Given a command definition changed and `holdline.usage.kdl` or `docs/cli/reference.md` not regenerated, when the tests run, then they fail, naming the file and the regenerate command. (refs §5.8)

### Conformance

Given the command library, when the tests run, then every case of its conformance suite passes. (refs §5.9)

### Text without --json

Given a conformance case's command, when it runs without `--json`, then it answers text with the same exit code as with `--json`. (refs §5.10)

### Only holdline named

Given the command library's files, when they are searched for `phax` (any case), then nothing is found. (refs §5.11)

### A reader that stops early

Given holdline, when `holdline --usage | head -1` runs, then the first line of the usage spec is printed and stderr holds no stack trace. (refs §5.12)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-lint — Which Oxlint rules the copy answers to

- strictest — the copy brought to every rule of holdline — abandons: a copy an import replaces as it is; some 600 findings fixed by hand in 9,800 lines, a review of the swap the day phax publishes the library
- phax-rules — the copy held to phax's rules by an override of `.oxlintrc.json` for its folder, with the type escapes still closed — abandons: holdline's strictest rules over 9,800 of its lines while the copy lasts; 19 type assertions are still rewritten, under the conformance suite
- phax-rules-whole — the copy held to phax's rules, type escapes included — abandons: the guardrails' settled rule that the type escapes are closed from the start, over the code every command runs through

Recommendation: phax-rules — The copy is meant to leave; holding it to the rules it was proved under keeps the swap a one-line change, and the one rule the guardrails settled as non-negotiable, no way out of the type checker, still holds everywhere.

Decision: phax-rules — by operator (Rémy Loubradou), 2026-12-03
Why: The copy is meant to leave; holding it to the rules it was proved under keeps the swap a one-line change, and the one rule the guardrails settled as non-negotiable, no way out of the type checker, still holds everywhere. Advocate: The strongest case for strictest: holdline starts every check at its strictest and carries no debt, and this code is what every command runs through, so an override over 9,800 lines is the very loosening the guardrails exist to prevent. Principles: S1, C1, C2. Reversibility: cheap. Revised: none.

### q-copy — What the copy leaves out of phax's library

- copy-whole — the whole library and its conformance suite, the optional hooks included — abandons: a smaller copy; holdline carries the guard, the preflight and the notice it does not use, and Knip must take the library's door as an entry so their exports pass
- copy-trimmed — the library without the hooks holdline does not use, the suite cut to match — abandons: a copy an import replaces as it is; trimming changes the library and its suite, and the day phax publishes it the swap is a behaviour change to review

Recommendation: copy-whole — The copy exists to be replaced by an import; changed only in its names, the swap is one line and the conformance suite proves the copy as it is.

Decision: copy-whole — by operator (Rémy Loubradou), 2026-12-03
Why: The copy exists to be replaced by an import; changed only in its names, the swap is one line and the conformance suite proves the copy as it is. Advocate: The strongest case for copy-trimmed: unused guard, preflight and notice hooks are dead code in a tool that itself polices dead code, and trimming them avoids declaring the library's door as a Knip entry to let their exports pass. Principles: S1, C1, S4. Reversibility: cheap. Revised: none.

### q-json — --json on request or by default

- on-request — text by default, JSON with `--json`, as phax — abandons: the shortest call for an agent, which must pass `--json` on every call
- by-default — JSON by default, text on request — abandons: phax's convention and the library unchanged; a person reads JSON, and the runner's default is changed in the copy

Recommendation: on-request — The library holds this convention and its suite proves it; an agent that already drives phax passes `--json` the same way.

Decision: on-request — by operator (Rémy Loubradou), 2026-12-03
Why: The library holds this convention and its suite proves it; an agent that already drives phax passes `--json` the same way. Advocate: The strongest case for by-default: holdline is called by agents and CI more than by people, so the main caller should get the shortest call and never fail by forgetting a flag. Principles: S1, C1. Reversibility: costly. Revised: none.

### q-readme — When the README's generated command summary lands

- with-release — with the README, which `npm-release` writes — abandons: the summary from the first command; until the release, the reference is the only generated documentation
- now — a README created now, holding only the generated summary — abandons: one author for the README; it is written in pieces before `npm-release` settles what it says

Recommendation: with-release — There is no command to summarise before the adapters, and the README is `npm-release`'s.

Decision: with-release — by operator (Rémy Loubradou), 2026-12-03
Why: There is no command to summarise before the adapters, and the README is `npm-release`'s. Advocate: The strongest case for now: a generated summary held fresh by a test from the first command means it is never added late or written by hand, and readers of the repository get an entry point before the release. Principles: S1, S4. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- Settled by the brief: a copy in a folder of its own, its conformance suite with it, changed only where holdline needs it; `effect` and `commander` as runtime dependencies; the comments name no other project; the usage spec, the reference and the README's summary generated, never written by hand, each held fresh by a test.
- Settled by the boundaries: the library lives in the `commands` scope and imports nothing of holdline; holdline's program lives in `cli`; the tests sit beside the code.
- At the program level, the flags, the exit codes, the `refused` line's keys and the catalogue's keys are normative; the sentences, the `expected` text and `-V` as the version's short form are indicative.
- For `holdline.usage.kdl`, the file at the root and its being generated are normative; the header's wording and the regenerate script's name are indicative.
- For the `bin` entry, the command's name `holdline` and that it points at the program's compiled entry are normative; the path `./dist/cli/main.js` is indicative. The package stays private.

Left open:

- How the tests run the program (from source, in process or as a child process).

Constraints:

- Every guardrail holds with an empty baseline: Oxlint type-aware, and Knip in both modes.
- Which Oxlint rules the copy answers to is `q-lint`'s; whatever is decided, the override (if any) is written in `.oxlintrc.json` by the maintainer, with its reason, and holdline's own code in `cli` answers to every rule.
- `tsx` comes back as a development dependency, for running from source.
- Knip reads the command line's entry from `bin`, mapped to the source through the tsconfig; `knip.json` no longer declares it, since an entry it also finds through the `holdline` script is redundant in the default run and Knip's configuration hints fail the gate.

## 11. Docs page

None — The command reference, `docs/cli/reference.md`, is generated from the usage spec and held fresh by a test; the README and its command summary are `npm-release`'s.

## 12. Decision log

- 2026-12-03 q-lint decided phax-rules — operator (Rémy Loubradou)
- 2026-12-03 q-copy decided copy-whole — operator (Rémy Loubradou)
- 2026-12-03 q-json decided on-request — operator (Rémy Loubradou)
- 2026-12-03 q-readme decided with-release — operator (Rémy Loubradou)
