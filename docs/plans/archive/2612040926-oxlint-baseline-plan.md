---
status: Completed
source-spec: docs/specs/2612031848-oxlint-baseline.md
completes-spec: true
approved:
  date: 2026-12-04
  baseline: 513b1f9
---
# oxlint-baseline

Port phax's lint baseline into holdline as `holdline oxlint init`, `check` and `prune`. The sources are phax's `scripts/lintBaseline.ts`, `scripts/lint-baseline.ts` and `tests/unit/lintBaseline.test.ts` at `a5bbcf4`, read only through the local ref `refs/sources/phax`, with `git show refs/sources/phax:<path>` and `git ls-tree -r --name-only refs/sources/phax <dir>`. Each command reads Oxlint's JSON report on stdin. The run adds holdline's first real formats: `oxlint-baseline` and `check-answer`, written and stamped 0.1.0, and `oxlint-report`, read. It also adds their JSON Schemas under `json/` and the `./json/*` export. It implements the whole of docs/specs/2612031848-oxlint-baseline.md.

**Why the phases are vertical slices.** Every gate of `standard` runs on every phase. Knip runs in both modes, with its hints as errors. In production mode it fails on any file, export or dependency that is not reached from the bin (`src/cli/main.ts`) or the `holdline/schemas` door. So no phase can land the core, the adapters or `oxc-parser` before the command that uses them. The phases:

- phase-01 lands `init` end to end, with everything the three commands share: the formats, reading the report, listing the files, reading the directives through `oxc-parser`, the found counts, the file-count guard, the answer and its text.
- phase-02 stops so the maintainer can review the pattern phase-01 sets.
- phase-03 adds `check`.
- phase-04 adds `prune` from a base.
- phase-05 runs the commands on the real Oxlint, completes the port of phax's tests and writes `docs/oxlint.md`.

**What the maintainer does before `phax run`**, in one commit on the branch the run starts from:

1. Add the runtime dependency `oxc-parser` at `^0.156.0`, the version the lockfile already holds through Knip: `pnpm add oxc-parser@^0.156.0`. Knip reports it as unused until phase-01 lands, and phase-01's gate is the first to run with it, so do not push this commit to `main` on its own. The run needs no other dependency: glob matching uses `node:path`'s `matchesGlob`, and `.oxlintrc.json`'s comments are stripped by holdline's own code.
2. Grant the commands listed under Required commands (see the note below).
3. If q-reports is decided `maintainer-recorded`, record the reports it describes.
4. Protected paths: the run needs no change to any of them. The steme scopes already cover `src/core/<module>/`, `src/adapters/` (including `npm:oxc-parser` and the `node:` modules used here) and the `testing/` folders. Knip already reaches new production code from the bin and tests through vitest, and `json/*.schema.json` exists from phase-01 on. `.oxlintrc.json` needs no override, because the ported code answers to every rule. No test writes a file named `*-baseline.json` inside the repository: every fixture repository lives in a temporary folder.

## Gate profile

`standard`

## Required commands

