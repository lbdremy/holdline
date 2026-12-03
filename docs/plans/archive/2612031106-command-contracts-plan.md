---
status: Completed
source-spec: docs/specs/2612031059-command-contracts.md
completes-spec: true
approved:
  date: 2026-12-03
  baseline: "3392351"
---
# Command contracts

holdline gets a command line before it has a command. phax's command library (phax `a5bbcf4`: `src/cli/commandLibrary/` and the refusal schemas it imports, `src/schemas/refusal/`) is copied whole into the `commands` scope under `src/commands/`, with its conformance suite and its tests beside it. It changes only in its names and in the fixes holdline's checks ask for. A `holdline` program with no command is declared on it in `src/cli/main.ts`. The program answers `--version`, `--help`, `--json-schema` and `--usage`, refuses an unknown call with 64 and a defect with 70, and generates `holdline.usage.kdl` and `docs/cli/reference.md`, which a test keeps fresh.

There are two phases. phase-01 lands at once everything the protected Knip configuration expects: the library's two doors, building; the program's entry `src/cli/main.ts`, which `package.json`'s `bin` names; and a package script that calls the `usage` binary. Knip treats its configuration hints as errors, so an entry that matches no file, a redundant pattern, or an `ignoreBinaries` item nothing uses fails the gate until all of them are right. phase-02 proves the program's surface end to end and makes a closed stdout end quietly (spec §5.12).

The maintainer made the copy before the run, in commit `962e7b9` on the run's base branch: phax `a5bbcf4` copied byte for byte, not one byte changed.

- `src/cli/commandLibrary/contract/` → `src/commands/contract/`, which holds the door `src/commands/contract/index.ts`, the conformance suite in `src/commands/contract/conformance/` and `src/commands/contract/conformanceReport.ts`.
- `src/cli/commandLibrary/commander/` → `src/commands/commander/`, with the door `src/commands/commander/index.ts`.
- `src/schemas/refusal/` → `src/commands/refusal/`.
- The library's tests, now beside the modules they test:
  - `tests/unit/commandLibrary/commander/*.test.ts` → `src/commands/commander/`;
  - `tests/unit/commandLibrary/contract/*.test.ts` (with `fixtures/written-record.json`) → `src/commands/contract/`;
  - `tests/unit/commandLibrary/conformance*.test.ts` → `src/commands/contract/conformance/`;
  - `tests/unit/property/argvInputs.test.ts` and `cliArguments.property.test.ts` → `src/commands/commander/`.
- The tests' helpers, in `testing/` folders:
  - `tests/unit/commandLibrary/commander/support/{memoryIo,todos}.ts` → `src/commands/commander/testing/`;
  - `tests/unit/commandLibrary/support/renameTodo.ts` → `src/commands/testing/`;
  - `tests/helpers/property/{argvInputs,argvProgram,harness}.ts` → `src/commands/testing/property/`;
  - `tests/helpers/boundedSpawn.ts` → `src/commands/testing/boundedSpawn.ts`.

The maintainer has configured these `testing/` folders: the `tests` scope binds `src/**/testing/**/*.ts`, the build and Knip's production run leave them out, and the tests' Oxlint override covers them. Every relative import in the copied files still names phax's paths, so nothing builds yet. phase-01 adapts this copy in place. The review of phase-01 is its diff against `962e7b9`, which is exactly what holdline changed in phax's library.

The second run's phase-01 did most of its work before it paused on Knip. Its working tree is saved, as it was when it paused, in the local ref `refs/attempts/command-contracts-2` (commit `d813305`, on top of the plan's approval commit `57b93ef`). phase-01 starts from that attempt, not from scratch. `git show refs/attempts/command-contracts-2 --stat` lists what it changed, and `git show refs/attempts/command-contracts-2:<path>` reads one of its files.

phax `a5bbcf4` is also in holdline's own git object store as the local ref `refs/sources/phax`, which is never pushed. A session reads phax's other files there without leaving its worktree: `git ls-tree -r --name-only refs/sources/phax <path>` lists them and `git show refs/sources/phax:<path>` reads one. Those other files are the program's declaration and entry, the usage flag handler `src/cli/commands/usage.ts`, and the generators `scripts/generate-usage-spec.ts` and `scripts/docs-cli.ts`. No session reads anything outside the repository. No session writes from a ref with git, because a phase's sandbox cannot write the worktree's git index. This plan could not list the copied files one by one, so phase-01's planned files name only the doors and the files the spec and the configuration name. The other copied files it edits are expected deviations, which the phase lists in its handoff.

The maintainer owns every protected path of `phax.json`:

- `.oxlintrc.json`, which already holds `src/commands/**` to phax's rules with the type escapes closed;
- `knip.json`, which takes both doors as entries, ignores the `usage` binary and, since `e7f719b`, no longer declares the command line's entry: Knip takes it from `package.json`'s `bin`;
- the tsconfigs, `vitest.config.ts`, the boundaries' files, `mise.*` and `.github/`.

No phase edits one. A gate that fails because of one of them stops the phase, and the handoff reports it.

## Gate profile

`standard`

## Required commands

- `git show refs/sources/phax`
- `git ls-tree refs/sources/phax`
- `git show refs/attempts/command-contracts-2`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`

`phax.json` grants these commands in `security.agentCommands`. The two `refs/sources/phax` commands only read phax `a5bbcf4`: `git ls-tree` lists phax's files and `git show` reads one (the program's declaration and entry, `src/cli/commands/usage.ts`, the generators). `git show refs/attempts/command-contracts-2` only reads the paused second attempt of phase-01, so the phase can restore its files. `pnpm gen:usage-spec` and `pnpm gen:reference` write the two generated files. The q-grants decision (grant-cp-and-gen) asked for a byte-exact copy, and that copy is the maintainer's commit `962e7b9`. No command could make it inside the phase sandbox: `cp -R` needed a manual approval and could not read outside the repository, and `git checkout` and `git mv` write the worktree's index, which lives outside the sandbox. Per q-deps (operator-adds), the maintainer adds the dependencies on the run's branch before `phax run`, then commits `package.json` and `pnpm-lock.yaml`: `pnpm add commander@^15.1.0 effect@^4.1.4` and `pnpm add -D tsx fast-check`, with fast-check at the range phax uses.

## Technical arbitrations

- Phase cut: phase-01 lands, in one phase, the adapted library, the program's entry named by `package.json`'s `bin`, and the scripts that generate the usage spec and the reference. The protected `knip.json` takes both library doors as entries, takes the command line's entry from the `bin`, ignores the `usage` binary and treats configuration hints as errors. Until all of these exist and a package script calls `usage`, `pnpm knip` fails, and every phase must leave every gate green. Loss accepted: a large first phase, reviewed as its diff against the maintainer's copy `962e7b9`, plus a small program.
- `holdline --usage` renders the usage spec from the program's definitions at run time, through the library's usage-spec renderer, whatever phax's handler does. The generator is the program itself: `pnpm gen:usage-spec` writes the header, then the output of `holdline --usage`, into `holdline.usage.kdl`. The `tooling` scope cannot import the program, and generating code in `src/` outside Knip's entries (the `bin` and the two doors) would be an unused file in Knip's production run. Loss accepted: the header's text lives in a package script rather than in code, and the test checks the committed header's shape rather than recomputing it.
- The program-level tests (spec §5.1–§5.8 and §5.12) run the program as a child process: `process.execPath` with `--import tsx` on `src/cli/main.ts`, so exits, stdout, stderr and a closed pipe are the real ones. The runner's behaviour is proved in process by the library's conformance suite. Loss accepted: about half a second per spawned call, and tests that depend on tsx.
- Everything the program does to the outside world goes in `src/adapters/`, because `cli` may import no `node:` module: reading `package.json`'s version, writing to stdout and its EPIPE, running the `usage` CLI for `--usage-format json`. Loss accepted: three small adapter modules for a program with no command yet.
- The check that the library names only holdline (spec §5.11) lives in `src/cli/onlyHoldlineNamed.test.ts`, not under `src/commands/`. A test inside the library that holds the word it searches for would find itself. Loss accepted: this one test does not sit beside the code it checks.
- fast-check comes in as a development dependency with the library's property tests. The boundaries already list `npm:fast-check` for the `tests` scope, and the roadmap leaves it to its first use. Its randomized tests run on a fixed seed, as phax runs them.
- The library's tests sit beside the modules they test as `<name>.test.ts` under `src/commands/`, with their helpers in `testing/` folders that the `tests` scope binds. The `.oxlintrc.json` override for `src/commands/**` covers them as it covers the library. Holdline's own code and tests in `src/cli/` and `src/adapters/` answer to every rule.

## Arbitrated questions

### q-deps — How do the four new dependencies (effect and commander at run time, tsx and fast-check for development) reach `package.json` and `pnpm-lock.yaml`?

- operator-adds — The maintainer runs `pnpm add commander@^15.1.0 effect@^4.1.4` and `pnpm add -D tsx fast-check` on the run's branch and commits before `phax run`; no session installs anything — abandons: a self-contained run: the dependencies land in a commit no phase made, before the code that uses them, and the maintainer must make it before starting the run
- grant-pnpm-add — Grant `pnpm add` to the run's sessions, and phase-01 adds the four dependencies itself — abandons: the registry boundary: a session can download any package from npm into the worktree, run its code through the tests or its bin, and rewrite the lockfile CI installs from with `--frozen-lockfile`

Recommendation: operator-adds — The dependencies and their ranges are already settled (spec §6, the brief). Adding them is one command the maintainer can review. Granting `pnpm add` would give every session of the run a path to the registry, for four packages known in advance.

Decision: operator-adds — by operator (Rémy Loubradou), 2026-12-03
Why: The dependencies and their ranges are already settled (spec §6, the brief). Adding them is one command the maintainer can review. Granting `pnpm add` would give every session of the run a path to the registry, for four packages known in advance. Advocate: The strongest case for grant-pnpm-add: the run would be self-contained, with the dependencies landing in the phase that first uses them and no manual step to forget before `phax run`. Principles: C2, E0. Reversibility: cheap. Revised: none. Phase: phase-01.

### q-grants — Which commands, beyond the gate profile's, do the run's sessions get, so they can copy the library and write the generated files?

- grant-cp-and-gen — Grant `cp`, `pnpm gen:usage-spec` and `pnpm gen:reference` — abandons: two narrow doors: a session can copy any file the sandbox lets it read (the phax checkout, and whatever else is readable) into the worktree, and can run whatever shell it writes into the two gen scripts of `package.json`, which `pnpm test` already lets it do through a test it writes
- gen-only — Grant only `pnpm gen:usage-spec` and `pnpm gen:reference`; phase-01 writes the copy through its editing tools — abandons: a byte-exact copy: the model retypes about 9,800 lines. Drift could slip into comments and untested paths the conformance suite does not see, and the phase becomes far longer and costlier

Recommendation: grant-cp-and-gen — The copy is only worth having if it is exact, so the swap back to an import stays one line. `cp` then makes the copy exact by construction. The gen scripts add no capability beyond `pnpm test`, which the gate profile already grants. With no gen script at all, no phase could write the generated files, so that option is not offered.

Decision: grant-cp-and-gen — by operator (Rémy Loubradou), 2026-12-03
Why: The copy is only worth having if it is exact, so the swap back to an import stays one line. `cp` then makes the copy exact by construction. The gen scripts add no capability beyond `pnpm test`, which the gate profile already grants. With no gen script at all, no phase could write the generated files, so that option is not offered. Advocate: The strongest case for gen-only: withholding `cp` keeps a session from copying arbitrary readable files into the worktree, a narrower grant for the same two generated files. Principles: C4. Reversibility: cheap. Revised: none. Phase: phase-01.

## Decision log

- 2026-12-03 q-deps decided operator-adds — operator (Rémy Loubradou)
- 2026-12-03 q-grants decided grant-cp-and-gen — operator (Rémy Loubradou)

---

## phase-01 — The command library adapted, and the holdline program on it {#phase-01-library-and-program}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** The phase adapts about 9,800 copied lines to stricter TypeScript options. It removes every type escape without changing behaviour, and it designs the program's wiring across the commands, cli and adapters scopes and the generation pipeline. These choices cross several parts of the architecture, and the code does not show them yet.

holdline's copy of phax's command library, committed byte for byte by the maintainer in `962e7b9` under `src/commands/`, builds under holdline's checks and is proved by its conformance suite. A `holdline` program with no command runs on it, named by `package.json`'s `bin`. It answers its version, help, contracts and usage spec, and refuses as phax does. `holdline.usage.kdl` and `docs/cli/reference.md` are generated from it and held fresh by a test.

### Detailed instructions

- Before anything else, check that `package.json` lists `commander` (^15.1.0) and `effect` (^4.1.4) under `dependencies`, and `tsx` and `fast-check` under `devDependencies`, and that `node_modules` holds them. The maintainer adds them before the run (open question q-deps). If they are missing and `pnpm add` is not granted, stop and say so in the handoff. Never hand-edit `pnpm-lock.yaml`.
- Start from the paused second attempt, not from scratch. It is saved in the local ref `refs/attempts/command-contracts-2` (commit `d813305`, on top of the plan's approval commit `57b93ef`). List what it changed with `git show refs/attempts/command-contracts-2 --stat` (or `--name-status`). Restore each of its files exactly as it is there, for example `git show refs/attempts/command-contracts-2:src/cli/main.ts > src/cli/main.ts`, creating the folder first. If the redirect is refused, read the file with `git show` and write it with the editing tools, unchanged. Do not restore `knip.json`, `phax.json` or any other protected path: the attempt did not change them, and they are the maintainer's. Then review the restored work against this phase's instructions and finish what is missing.
- The base is the copy in place, the maintainer's commit `962e7b9`. Do not copy anything from phax. The library is in three places. `src/commands/contract/` holds the door `src/commands/contract/index.ts`, the conformance suite in `src/commands/contract/conformance/` and `src/commands/contract/conformanceReport.ts`. `src/commands/commander/` holds the door `src/commands/commander/index.ts`. The third is `src/commands/refusal/`. The tests sit beside the modules they test, and their helpers are in `src/commands/commander/testing/`, `src/commands/testing/` and `src/commands/testing/property/`. The whole library is there, the guard, preflight and notice hooks included (spec q-copy: copy-whole). Your diff against `962e7b9` is the review, so change only what holdline needs.
- Read phax's other files only through the local ref `refs/sources/phax` (phax `a5bbcf4`), never outside the repository. List them with `git ls-tree -r --name-only refs/sources/phax <path>`, and read one with `git show refs/sources/phax:<path>`. Use the ref only for two things: to find where a phax import pointed, and to read phax's program declaration and entry, `src/cli/commands/usage.ts` and the generators. Write nothing from it.
- Rewrite every relative import in the copied files (the library, its tests and the `testing/` helpers) from phax's paths to their holdline places, as relative imports with the `.js` extension. The refusal schemas are reached through `src/commands/refusal/`. The tests' helpers are reached through the `testing/` folders: `memoryIo` and `todos` in `src/commands/commander/testing/`, `renameTodo` in `src/commands/testing/`, `argvInputs`, `argvProgram` and `harness` in `src/commands/testing/property/`, and `boundedSpawn` in `src/commands/testing/boundedSpawn.ts`. Keep fast-check's fixed seeds.
- Keep every file of `src/commands/` that is neither a test nor a `testing/` helper within the `commands` scope: it may import only `effect`, `commander`, `node:fs`, `node:path` and `node:process`. If one imports anything else (another `node:` module, a phax module outside the library), replace it with an allowed equivalent that does not change behaviour, and record the change in the handoff. A non-test file of the conformance suite must not import `vitest` or `fast-check`: if one does, move that use into a `.test.ts` file. Tests and `testing/` helpers fall under the `tests` scope.
- Rename so that no file under `src/commands/` holds `phax` in any case (spec §5.11): identifiers, string literals, messages, comments, test titles, file names. Where a name is generic, make it generic (`program`, `the command line`). Rewrite a comment that points to a phax document so it states the behaviour itself. Change nothing the library does beyond its names (spec §7).
- Fix what holdline's checks report on the copy, in the code. Under the override the brief measured 54 Oxlint findings: 20 `consistent-type-assertions` and 13 `no-unsafe-type-assertion` (overlapping), 11 `no-non-null-assertion`, 6 `consistent-type-definitions`, and one each of `no-accumulating-spread`, `no-plusplus`, `no-base-to-string` and `consistent-return`. Fix them without a way out of the type checker: no `as`, no `!`, no `any`, no `oxlint-disable`, no `@ts-expect-error` or `@ts-ignore`. Replace an assertion by narrowing, a decoder, `satisfies`, or a typed constructor. Replace a non-null assertion by an explicit check that fails the way the surrounding code fails. Also fix the TypeScript errors holdline's options raise: `exactOptionalPropertyTypes` (omit the key or widen the type), `noPropertyAccessFromIndexSignature` (bracket access) and `noUncheckedIndexedAccess`. The conformance suite and the copied tests must pass unchanged in what they assert: they are the proof that a fix changed no behaviour. Running `oxfmt` over the copy is expected.
- Make Knip pass in both modes without touching `knip.json`, the default run without any configuration hint. An export that nothing uses outside its module loses its `export` keyword. An export of a module the doors re-export stays. Never add an ignore. Once the `bin` is in place, Knip's production run reports two unused exports: `utf8Bytes` and `utf8Text` in `src/commands/contract/written.ts`. Only the conformance suite imports them, and the production run leaves the suite out. Fix this in the code, for example by moving them to where only the conformance suite reaches them. Keep the conformance suite and the tests green, and record the change in the handoff. If Knip fails on something only the protected configuration could fix, stop and report it in the handoff.
- Declare the program in `src/cli/main.ts`, on the library's doors, the way phax declares its own program. Read phax's program declaration and entry with `git show refs/sources/phax:<path>`, finding them with `git ls-tree`. The program has the name `holdline`, the description `Holds a linter's accepted findings in a file that only shrinks.`, the version of `package.json`, no command, and none of the hooks (no guard, preflight, notice or program variable: spec §7). Declare `--usage` and `--usage-format <format>` as phax declares them, with holdline's texts (`Print the holdline.usage.kdl CLI spec and exit`). `--json` stays on request (spec q-json). Refusals exit 64 and defects 70, as the library does.
- `cli` imports no `node:` module, so every side effect goes to `src/adapters/`. Read the version from `package.json` in `src/adapters/packageVersion.ts` (`node:fs`, `node:url`), resolving the path from the module's own URL so it works from `src/` and from a future `dist/`. Port phax's usage flag handler, read with `git show refs/sources/phax:src/cli/commands/usage.ts`, into `src/cli/usage.ts`. Writing the answer goes through `src/adapters/stdout.ts`, and running the `usage` CLI for `--usage-format json` goes through `src/adapters/usageCli.ts` (`node:child_process`). If the library needs `process.argv` or similar, it reads it itself (`commands` may import `node:process`) or gets it from an adapter. Never import `node:` from `src/cli/`.
- `holdline --usage` renders the KDL from the program's definitions through the library's usage-spec renderer, the same way phax's generator builds `phax.usage.kdl` (read it with `git show refs/sources/phax:scripts/generate-usage-spec.ts`): `name holdline`, `bin holdline`, the version, `license "Apache-2.0"`, and so on. It prints the body only, with no header. Leave the EPIPE behaviour as the ported handler has it: phase-02 fixes it.
- Add `"bin": { "holdline": "./dist/cli/main.js" }` to `package.json` (spec §6, the package element). Knip maps it to `src/cli/main.ts`, which is how Knip now finds the command line's entry.
- Add three scripts to `package.json`.

  - `holdline` runs `tsx src/cli/main.ts`.
  - `gen:usage-spec` writes into `holdline.usage.kdl` a two-line comment header, then an empty line, then the output of `tsx src/cli/main.ts --usage`. The header follows spec §6, for example `// Generated from the command definitions of holdline — do not edit by hand.` then `// Regenerate with: pnpm gen:usage-spec`. Avoid an apostrophe, which the script's shell quoting would have to escape.
  - `gen:reference` runs `usage generate markdown` on `holdline.usage.kdl` into `docs/cli/reference.md`, with the options phax's reference generator uses (read it with `git show refs/sources/phax:scripts/docs-cli.ts`). If a header such as `<!-- Generated from holdline.usage.kdl — do not edit by hand. -->` needs adding, add it with shell in the script.

  Leave out the README summary (spec q-readme: with-release). Change no other script.
- Run `pnpm gen:usage-spec`, then `pnpm gen:reference`, and commit both generated files. Never write or edit either by hand.
- In `src/cli/main.test.ts`, add a local helper that runs the program as a child process: `process.execPath` with `['--import', 'tsx', <absolute path of src/cli/main.ts>, ...args]`, the repository root as its working directory, and stdout, stderr and the exit code captured. Write the freshness tests in the same file.

  1. `holdline --usage` equals the body of the committed `holdline.usage.kdl`: everything after the header's comment lines and the empty line. The header names `pnpm gen:usage-spec`.
  2. `docs/cli/reference.md` equals what the `usage` CLI writes from the committed `holdline.usage.kdl` into a temporary file, generated the way `gen:reference` generates it. Do not let the test and the script drift apart silently: for example, the test reads the `gen:reference` script from `package.json` and runs it with the output redirected to the temporary file, or asserts that the script holds the arguments it uses.

  Each test fails with a message naming the stale file and its regenerate command, for example `holdline.usage.kdl is stale: run pnpm gen:usage-spec`. Factor that comparison into a function in the test file and test it on a deliberately changed body, so the message is proved without touching the committed files.
- In `src/cli/onlyHoldlineNamed.test.ts`, walk `src/commands/` recursively and read every file. Assert that none matches `/phax/i`, and on failure list the paths that do.
- Spec §5.10 (text without `--json`): check whether the conformance suite runs its cases without `--json` and compares their exit codes with the `--json` run. If it does, name the test in the handoff. If it does not, add `src/commands/contract/conformance/textMode.test.ts`, which runs every conformance case once with `--json` and once without, and asserts that the exit codes are equal and that the text answer is not JSON.
- In `src/adapters/packageVersion.test.ts`, test the version adapter against `package.json` read directly.
- Run `phax brief <path>` before editing a path outside this phase's planned files.

### Planned files to create

- `src/cli/main.ts`
- `src/cli/usage.ts`
- `src/cli/main.test.ts`
- `src/cli/onlyHoldlineNamed.test.ts`
- `src/adapters/packageVersion.ts`
- `src/adapters/packageVersion.test.ts`
- `src/adapters/stdout.ts`
- `src/adapters/usageCli.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Planned files to edit

- `src/commands/contract/index.ts`
- `src/commands/commander/index.ts`
- `src/commands/contract/conformanceReport.ts`
- `src/commands/contract/written.ts`
- `package.json`

### Optional files that may be edited

- `pnpm-lock.yaml`
- `src/commands/contract/conformance/textMode.test.ts`

### Boundary contracts

cli → commands: `src/cli/main.ts` needs a way to declare a program (name, description, version, program-level options, no commands, no hooks) and to run it against the process's arguments. The library's doors `src/commands/contract/index.ts` and `src/commands/commander/index.ts` provide them, unchanged except in their names. cli → commands: `src/cli/usage.ts` needs the program's usage spec as KDL text, which the library's usage-spec renderer provides from the declared program. cli → adapters: the program needs `package.json`'s version as a string (`src/adapters/packageVersion.ts`), a way to write text to stdout (`src/adapters/stdout.ts`), and the `usage` CLI's JSON for a KDL text (`src/adapters/usageCli.ts`). The adapters own every `node:` import. tooling → program: `pnpm gen:usage-spec` and `pnpm gen:reference` reach the program only by running it (`tsx src/cli/main.ts --usage`) and the `usage` CLI. No file outside `src/` imports the program.

### Test strategy

- every case of the copied conformance suite passes against the copied runner — small · table · each case's declared answer, message lines, stdin handling, refusal or defect and exit code · in-phase · ac-conformance
- each conformance case run without --json answers text, with the exit code it has under --json — small · metamorphic · the same case's exit code under --json, and a text answer that is not JSON · in-phase · ac-text
- the library's own unit and property tests pass beside the library, showing the lint and type fixes changed no behaviour — small · property · the moved tests' own assertions and invariants, on fast-check's fixed seeds · in-phase
- no file under src/commands holds the word phax in any case — medium · example · an empty list of matching paths · in-phase · ac-names
- holdline --usage prints exactly the committed holdline.usage.kdl below its header — medium · smoke · the committed file's body after the comment header and the empty line · in-phase · ac-usage
- a usage spec or reference that differs from what the generators write fails the suite, naming the file and its regenerate command — medium · example · the failure message naming holdline.usage.kdl with pnpm gen:usage-spec, or docs/cli/reference.md with pnpm gen:reference · in-phase · ac-stale
- the committed docs/cli/reference.md equals what the usage CLI writes from the committed holdline.usage.kdl — medium · smoke · the usage CLI's output for the committed spec, written to a temporary file · in-phase · ac-stale
- holdline --usage --usage-format json answers the usage CLI's JSON for the spec — medium · smoke · stdout parses as JSON naming the program holdline · in-phase
- the version adapter returns the version package.json declares — medium · example · the version field of package.json read directly · in-phase

### Implementation order

1. Check the dependencies, then restore the paused attempt's files from refs/attempts/command-contracts-2, every protected path excepted, and review them against this phase.
2. Finish what the attempt left: the imports of the copy in place (library, tests and testing/ helpers), the names, oxfmt, the library's tests and conformance suite passing under holdline's tsconfig.
3. Fix the Oxlint findings and TypeScript errors without type escapes, re-running the conformance suite after each batch.
4. Write or complete the adapters, then src/cli/usage.ts and src/cli/main.ts.
5. Add the bin entry and the package scripts, run pnpm gen:usage-spec then pnpm gen:reference.
6. Write or complete src/cli/main.test.ts, src/cli/onlyHoldlineNamed.test.ts and the adapter test, fix the unused utf8Bytes and utf8Text exports, then make Knip and steme pass in both modes.

### Excluded scope

- Copying anything from phax: the copy is the maintainer's commit 962e7b9.
- Restoring any protected path from the attempt (knip.json, phax.json and the rest): they are the maintainer's.
- Stopping quietly when stdout closes early (spec §5.12): phase-02.
- The program-level tests of --version, --help, no command, refused calls, --json refusals and the catalogue: phase-02.
- Any command of holdline's own (oxlint, knip), holdline's formats and their $schema stamps.
- The README, its generated command summary and the build (npm-release).
- Shell completions; any change to what the library does beyond its names and the fixes its checks require.
- Any edit to a protected path of phax.json (.oxlintrc.json, knip.json, the tsconfigs, vitest.config.ts, the boundaries' files, mise.*, .github/).

### Verification

`pnpm holdline --version` prints `0.0.0`. `pnpm holdline --usage` prints the body of the committed `holdline.usage.kdl`. Running `pnpm gen:usage-spec` and `pnpm gen:reference` again leaves the working tree unchanged. `pnpm knip` passes in both modes, and the default run reports no configuration hint. A case-insensitive search of `src/commands/` for `phax` finds nothing. The diff of `src/commands/` against `962e7b9` holds only imports, names and the fixes the checks asked for. The conformance suite runs every case it ran in phax, and none is skipped.

### Expected handoff content

- Which files were restored from `refs/attempts/command-contracts-2`, and what was changed or finished after restoring them.
- The list of copied files under `src/commands/` that the phase edited. These are the expected deviations from the planned files to edit.
- Each change made to the copy beyond imports and names, with its reason: every type-assertion and non-null fix, every import replaced to meet the boundaries, every `export` removed for Knip, and how `utf8Bytes` and `utf8Text` were taken out of the production run's unused exports. The review reads this against the diff from `962e7b9`.
- The test that proves spec §5.10, and whether `textMode.test.ts` was needed.
- The exact `bin`, `gen:usage-spec` and `gen:reference` entries, and the header text.
- The signatures of `src/adapters/stdout.ts`, `src/adapters/packageVersion.ts` and `src/adapters/usageCli.ts`, and how `src/cli/main.ts` wires them.
- How `src/cli/main.test.ts` spawns the program (helper name and signature), so phase-02 can reuse it.
- Any gate finding that only a protected file could fix.

### Commit subject

`feat(commands): adapt the copied command library and run holdline on it`

### Commit body

Adapt the command library the maintainer copied byte for byte into src/commands/ (962e7b9): contracts, the runner on commander, the refusal schemas and the conformance suite, with its tests and their testing/ helpers beside it. The imports now name holdline's places. The names name no project but holdline. The code carries the fixes holdline's checks ask for: no type assertion, no non-null assertion, holdline's TypeScript options. The conformance suite proves these fixes change no behaviour.

Declare the holdline program on it in src/cli/main.ts, with no command and none of the hooks, and name it as package.json's bin. It answers --version, --help, --json-schema and --usage and refuses unknown calls with 64. Its side effects live in src/adapters/. holdline.usage.kdl is generated by running the program (pnpm gen:usage-spec), and docs/cli/reference.md by the usage CLI (pnpm gen:reference). A test fails when either file is stale, naming the command that regenerates it.

---

## phase-02 — The program's surface proved, and a closed stdout ended quietly {#phase-02-program-surface}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

Every program-level answer the spec states is proved by running holdline as an agent would: version, help, no command, refused calls with and without --json, and the catalogue. When the reader closes stdout early (`holdline --usage | head -1`), holdline stops without a stack trace.

### Detailed instructions

- Read phase-01's handoff for the signatures of `src/adapters/stdout.ts` and for the helper in `src/cli/main.test.ts` that spawns the program as a child process. Reuse that helper; do not write a second one.
- In `src/adapters/stdout.ts`, add an export that installs, once, an error listener on `process.stdout`. On an `EPIPE` error it ends the process quietly: nothing written to stderr, and the exit code already set (0 when none). Any other error is not swallowed and surfaces as it did before. Handle EPIPE only: do not catch errors in general.
- In `src/cli/main.ts`, install that listener before the program runs, so it covers every write to stdout, the library's (help, `--json-schema`) as well as the usage handler's. Change nothing else in the program's behaviour.
- In `src/adapters/stdout.test.ts`, test the listener's decision on a fake stream (an `EventEmitter` standing in for stdout). An EPIPE error leads to a quiet end with the expected exit code. Any other error is passed on. Inject the exit function, or whatever the adapter needs, so the test never ends the test process.
- In `src/cli/main.test.ts`, add the program-level tests. Each runs the real entry as a child process. (1) `--version`: stdout `0.0.0` (the version read from `package.json`), exit 0. (2) `--help`: stdout holds the root help with `--usage` and `--json-schema`, exit 0. (3) No argument: stderr holds the root help, stdout empty, exit 64. (4) `frobnicate` and `--colour`, as one table: each exits 64 with empty stdout, and stderr names `frobnicate` or `--colour`. (5) `frobnicate --json`: stderr is exactly one line, parsing as an object with `kind` `refused`, `source` `command`, `path` `["frobnicate"]` and `exit` 64, and stdout is empty. (6) `--json-schema`: stdout parses as JSON with `program` `holdline`, `version` equal to `package.json`'s, `exits` deeply equal to `{ refused: 64, defect: 70 }`, `messages` with exactly the keys `note`, `written`, `error`, `refused` and `defect`, and exit 0. Assert the normative parts (flags, exit codes, keys) and not the indicative sentences.
- Add two EPIPE tests to `src/cli/main.test.ts`. (a) Spawn `holdline --usage` with stdout piped, and destroy the reading end before the program writes, so the test does not depend on the answer's size or on timing. Assert that stderr holds no stack trace (no line starting with `at ` and no `Error:`) and that the process exits. (b) Run `holdline --usage | head -1` through `sh -c`. Assert that stdout is the first line of the usage spec's body and that stderr holds no stack trace.
- Decode every parsed JSON in the tests as `unknown` and narrow it. No `as`, `!` or `any`. The tests in `src/cli/` and `src/adapters/` answer to every Oxlint rule.

### Planned files to create

- `src/adapters/stdout.test.ts`

### Planned files to edit

- `src/adapters/stdout.ts`
- `src/cli/main.ts`
- `src/cli/main.test.ts`

### Optional files that may be edited

- `src/cli/usage.ts`

### Boundary contracts

cli → adapters: `src/cli/main.ts` needs one call that makes a closed stdout end the process quietly. `src/adapters/stdout.ts` provides it and owns the `node:process` access. The program's answers stay the library's and the usage handler's. Only the reaction to EPIPE changes.

### Test strategy

- holdline --version prints package.json's version and exits 0 — medium · smoke · stdout equal to 0.0.0 read from package.json, exit 0 · in-phase · ac-version
- holdline --help prints the root help with --usage and --json-schema on stdout and exits 0 — medium · smoke · stdout containing both flags, exit 0 · in-phase · ac-help
- holdline with no argument prints the root help on stderr, nothing on stdout, and exits 64 — medium · smoke · stderr holding the help, empty stdout, exit 64 · in-phase · ac-no-command
- an unknown command and an undeclared option are each refused with 64, naming what was refused — medium · table · per row: exit 64, empty stdout, stderr naming frobnicate or --colour · in-phase · ac-unknown
- a refused call under --json writes exactly one refused line on stderr and nothing on stdout — medium · smoke · one stderr line decoding to kind refused, source command, path [frobnicate], exit 64 · in-phase · ac-refused-json
- holdline --json-schema prints the catalogue naming holdline, its version, its exits and the five message kinds — medium · smoke · decoded stdout: program holdline, version from package.json, exits refused 64 and defect 70, the five message keys, exit 0 · in-phase · ac-catalogue
- holdline --usage with its reader gone, or piped to head -1, ends without a stack trace — medium · smoke · stderr with no stack-trace line, and head printing the usage spec's first body line · in-phase · ac-epipe
- the stdout listener ends quietly on EPIPE and passes any other error on — small · example · the injected exit called with the expected code for EPIPE, the error rethrown or passed on otherwise · in-phase

### Implementation order

1. Write the adapter's EPIPE listener and its small test.
2. Install it in src/cli/main.ts.
3. Add the EPIPE tests, then the program-level smoke tests, to src/cli/main.test.ts.

### Excluded scope

- Any change to the command library under src/commands/.
- Any change to the generated files or the generator scripts, unless the program's text answers change. They should not; if they do, regenerate with pnpm gen:usage-spec and pnpm gen:reference and record why in the handoff.
- Any command of holdline's own, the README, the bin entry and the build.
- Any edit to a protected path of phax.json.

### Verification

`pnpm holdline --usage | head -1` prints the usage spec's first line, and stderr shows no stack trace. `pnpm holdline frobnicate --json` prints one `refused` line on stderr and exits 64. `pnpm holdline --json-schema` prints a catalogue whose `program` is `holdline`.

### Expected handoff content

The exported name and signature of the EPIPE listener in `src/adapters/stdout.ts`, and where `src/cli/main.ts` installs it. The exit code chosen for a closed stdout, and why. The list of program-level tests in `src/cli/main.test.ts`, with the acceptance criterion each proves. Any deviation from the planned files, with the reason.

### Commit subject

`feat(cli): prove holdline's program surface and stop quietly on a closed stdout`

### Commit body

Run holdline as an agent does and prove each program-level answer of the command-contracts spec: --version, --help, no command (help on stderr, 64), an unknown command or option (64), a refused call under --json (one refused line on stderr), and the --json-schema catalogue.

When the reader closes stdout before holdline has written its answer (holdline --usage | head -1), the program now ends quietly instead of printing an EPIPE stack trace. The listener lives in src/adapters/stdout.ts and covers every write to stdout.