- `pnpm gen:json-schemas`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`
- `git show refs/sources/phax`
- `git ls-tree refs/sources/phax`
- `git show refs/attempts/oxlint-baseline`

## Required PHAX security configuration changes

Add these to `security.agentCommands` in `phax.json` before running:

- `pnpm gen:json-schemas`: regenerates `json/` from the formats. phase-01 needs it, and phase-03 and phase-04 need it if they touch `check-answer`. The brief names it as the one generator not granted yet.
- `git show refs/sources/phax` and `git ls-tree refs/sources/phax`: read phax `a5bbcf4` from the local ref, as the brief allows, and nothing else. This is the spelling the `command-contracts` run used.
- `git show refs/attempts/oxlint-baseline`: phase-01 reads its paused attempt (commit `ac6ca38`) from this local ref and restores its files. `phax.json` already grants it.

`pnpm gen:usage-spec` and `pnpm gen:reference` are already granted. Without the new grants, the preflight fails before any agent starts.

## Technical arbitrations

- **Slices, not layers.** Knip runs in production mode on every phase, so each phase adds only code that the bin or the door reaches. phase-01 therefore carries the whole shared read path with `init`, the smallest command that uses all of it. Loss accepted: phase-01 is large, which is why it runs on a stronger model and phase-02 stops for review.
- **The core decides, the adapters gather, the cli wires.** `src/core/oxlint/index.ts` exports one use case per command. Each is a pure function from an inputs record to `{ answer, write }`: `answer` is the `check-answer` body, and `write` is the baseline text to write, or `null`. Each input is a function returning an `Effect` (stdin, the listed files with their comments, the baseline in the working copy or at a base). The use case calls them in the order the refusals take: the report first, then the file count, then the baseline. So nothing is listed or parsed after a refusal, and the small tests pass plain functions. The cli writes `write` through the adapter. `src/core/baseline/index.ts` holds what `knip-baseline` will share: entries keyed by file, rule and kind, their order, duplicates, the initial baseline, and (from phase-03 and phase-04) compare and prune. It is generic over the kind string. Loss accepted: there is no contract suite between fakes and adapters, because the fakes are plain functions and the cli's process tests exercise every adapter.
- **stdin is read by an adapter, not declared to the runner.** The command library refuses a terminal stdin, and a stdin source that does not decode, with the program's `refused` code, 64. The spec wants 2 for each of them (§5.2, and the constraint in §10). So the oxlint commands declare no `stdin` source. `src/adapters/stdin.ts` answers either `terminal` or the text read.
- **One `check-answer` for every outcome, picked by verdicts.** `run` always succeeds with the answer, refusals included. The command declares `verdicts`: 1 when the answer is not refused and lists something past, stale, without a reason or ruleless; 2 when it is refused. The runner tries verdict codes in ascending order, so the predicate for 1 must be false on a refused answer. Under `--json`, stdout holds the stamped document: as parsed JSON, key order included, it equals `holdline.write("check-answer", body)`, with `$schema` first. Without `--json`, `render` writes the verdict lines on stdout, and `notes` writes the refusal sentence on stderr, so that a refused run's stdout is empty.
- **`check-answer` body (fields indicative; before the first release the shape may still change in place):** `tool` (`"oxlint"`), `command` (`"check" | "prune" | "init"`), `ok` (true exactly when the exit is 0), and `refused` as an optional key holding `{ reason, message }`. `reason` is one of `stdin-terminal`, `stdin-empty`, `not-json`, `not-oxlint-report`, `report-invalid`, `file-count`, `no-file-list`, `no-baseline`, `baseline-unreadable`, `duplicate-entries`, `baseline-exists` or `base-unresolved`. Then `past` and `stale`, each a list of `{ file, rule, kind, baseline, found }`; `unreasoned`, a list of `{ file, rule, kind }`; and `ruleless`, a list of `{ file, line, directive }`. Two more optional keys: `pruned`, as `{ base, lowered, dropped }` with each list of `{ file, rule, kind, baseline, found }`, and `written`, as `{ file, entries }`. Optional keys use `Schema.optionalKey`. All four failure lists are always present: `prune` leaves them empty (§5.18).
- **Report or not.** A JSON object with neither `diagnostics` nor `number_of_files`, or JSON that is not an object, is `not-oxlint-report`. Any other decode failure is `report-invalid`: its message names the `invalid` path and the `accepts` of `oxlint-report`. This keeps `{"files":[]}` apart from a report whose `number_of_files` moved.
- **Rule spelling, filename normalisation, linted extensions, the reading of `ignorePatterns`, and the reason `init` writes:** each is ported from phax, as the spec says. Where phax's tests and the spec disagree on a behaviour the brief ports unchanged (the reason `init` writes for a directive, a diagnostic's severity, the unused-directive diagnostics, and whether `init` writes when a directive names no rule), phax's tests win. The phase names the difference in its handoff for the maintainer. `prune`'s base, overwrite and exit are the spec's, not phax's.
- **phax's tests are split across three files by what they test:** `src/core/oxlint/phaxInit.test.ts` (reading directives and diagnostics, the initial baseline), `phaxCompare.test.ts` (compare) and `phaxPrune.test.ts` (prune). One file would pass Oxlint's `max-lines`. Each phase ports the cases for what it lands. phase-05 checks that every case of phax's file has its port.
- **Refusal codes.** A cwd where git cannot list files (not a repository) is refused with 2 and the reason `no-file-list`, and writes nothing. `--base` reaches git only as `git rev-parse --verify --quiet --end-of-options <ref>^{commit}`, then `git show <sha>:./oxlint-baseline.json`, so a ref spelled like an option is never read as one.

## Arbitrated questions

### q-reports — q-versions decided `recorded`: name the versions from the lockfile's to the latest at landing. Where do the tests' Oxlint reports come from, and which versions does `oxlint-report`'s `accepts` name? A phase can neither install another Oxlint release nor run Oxlint outside a test, and the lockfile holds Oxlint 1.95.0, not the 1.93 the spec assumes.

- maintainer-recorded — Before the run, the maintainer records one report per Oxlint release from 1.93.0 to the latest. Make an empty folder outside any git repository holding `a.ts` (`debugger;`) and `b.ts` (`export const isMissing = (value: number): boolean => value === NaN;`). In it, run `pnpm dlx oxlint@<version> -f json . > <repo>/src/contracts/testing/oxlintReports/<version>.json` for each release, then commit the files. phase-01 decodes each report, and `accepts` names the lowest to the highest recorded release. The tests also run the installed Oxlint end to end in phase-05. — abandons: a run that starts from the plan alone: the maintainer runs Oxlint once per release before `phax run`, and a report recorded from another project than the one given fails phase-01's decode test
- installed-only — The tests use only the Oxlint the lockfile installs (1.95.0), run on fixture repositories by phase-05 and written by hand in the small tests. `accepts` names `Oxlint 1.95` until a later change records another release. — abandons: the range q-versions promised at landing: 1.93, 1.94 and any newer release are read the same way but not named, so a user on one of them is told nothing

Recommendation: maintainer-recorded — It keeps the decided q-versions: a release is named because a recorded report proves it. The cost is a few `pnpm dlx` runs before the run, on a project this plan gives byte for byte. `installed-only` would quietly narrow a promise the maintainer has already made.

Decision: maintainer-recorded — by operator (Rémy Loubradou), 2026-12-04
Why: It keeps the decided q-versions: a release is named because a recorded report proves it. The cost is a few `pnpm dlx` runs before the run, on a project this plan gives byte for byte. `installed-only` would quietly narrow a promise the maintainer has already made. Advocate: The strongest case for installed-only: the run starts from the plan alone, with no hand-recorded files to get wrong, and names only the release the tests actually run. Principles: C1, C3, E0. Reversibility: cheap. Revised: none. Phase: phase-01.

## Decision log

- 2026-12-04 q-reports decided maintainer-recorded — operator (Rémy Loubradou)

---

## phase-01 — holdline oxlint init, with the formats and the shared read path {#phase-01-init}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** It designs what no code in holdline shows yet, and what every later phase repeats: adapters to git and oxc-parser, the core's use-case shape, and a command answering through verdicts and a stamped document. It also crosses every scope (contracts, core, adapters, cli). The policy names exactly this case for a stronger model.

A project pipes Oxlint's JSON report into `holdline oxlint init` and gets `oxlint-baseline.json`: one entry per file, rule and kind it has today, each with the reason `debt`. A report holdline cannot trust is refused with 2 and nothing is written. The three formats are exposed through `holdline/schemas`, with their JSON Schemas reachable as `holdline/json/<format>.schema.json`.

### Detailed instructions

- Start from the paused attempt, not from scratch. The plan's first run paused in this phase on `steme audit --format phax`, for two reasons in the maintainer's configuration, not in the phase's code. First, the core's concept `core.internal`, bound by folder, took the core's test files, so they could import neither `vitest` nor the `node:` modules their fixtures read. Second, the JSON Schemas under `json/` were in no scope. The maintainer fixed both in commit `0c28993`: a concept `core.tests` binds `src/core/**/*.test.ts` and `src/core/**/testing/**/*.ts` with the imports the tests scope allows, and the `tooling` scope takes `json/**`. With that fix, the paused attempt passes every gate (`pnpm check:full`, 1079 tests, and steme with no finding). The attempt's working tree is saved, as it was when it paused, in the local ref `refs/attempts/oxlint-baseline` (commit `ac6ca38`, on top of the plan's approval commit `91da9cd`).
- List what the attempt changed with `git show refs/attempts/oxlint-baseline --stat` (or `--name-status`). Restore each of its files exactly as it is there, creating the folder first, for example `git show refs/attempts/oxlint-baseline:src/core/oxlint/index.ts > src/core/oxlint/index.ts`. If the redirect is refused, read the file with `git show` and write it unchanged with the editing tools. Restore no protected path: the attempt changed none. Then run every gate, check the restored work against the instructions below and the expected handoff content, and finish only what is missing.
- Read phax through the ref only: `git show refs/sources/phax:scripts/lintBaseline.ts`, `git show refs/sources/phax:scripts/lint-baseline.ts` and `git show refs/sources/phax:tests/unit/lintBaseline.test.ts`. Take their behaviour, not their layout. holdline's formats, commands, answers and exit codes are the spec's (docs/specs/2612031848-oxlint-baseline.md) and this plan's preamble.
- Formats (`src/contracts/`, importing only `effect`). In `oxlintBaseline.ts`, declare the written format `oxlint-baseline` at stamp `0.1.0` with no frozen shape. Its body is `{ entries: Array<{ file: string, rule: string, kind: "diagnostic" | "line" | "file", count: integer >= 1, reason: string }> }`. Its `comment` is the spec's `$comment` text, exactly: "Written by holdline: the Oxlint findings and disable directives this repository accepts, each with its reason. Fix the code and run `holdline oxlint prune` to remove an entry; only the maintainer adds one, by hand, with its reason."
- In `checkAnswer.ts`, declare the written format `check-answer` at `0.1.0` with `comment: null`, holding the body described in the preamble's Technical arbitrations, every refusal reason included.
- In `oxlintReport.ts`, declare the read format `oxlint-report`: `{ diagnostics: Array<{ filename: string, code: string, severity: string }>, number_of_files: number }`, with extra keys ignored. If phax reads a diagnostic that has no `code`, make `code` an optional key. `accepts` follows the q-reports decision: either "Oxlint <lowest> to <highest>" from the recorded reports, or "Oxlint 1.95". Its JSON Schema's `description` then reads as in the spec's indicative example.
- Register the three formats in `src/contracts/holdline.ts` and update its header comment. Run `pnpm gen:json-schemas` to write `json/oxlint-baseline.schema.json`, `json/check-answer.schema.json` and `json/oxlint-report.schema.json`. Never write these files by hand. `history.lock.json` stays `{ "formats": {} }`: nothing is released.
- `package.json`: add `"./json/*": "./json/*"` to `exports`, in this phase, beside the first `json/` files. Change nothing else there: the maintainer adds `oxc-parser` before the run.
- Extend `src/contracts/door.test.ts` so that the temporary package also holds `json/` (symlink or copy it). The child process resolves `holdline/json/<format>.schema.json` by name for each of the three formats, for example with `import.meta.resolve`, and the file it resolves exists. Keep the existing assertions.
- In `src/contracts/oxlintFormats.test.ts`, test the three formats. A baseline written with `holdline.write("oxlint-baseline", …)` is read back by `parseDocument` with format `oxlint-baseline` and stamp `0.1.0`. `formats` lists the two written formats and the read one. If q-reports is `maintainer-recorded`, every file under `src/contracts/testing/oxlintReports/` decodes with `parse["oxlint-report"]`, holding `eslint(no-debugger)` for `a.ts` and `eslint(use-isnan)` for `b.ts`, and `accepts` names the lowest and the highest file. If it is `installed-only`, a report written by hand in the test, shaped like Oxlint 1.95's, decodes. Two cases give `invalid` with their path: `number_of_files` renamed `files_count`, and a first diagnostic whose `filename` is a number.
- The shared baseline (`src/core/baseline/`, pure, reached through `index.ts`). `entries.ts` holds a key (file, rule, kind as a string) and found counts per key, built from a list of occurrences. It also holds entries ordered by file, then rule, then kind (plain string comparison, so the order is stable), the duplicated keys of an entry list, and `initialEntries(found)`: one entry per key whose count is above 0, with that count and the reason `debt`. Export only what this phase's code uses.
- The Oxlint core (`src/core/oxlint/`, reached through `index.ts`, importing `../baseline/index.js` and the contracts). `report.ts` reads the report text into diagnostics and `number_of_files`, or a refusal. The refusals: `stdin-terminal`, `stdin-empty` (the text is empty), `not-json`, `not-oxlint-report` and `report-invalid`, the last naming the path and `accepts`, as the preamble settles. It also spells the rule as phax does (`eslint(no-console)` becomes `eslint/no-console`) and normalises `filename` to the listed files' relative POSIX path as phax does. `directives.ts` turns the comments of a file (value, line, line or block) into directives. It reads `oxlint-disable…` and `eslint-disable…`: `-next-line` and `-line` are kind `line`, a bare `-disable` is kind `file`. It reads the rules named (comma-separated, spelled as phax spells them) and the reason after ` -- `. A directive that names no rule is ruleless and is kept with its file, line and directive word. `found.ts` counts the diagnostics, whatever their severity, under kind `diagnostic`, and the directives once per rule they name, all per file, rule and kind, never by line. It also checks `number_of_files` against the number of listed files, refusing with `file-count` and both numbers. `init.ts` is the `init` use case, following the preamble's ordering: the report, then the listed files (`no-file-list` when they cannot be listed), then the count, then `baseline-exists` when the file is there (its message names `holdline oxlint prune`). Then come the found counts and the ruleless directives (exit 1, naming each file and line), then the entries and the text to write, through `holdline.write`. Port phax's behaviour on whether `init` writes when a directive names no rule.
- The adapters (`src/adapters/`). `stdin.ts` answers `{ kind: "terminal" }` when `process.stdin.isTTY`, and otherwise the whole text read from `process.stdin` as UTF-8, inside an `Effect`. `git.ts` lists the files git tracks and the untracked files it does not ignore, in cwd, with `git ls-files -z --cached --others --exclude-standard` through `spawnSync` with an argv array and no shell, de-duplicated. It answers a failure when cwd is not a repository. `listedFiles.ts` keeps the files with an extension Oxlint lints (phax's list) and drops those matched by the `ignorePatterns` of `.oxlintrc.json` at cwd's root. It reads that file's comments and trailing commas with a small strings-aware reader, never `new RegExp` from a variable, and matches with `path.matchesGlob` following phax's handling of a pattern ending in `/` or holding no `/`. `comments.ts` parses each listed file with `oxc-parser`'s `parseSync(path, text)` and answers its comments with their 1-based start line. `baselineFile.ts` says whether `oxlint-baseline.json` exists in cwd and writes it whole. Effectful reads return `Effect`s. No `process.env` anywhere, no `node:os` or `node:util` (steme refuses them in adapters).
- The command (`src/cli/`, no `node:` module). In `oxlint.ts`, declare the group `oxlint` ("Holds Oxlint's findings against oxlint-baseline.json") with the command `init`, summary "Write oxlint-baseline.json from Oxlint's report, once", taking no option. It reads no runner `stdin` source. `run` calls the core use case with the adapters, writes `write` when it is not null, and succeeds with the answer. Set the output contract so that `--json` prints the stamped `check-answer`, the `verdicts` 1 and 2 as the preamble settles, a `render` in `oxlintText.ts` ("✓ wrote oxlint-baseline.json: <n> entries, each with the reason `debt`", or the ruleless lines under "✗ a directive that names no rule"), and `notes` with the refusal sentence on stderr. Register the group in `src/cli/main.ts`'s `commands` and update its header comment.
- Run `pnpm gen:usage-spec`, then `pnpm gen:reference`, and commit both outputs. Never edit `holdline.usage.kdl` or `docs/cli/reference.md` by hand.
- Test helpers. `src/adapters/testing/fixtureRepository.ts` creates a git repository in `mkdtemp`, writes files, commits with `git -c user.name=holdline -c user.email=holdline@example.invalid -c commit.gpgsign=false`, and removes the folder. `src/cli/testing/runHoldline.ts` runs `process.execPath --import <tsx resolved from the repository, e.g. import.meta.resolve("tsx")> <absolute src/cli/main.ts> …args` with a given cwd and stdin text, and answers code, stdout and stderr. Every export of a helper must be used, or Knip fails.
- Tests: one beside each module, as the Test strategy lists. Port into `src/core/oxlint/phaxInit.test.ts` every case of phax's `lintBaseline.test.ts` about reading directives, reading diagnostics and the initial baseline, adapted only where the input moves from a spawned process to stdin.
- `docs/formats.md`: replace the sentence saying no format exists yet with the three formats: `oxlint-baseline` (written, 0.1.0, a baseline with `$comment`), `check-answer` (written, 0.1.0) and `oxlint-report` (read, with the versions it accepts). Add a line saying each schema is reachable as `holdline/json/<format>.schema.json`.
- Guardrails: no `as`, `!`, `any`, `oxlint-disable` or `@ts-*` comment, and no overload looser than its signature. Keep each file under Oxlint's `max-lines` and each non-test function under `max-lines-per-function`, and split a module rather than loosen anything. Every parameter you write is readonly.

### Planned files to create

- `src/contracts/oxlintBaseline.ts`
- `src/contracts/checkAnswer.ts`
- `src/contracts/oxlintReport.ts`
- `src/contracts/oxlintFormats.test.ts`
- `json/oxlint-baseline.schema.json`
- `json/check-answer.schema.json`
- `json/oxlint-report.schema.json`
- `src/core/baseline/index.ts`
- `src/core/baseline/entries.ts`
- `src/core/baseline/entries.test.ts`
- `src/core/oxlint/index.ts`
- `src/core/oxlint/report.ts`
- `src/core/oxlint/report.test.ts`
- `src/core/oxlint/directives.ts`
- `src/core/oxlint/directives.test.ts`
- `src/core/oxlint/found.ts`
- `src/core/oxlint/found.test.ts`
- `src/core/oxlint/init.ts`
- `src/core/oxlint/init.test.ts`
- `src/core/oxlint/phaxInit.test.ts`
- `src/adapters/stdin.ts`
- `src/adapters/git.ts`
- `src/adapters/git.test.ts`
- `src/adapters/listedFiles.ts`
- `src/adapters/listedFiles.test.ts`
- `src/adapters/comments.ts`
- `src/adapters/comments.test.ts`
- `src/adapters/baselineFile.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/oxlint.ts`
- `src/cli/oxlintText.ts`
- `src/cli/oxlintInit.test.ts`
- `src/cli/testing/runHoldline.ts`

### Planned files to edit

- `src/contracts/holdline.ts`
- `src/contracts/door.test.ts`
- `src/cli/main.ts`
- `package.json`
- `holdline.usage.kdl`
- `docs/cli/reference.md`
- `docs/formats.md`

### Optional files that may be edited

- `src/contracts/holdline.test.ts`
- `src/cli/main.test.ts`
- `src/core/oxlint/answer.ts`

### Boundary contracts

cli → core: the cli needs, per command, a decision from gathered inputs. `src/core/oxlint/index.ts` provides `init(inputs)`, which answers `{ answer, write }`. Each input is a function returning an `Effect`: `stdin()` answers terminal or text, `listed()` answers the listed files with their comments or a listing failure, and `baselineExists()` answers a boolean. core → contracts: core writes through `holdline.write` and decodes through `holdline.parse`. adapters → git and oxc-parser: argv arrays, no shell, cwd-relative POSIX paths. Shapes may change for the code's sake; the order of refusals and the `{ answer, write }` split may not.

### Test strategy

- the three formats are listed by `holdline/schemas`, their `json/` files are fresh, and each resolves as `holdline/json/<format>.schema.json` from a built package — medium · smoke · the built package's resolution and staleJsonSchemaFiles returning nothing · in-phase · ac-formats
- a baseline written by `init` is read by `parseDocument` as `oxlint-baseline` at stamp 0.1.0 — small · example · parseDocument's result · in-phase · ac-formats
- a renamed `number_of_files` and a numeric `filename` are refused naming the path and the accepted Oxlint versions — small · table · the invalid path and the format's accepts · in-phase · ac-moved-field
- a terminal, empty stdin, `{oops` and Knip-like JSON are each refused with their own reason, never read as zero findings — small · table · the refusal reason per input · in-phase · ac-no-report
- a directive is counted once per rule it names, under `line` or `file`, and one that names no rule is reported with its file and line — small · table · expected counts per file, rule and kind and the ruleless list · in-phase · ac-directive-kinds
- init exits 1 naming the file and the line of a directive that names no rule — medium · example · exit code and the named file and line · in-phase · ac-ruleless
- diagnostics are counted per file and rule whatever their severity and line — small · example · expected counts · in-phase · ac-diagnostic-count
- a `number_of_files` one below, equal to and one above the listed files refuses, passes and refuses, naming both numbers and writing nothing — small · boundary · the refusal message and a null write · in-phase · ac-partial-run
- the listed files are the tracked and untracked unignored files with a linted extension outside the root ignorePatterns — medium · example · the expected list on a fixture repository · in-phase · ac-listed-files
- oxc-parser comments come with their start line in .ts, .tsx and .js files — medium · example · expected comment values and lines · in-phase
- init writes `$schema` first, `$comment` second, then entries ordered by file, rule and kind with the reason debt — medium · smoke · the expected file text · in-phase · ac-init
- init refuses an existing baseline with 2 naming prune and leaves its bytes unchanged — medium · example · exit code, message and the file's bytes before and after · in-phase · ac-init-refuses
- init gives the same exit with and without --json, and under --json stdout is one check-answer that parseDocument reads — medium · smoke · exit code pairs and parseDocument's result · in-phase · ac-json-answer
- phax's cases for reading directives, diagnostics and the initial baseline pass on the port — small · example · phax's own expectations at a5bbcf4 · in-phase · ac-phax-tests

### Implementation order

1. List the attempt's files with `git show refs/attempts/oxlint-baseline --stat`, restore each exactly as it is there, and run every gate.
2. Check the restored work against this phase's instructions and expected handoff content; finish only what is missing, in the order below.
3. Read phax's three files through the ref.
4. Formats in src/contracts/, then `pnpm gen:json-schemas`, the export, the door test and docs/formats.md.
5. src/core/baseline/ (entries), then src/core/oxlint/ (report, directives, found, init), with their tests and phaxInit.test.ts.
6. Adapters (stdin, git, listedFiles, comments, baselineFile) and the fixture-repository helper, with their tests.
7. src/cli/oxlint.ts and oxlintText.ts, registered in main.ts, then the process tests.
8. `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Excluded scope

- `holdline oxlint check` and `prune`, compare, stale entries, reasons and reading a base (phase-03 and phase-04).
- Running the real Oxlint in a test (phase-05).
- docs/oxlint.md (phase-05).
- Any edit to a protected path, a dependency, or ROADMAP.md.

### Verification

In a fixture repository holding a tracked `.ts` file with diagnostics and directives, `holdline oxlint init` given a report whose `number_of_files` matches the listed files exits 0. It writes `oxlint-baseline.json` with `$schema` `https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json` first. A second call exits 2 naming `holdline oxlint prune`, and the bytes stay the same. `holdline --help` lists `oxlint init`.

### Expected handoff content

The files restored from `refs/attempts/oxlint-baseline`, and anything finished or changed after restoring, each with its reason. The exact exports of `src/core/oxlint/index.ts` and `src/core/baseline/index.ts` with their signatures. The `check-answer` shape as implemented. The refusal reasons and their messages. How the output contract, `verdicts`, `render` and `notes` are wired in `src/cli/oxlint.ts`. The helpers' signatures (`fixtureRepository.ts`, `runHoldline.ts`). Phax's linted extensions, rule spelling and filename normalisation as ported. Every point where phax's tests and the spec disagree, and what phax's tests made the port do, including whether `init` writes when a directive names no rule. Which phax test cases went into phaxInit.test.ts, by title. Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.

### Commit subject

`feat(oxlint): holdline oxlint init, with the formats and the shared read path`

### Commit body

Add the formats oxlint-baseline and check-answer (written, stamped 0.1.0) and oxlint-report (read), their JSON Schemas under json/ and the ./json/* export. Add `holdline oxlint init`: it reads Oxlint's report on stdin, lists the files git tracks or leaves unignored with a linted extension outside the root ignorePatterns, reads their disable directives with oxc-parser, and writes one entry per file, rule and kind with the reason debt, once. A report that is missing, not JSON, not Oxlint's, holds a moved field or covers other files is refused with 2, and nothing is written. Ported from phax's lint baseline at a5bbcf4, with its cases for directives, diagnostics and the initial baseline.

---

## phase-02 — Review the pattern init sets {#phase-02-review}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium
**Mode:** interactive

The maintainer reviews, and corrects where needed, the shape phase-01 gave to everything `check` and `prune` will repeat, before two more phases build on it.

### Detailed instructions

- Do not write code in the first turn. Summarise for the person what phase-01 settled, then wait for their corrections.
- The use-case shape in `src/core/oxlint/index.ts`: inputs as functions returning `Effect`, called in refusal order, and the `{ answer, write }` split. phase-03 (`check`) and phase-04 (`prune`) add use cases of the same shape.
- The `check-answer` body in `src/contracts/checkAnswer.ts` and its refusal reasons: `check` fills `past`, `stale`, `unreasoned` and `ruleless`, and `prune` fills `pruned`. A field to rename is cheaper now.
- The command wiring in `src/cli/oxlint.ts`: the output contract, `verdicts`, `render` and `notes`, and the text lines in `src/cli/oxlintText.ts`, against the spec's §6 examples.
- The shared baseline module `src/core/baseline/`: whether what it exports is what `knip-baseline` will share.
- The test layout: `src/adapters/testing/fixtureRepository.ts`, `src/cli/testing/runHoldline.ts`, and the split of phax's tests into `phaxInit.test.ts`, `phaxCompare.test.ts` and `phaxPrune.test.ts`.
- Phax disagreements the handoff names: confirm each one, or have the code follow the spec instead and record that choice.

### Planned files to create

- (none)

### Planned files to edit

- (none)

### Optional files that may be edited

- `src/contracts/checkAnswer.ts`
- `src/contracts/oxlintBaseline.ts`
- `src/contracts/oxlintReport.ts`
- `src/contracts/oxlintFormats.test.ts`
- `json/check-answer.schema.json`
- `json/oxlint-baseline.schema.json`
- `json/oxlint-report.schema.json`
- `src/core/baseline/index.ts`
- `src/core/baseline/entries.ts`
- `src/core/baseline/entries.test.ts`
- `src/core/oxlint/index.ts`
- `src/core/oxlint/report.ts`
- `src/core/oxlint/directives.ts`
- `src/core/oxlint/found.ts`
- `src/core/oxlint/init.ts`
- `src/core/oxlint/init.test.ts`
- `src/adapters/listedFiles.ts`
- `src/adapters/git.ts`
- `src/adapters/comments.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/oxlint.ts`
- `src/cli/oxlintText.ts`
- `src/cli/oxlintInit.test.ts`
- `src/cli/testing/runHoldline.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Test strategy

- (none)

### Implementation order

1. Summarise phase-01's settled shapes for the person.
2. Apply the corrections they ask for, regenerating `json/` and the usage files if a shape or a help text changes.

### Excluded scope

- `check` and `prune` themselves.
- Anything the person does not ask for.

### Verification

The person's corrections, if any, leave `holdline oxlint init` passing its tests, and the generated files fresh.

### Expected handoff content

What the person confirmed and what they changed, file by file, so that phase-03 and phase-04 follow the corrected pattern. The final exports of `src/core/oxlint/index.ts` and the final `check-answer` shape.

### Commit subject

`refactor(oxlint): apply the review of init's pattern`

### Commit body

Apply the maintainer's review of the shape phase-01 set for the oxlint commands: the core's use cases, the check-answer body, the command wiring and the test helpers that check and prune repeat.

---

## phase-03 — holdline oxlint check {#phase-03-check}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

A project pipes Oxlint's report into `holdline oxlint check` and learns, in one answer, every count past its baseline, every stale entry naming `holdline oxlint prune`, every entry without a reason and every directive that names no rule. It exits 0, 1 or 2, and never writes a file.

### Detailed instructions

- Follow the pattern phase-01 set, as corrected by phase-02: read their handoffs for the exact exports, the `check-answer` shape and the helpers. Read phax's compare through the ref (`git show refs/sources/phax:scripts/lintBaseline.ts`, its `compare`, and the matching cases of `tests/unit/lintBaseline.test.ts`).
- `src/core/baseline/compare.ts`, exported from `index.ts`: given found counts and entries, list the past keys (a found count above its entry's count, a missing entry counting as 0), the stale entries (an entry's count above the found count), and the entries whose reason is empty or only whitespace. Each count item is `{ file, rule, kind, baseline, found }`, ordered like the entries.
- `src/core/oxlint/check.ts`, exported from `index.ts`, is the `check` use case. Its order: the report, the listed files, the file count. Then the baseline file: missing gives `no-baseline`, naming `holdline oxlint init`. Then parse it with `holdline.parse["oxlint-baseline"]`: any failure is `baseline-unreadable`, with the failure's kind and message, so `newer-release` asks to upgrade holdline and `invalid` names the path. Then two entries with the same file, rule and kind give `duplicate-entries`, naming them. Then compare, adding the ruleless directives. `write` is always null.
- Add `src/adapters/baselineFile.ts` reading `oxlint-baseline.json` as text, or missing.
- Add the command `check` to the `oxlint` group in `src/cli/oxlint.ts`, summary "Compare Oxlint's report on stdin with oxlint-baseline.json; write nothing", with the same wiring as `init`. Its text lines in `src/cli/oxlintText.ts` follow the spec's §6 examples. On a pass: "✓ oxlint: nothing past the baseline (<n> entries, <d> debt)". On a failure, a heading per non-empty list: "✗ past the baseline", "✗ above what the code has — run `holdline oxlint prune`", "✗ without a reason", "✗ a directive that names no rule". Each line names file, rule, kind and `baseline → found`, or `file:line  // <directive>`.
- Port into `src/core/oxlint/phaxCompare.test.ts` every case of phax's test file about compare, adapted only where the input moves to stdin. If one disagrees with the spec, phax wins, and the handoff names it.
- Regenerate `holdline.usage.kdl` and `docs/cli/reference.md` with `pnpm gen:usage-spec`, then `pnpm gen:reference`. If `check-answer` must change, change it in place and run `pnpm gen:json-schemas`.
- Process tests in `src/cli/oxlintCheck.test.ts` use the fixture-repository helper and hand-built reports whose `number_of_files` equals the listed files, except in the partial-report case. Each case also asserts that the baseline's bytes are unchanged.
- Use fast-check for the metamorphic test, with a fixed `seed` in its parameters.

### Planned files to create

- `src/core/baseline/compare.ts`
- `src/core/baseline/compare.test.ts`
- `src/core/oxlint/check.ts`
- `src/core/oxlint/check.test.ts`
- `src/core/oxlint/phaxCompare.test.ts`
- `src/cli/oxlintCheck.test.ts`

### Planned files to edit

- `src/core/baseline/index.ts`
- `src/core/oxlint/index.ts`
- `src/adapters/baselineFile.ts`
- `src/cli/oxlint.ts`
- `src/cli/oxlintText.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/contracts/checkAnswer.ts`
- `json/check-answer.schema.json`
- `src/core/baseline/entries.ts`
- `src/core/oxlint/found.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/testing/runHoldline.ts`

### Boundary contracts

cli → core: `check(inputs)` answers `{ answer, write: null }`, its inputs being phase-01's plus `baselineText()`, which answers the working copy's text or missing. core → contracts: the baseline is read with `holdline.parse["oxlint-baseline"]`, and its failure kind and message are carried into the refusal unchanged.

### Test strategy

- a baseline that matches its project passes with 0 and its bytes are unchanged — medium · smoke · exit code, stdout and the file's bytes · in-phase · ac-clean
- a new `oxlint-disable-next-line no-console` with no entry exits 1 naming the file, the rule, line, 0 and 1 — medium · example · exit code and the answer's past list · in-phase · ac-new-directive
- two diagnostics on other lines against an entry of 2 pass, and a third exits 1 naming 2 and 3 — small · example · the answer's past list · in-phase · ac-diagnostic-count
- an entry above what the code has exits 1 naming it, its count, the found count and holdline oxlint prune — medium · example · exit code and the stale lines · in-phase · ac-stale
- an entry whose reason is whitespace exits 1 naming it — small · boundary · the unreasoned list for empty, spaces and a word · in-phase · ac-no-reason
- a directive that names no rule fails check whatever the baseline holds — medium · example · exit code and the named file and line 14 · in-phase · ac-ruleless
- one past count, one stale entry, one entry without a reason and one ruleless directive all appear in one --json answer — medium · smoke · the four lists of the check-answer · in-phase · ac-all-reported
- empty stdin, `{oops`, Knip-like JSON and a terminal each exit 2 naming which, and leave the baseline's bytes unchanged — medium · table · exit code, message and the file's bytes · in-phase · ac-no-report
- a recorded report with `number_of_files` renamed, and one with a numeric filename, exit 2 naming the path and the accepted versions — medium · example · exit code and the message's path and versions · in-phase · ac-moved-field
- a report of part of the project exits 2 naming both numbers — medium · example · exit code and the two numbers · in-phase · ac-partial-run
- check with no baseline file exits 2 naming holdline oxlint init and writes nothing — medium · example · exit code, message and no file created · in-phase · ac-no-baseline
- a baseline stamped 0.5.0, one with a string count and one with a duplicated key each exit 2 naming newer-release, `entries[1].count` or the key — medium · table · exit code and message per baseline · in-phase · ac-baseline-unreadable
- a passing, a failing and a refused check exit the same with and without --json, and the JSON is a stamped check-answer — medium · table · exit code pairs and parseDocument's result · in-phase · ac-json-answer
- reordering the entries or the diagnostics does not change the answer — small · metamorphic · the answer of the original order · in-phase
- phax's compare cases pass on the port — small · example · phax's own expectations at a5bbcf4 · in-phase · ac-phax-tests

### Implementation order

1. src/core/baseline/compare.ts and its tests.
2. src/core/oxlint/check.ts, its tests and phaxCompare.test.ts.
3. The baseline-file read in the adapter.
4. The `check` command and its text, then the process tests.
5. `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Excluded scope

- `prune` and reading a base (phase-04).
- Comparing the baseline with the git base (`shrink-against-base`).
- Real Oxlint in tests, and docs/oxlint.md (phase-05).

### Verification

In a fixture repository, `holdline oxlint init` followed by `holdline oxlint check` on the same report exits 0. Adding one directive makes `check` exit 1, naming it. Under `--json`, the same calls print a `check-answer` with the same exit codes. `holdline --help` lists `oxlint check`.

### Expected handoff content

The exports added to both core facades, with signatures. The text lines as implemented. Which phax cases went into phaxCompare.test.ts, by title, and every disagreement between phax's tests and the spec, with what the port does. Any change to `check-answer`. Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.

### Commit subject

`feat(oxlint): holdline oxlint check`

### Commit body

Add `holdline oxlint check`: it compares the found counts with oxlint-baseline.json and reports, in one answer, every count past the baseline, every entry above what the code has (naming holdline oxlint prune), every entry without a reason and every directive that names no rule. It exits 0 when nothing fails, 1 when something does, and 2 for a report, file count or baseline it cannot trust, and it never writes. Ported from phax's compare at a5bbcf4, with its cases.

---

## phase-04 — holdline oxlint prune from a base {#phase-04-prune}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The base, the overwrite and the exit are the spec's own (q-prune decided `other`), with no phax code behind them. A wrong reading here can let `prune` grow or empty a baseline, so the phase takes a higher effort than the default.

After fixing code, `holdline oxlint prune` reads the baseline committed at `HEAD`, or at `--base <ref>`. It lowers each stale entry to what the code has, drops those lowered to 0, keeps every reason and overwrites the file. Anything added since the base is erased. It exits 0 unless the report, the file count or the base cannot be trusted, in which case it exits 2 and writes nothing.

### Detailed instructions

- Follow the pattern of phases 01 to 03 (read their handoffs). Read phax's `prune` through the ref (`git show refs/sources/phax:scripts/lintBaseline.ts`) and its cases in `tests/unit/lintBaseline.test.ts`. phax supplies only the lowering. The base, the overwrite and the exit are the spec's (§5.15 to §5.18, and q-prune's decision).
- `src/core/baseline/prune.ts`, exported from `index.ts`: given found counts and the base's entries, lower each stale entry to its found count, drop those lowered to 0, keep every reason and the entries that are not stale, and never add or raise an entry. It answers the entries and the lowered and dropped items.
- `src/core/oxlint/prune.ts`, exported from `index.ts`, is the `prune` use case. Its order: the report, the listed files, the file count. Then the base: an unresolvable ref gives `base-unresolved`, and no `oxlint-baseline.json` at it gives `no-baseline`, both naming the base and `holdline oxlint init`. Then parse the base's text (`baseline-unreadable`), then `duplicate-entries`, then prune. `write` is the pruned baseline through `holdline.write`, written whatever the working copy holds, whether it is not JSON or does not exist. The answer's failure lists stay empty, and `pruned` holds `{ base, lowered, dropped }`. Never read the working copy of the file.
- `src/adapters/git.ts`: add `baselineAt(ref)`. It resolves with `git rev-parse --verify --quiet --end-of-options <ref>^{commit}`, then reads `git show <sha>:./oxlint-baseline.json` (cwd-relative). It answers resolved text, missing at the base, or base unresolved, using argv arrays and no shell.
- Add the command `prune` to the `oxlint` group, summary "Rewrite oxlint-baseline.json from the base's, lowered to what the code has", with the option `--base <ref>` (default `HEAD`, shown in help). Its text follows the spec: "✓ pruned oxlint-baseline.json from <base>: <l> lowered, <d> dropped", then one line per change, `baseline → found`, with ", dropped" on a dropped one.
- Port into `src/core/oxlint/phaxPrune.test.ts` phax's cases about prune's lowering, adapted only where the input moves to stdin. Where phax's runner behaviour (reading the working copy, its exit) differs from the spec's prune, leave that case out and name it in the handoff.
- Process tests in `src/cli/oxlintPrune.test.ts` commit baselines in fixture repositories with the helper. They create a branch `main` and a later `HEAD` for the base case. Each case asserts the file's bytes, or that the file is absent, after the run.
- The property test uses fast-check with a fixed `seed`.
- Regenerate `holdline.usage.kdl` and `docs/cli/reference.md` with `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Planned files to create

- `src/core/baseline/prune.ts`
- `src/core/baseline/prune.test.ts`
- `src/core/oxlint/prune.ts`
- `src/core/oxlint/prune.test.ts`
- `src/core/oxlint/phaxPrune.test.ts`
- `src/cli/oxlintPrune.test.ts`

### Planned files to edit

- `src/core/baseline/index.ts`
- `src/core/oxlint/index.ts`
- `src/adapters/git.ts`
- `src/adapters/git.test.ts`
- `src/cli/oxlint.ts`
- `src/cli/oxlintText.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/contracts/checkAnswer.ts`
- `json/check-answer.schema.json`
- `src/core/oxlint/check.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/testing/runHoldline.ts`

### Boundary contracts

cli → core: `prune(inputs)` answers `{ answer, write }`. Its inputs are phase-01's plus `baselineAtBase()`, which answers the base's text, missing at the base, or unresolved, already bound to the `--base` value. adapters → git: the ref reaches git only after `--end-of-options`. The path is read relative to cwd, so a project in a subfolder of its repository reads its own baseline.

### Test strategy

- an entry of 3 whose code has 1 is lowered with its reason kept, an entry of 2 whose code has 0 is dropped, and check then exits 0 — medium · example · the written file and the exits of prune then check · in-phase · ac-prune-lowers
- prune lowers a stale entry, adds or raises nothing for a past count, exits 0, and reports neither the past count nor a ruleless directive — medium · example · the written entries and the answer's empty failure lists · in-phase · ac-prune-adds-nothing
- a working copy with a hand-added entry, a raised count and an edited $comment, then one that is not JSON, then none, is overwritten with HEAD's entries — medium · table · HEAD's entries with the $schema and $comment holdline writes · in-phase · ac-prune-overwrites
- prune --base main writes main's count 3, and prune writes HEAD's count 2 — medium · example · the count written by each run · in-phase · ac-prune-base
- prune with no baseline at HEAD, and with --base no-such-ref, exits 2 naming what is missing and holdline oxlint init, and writes nothing — medium · example · exit code, message and the file's absence · in-phase · ac-no-baseline
- a base baseline stamped 0.5.0, one with a string count and one with a duplicated key each exit 2 and write nothing — medium · table · exit code, message and the file's bytes · in-phase · ac-baseline-unreadable
- prune given empty stdin, `{oops`, Knip-like JSON or a terminal exits 2 and leaves the file's bytes unchanged — medium · table · exit code and the file's bytes · in-phase · ac-no-report
- prune given a report of part of the project exits 2 naming both numbers and writes nothing — medium · example · exit code, message and the file's bytes · in-phase · ac-partial-run
- a pruned baseline never holds a key absent from the base, nor a count above the base's or below 1 — small · property · the invariant against the base's entries · in-phase
- baselineAt reads a committed file, says missing at a commit without it, and says unresolved for an unknown ref or one spelled like an option — medium · example · the adapter's answer per ref on a fixture repository · in-phase
- phax's prune cases pass on the port — small · example · phax's own expectations at a5bbcf4 · in-phase · ac-phax-tests

### Implementation order

1. src/core/baseline/prune.ts and its property and example tests.
2. baselineAt in src/adapters/git.ts and its tests.
3. src/core/oxlint/prune.ts, its tests and phaxPrune.test.ts.
4. The `prune` command, its `--base` option and its text, then the process tests.
5. `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Excluded scope

- Comparing the baseline with the git base in `check` (`shrink-against-base`).
- Reading a gate request's base from phax.
- What remains of ROADMAP's `prune-from-base` item: the maintainer settles it.
- Real Oxlint in tests, and docs/oxlint.md (phase-05).

### Verification

In a fixture repository with a committed baseline, fixing one directive and running `holdline oxlint prune` exits 0 and lowers that entry, and `holdline oxlint check` then exits 0. An entry added by hand to the working copy is gone after `prune`. `holdline --help` lists `oxlint prune`, and `holdline oxlint prune --help` shows `--base`.

### Expected handoff content

The exports added to both core facades and to `src/adapters/git.ts`, with signatures. The text lines as implemented. Which phax cases went into phaxPrune.test.ts, by title, which were left out because the spec's prune differs, and why. Any change to `check-answer`. Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.

### Commit subject

`feat(oxlint): holdline oxlint prune from a base`

### Commit body

Add `holdline oxlint prune [--base <ref>]`: it reads the baseline committed at the base (HEAD by default, never the working copy), lowers each entry above what the code has, drops those lowered to 0, keeps every reason, adds or raises nothing, and overwrites oxlint-baseline.json with the result, so an entry added since the base is erased. It exits 0 and reports nothing past, which is check's job. A report, file count or base it cannot trust exits 2 and writes nothing. The lowering is ported from phax at a5bbcf4, with its cases.

---

## phase-05 — The real Oxlint end to end, phax's tests complete, and the docs page {#phase-05-end-to-end}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The three commands are proved on the report the installed Oxlint writes for fixture repositories. Every case of phax's `lintBaseline.test.ts` has a passing port. `docs/oxlint.md` tells a maintainer and their agent how to write the baseline once, check it in CI, prune it after a clean-up and accept an exception.

### Detailed instructions

- List every test title of phax's file with `git show refs/sources/phax:tests/unit/lintBaseline.test.ts`. Map each one to its port in `src/core/oxlint/phaxInit.test.ts`, `phaxCompare.test.ts` or `phaxPrune.test.ts`, and port any case still missing into the file that matches its subject. A case about the spawned process (spawning Oxlint, reading its exit) is ported against stdin, or is named in the handoff as having no counterpart, with the spec section that replaces it. Put the full mapping in the handoff.
- `src/cli/oxlintRealOxlint.test.ts` runs the installed Oxlint, `path.join(<repository root>, "node_modules/.bin/oxlint")`, with argv arrays and no shell, in fixture repositories made with the fixture-repository helper. It pipes Oxlint's stdout into holdline through the `runHoldline` helper. Cover: `init` then `check` on `oxlint -f json .` exits 0 and 0. The listed-files repository from the spec (tracked `.ts`, untracked `.ts`, a `.gitignore`d `.ts`, a `.ts` under the root `.oxlintrc.json`'s `ignorePatterns`, a tracked `.md`) gets an Oxlint `number_of_files` of 2, and `init` writes the directives of the first two files only. `oxlint -f json src` on a repository that also has `lib/` makes `check`, `prune` and `init` exit 2, naming both numbers. Oxlint's own exit code is not asserted: holdline judges.
- Write `docs/oxlint.md` for its reader (spec §11): a maintainer adding holdline to a project linted by Oxlint, and the agent working in it. Cover `init` once and `git add`; `check` in CI and before each commit, with the recommended `{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check`, explaining `|| true` under `pipefail`; and `prune` after fixing code, starting from the baseline committed at HEAD, so an entry added by hand is committed first, plus `--base <ref>`. Then explain how an exception is accepted: by hand, one entry per file, rule and kind with its reason, or in Oxlint's `overrides` for a whole kind of file. Describe the exit codes 0, 1 and 2, `--json` and `check-answer`, the files holdline lists and the count guard, the Oxlint versions read, and what holdline does not do (run Oxlint, read its rules). Link `docs/formats.md` and `docs/cli/reference.md`.
- If a real report shows a behaviour phases 01 to 04 got wrong, fix it in the core or the adapters (optional files) and name it in the handoff. Never adjust a test's expectation to match the code.

### Planned files to create

- `src/cli/oxlintRealOxlint.test.ts`
- `docs/oxlint.md`

### Planned files to edit

- (none)

### Optional files that may be edited

- `src/core/oxlint/phaxInit.test.ts`
- `src/core/oxlint/phaxCompare.test.ts`
- `src/core/oxlint/phaxPrune.test.ts`
- `src/core/oxlint/report.ts`
- `src/core/oxlint/directives.ts`
- `src/core/oxlint/found.ts`
- `src/adapters/listedFiles.ts`
- `src/adapters/comments.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/testing/runHoldline.ts`
- `docs/formats.md`

### Boundary contracts

holdline → Oxlint's report: holdline reads only `diagnostics[].filename`, `diagnostics[].code` and `number_of_files`, and its file list must count what Oxlint linted. The real-Oxlint tests are the contract check between the git rule and Oxlint's own walk.

### Test strategy

- every case of phax's lintBaseline.test.ts has a port that passes, or is named with the spec section that replaces it — small · table · phax's test titles at a5bbcf4 · in-phase · ac-phax-tests
- on the installed Oxlint's report, init then check exits 0 and 0 — medium · smoke · the two exit codes and the written file · in-phase · ac-init
- on the installed Oxlint's report, a baseline matching the project passes check and keeps its bytes — medium · smoke · exit code and the file's bytes · in-phase · ac-clean
- holdline's listed files count what Oxlint linted in the spec's listed-files repository, and init keeps only the tracked and untracked .ts directives — medium · contract · Oxlint's number_of_files and the written entries · in-phase · ac-listed-files
- a report from `oxlint -f json src` makes check, prune and init exit 2 naming both numbers and writing nothing — medium · example · exit codes, the two numbers and the files' bytes · in-phase · ac-partial-run

### Implementation order

1. Map phax's test titles to their ports and port what is missing.
2. Write the real-Oxlint process tests.
3. Write docs/oxlint.md.

### Excluded scope

- README and the recommended flags in it (`npm-release`).
- holdline holding its own lint through this command.
- Any new command, option or format.
- ROADMAP.md: the maintainer ticks it when the run lands.

### Verification

The real-Oxlint tests pass on the lockfile's Oxlint. Every title of phax's test file appears in the handoff's mapping. The commands and outputs `docs/oxlint.md` shows match what the commands print.

### Expected handoff content

The mapping from each phax test title to its port, or to the spec section replacing it. The Oxlint version the real tests ran. Any behaviour the real reports corrected in the core or the adapters, with the reason. Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.

### Commit subject

`test(oxlint): prove the commands on real Oxlint and complete phax's tests; docs: add docs/oxlint.md`

### Commit body

Run init, check and prune on the report the installed Oxlint writes for fixture repositories. This proves that holdline's listed files count what Oxlint lints, and that a report of part of the project changes nothing. Complete the port of phax's lintBaseline tests at a5bbcf4, every case mapped. Add docs/oxlint.md: write the baseline once, check it in CI, prune it after a clean-up, and accept an exception.
