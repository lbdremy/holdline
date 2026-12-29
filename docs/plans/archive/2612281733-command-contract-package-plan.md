---
status: Completed
source-spec: docs/specs/2612281355-command-contract-package.md
completes-spec: true
approved:
  date: 2026-12-29
  baseline: 3df1384
---
# Command contract package

holdline's command line moves from its copy of the command library, `src/commands/`, to the published `@lbdremy/command-contract` 0.1.0. The work has three parts, and only the second is the run. The maintainer first allows the import and installs the package. The run's three phases then move holdline and leave the copy in place, unused. The maintainer last deletes the copy and every exception it needed, in a closing commit of the same pull request.

**Phases.** phase-01 records what the copy answers and runs the package's conformance suite. phase-02 makes each command declare only the codes it can answer, still on the copy. phase-03 moves holdline to the package.

**Before the run, by the maintainer**

1. On `main`, a commit that changes `standard/steme.standard.json` alone. Add `"npm:@lbdremy/command-contract"` to four lists: `vocabulary.scopes.cli.imports`, `vocabulary.scopes.tests.imports`, `vocabulary.concepts["cli.commands"].only` and `vocabulary.concepts["cli.composition"].only`. The first is needed because the scope bounds its concepts. One entry covers the package's three doors, as `npm:effect` covers `effect/Schema`. Do not add it to `cli.contracts`, `cli.renderers`, `core`, `adapters` or `contracts`. Leave the `commands` scope and every mention of `commands` as they are: the copy still needs them.
2. `steme.unit.json` needs no change: its globs already cover the command definitions, the composition and the tests, and its `commands` scope stays until the closing commit.
3. `knip.json` needs no change either. Its two entries keep the copy reachable once holdline no longer imports it, and its two exclusions still apply. Do not add the package to `ignoreDependencies`: Knip reports an ignored dependency that is used as a configuration hint, and holdline fails every hint.
4. Run `steme audit`, then push `main`, since the gate compares with `origin/main`.
5. On the branch the run starts from, which must contain that commit, and not before 2027-01-04: run `pnpm add --save-dev --save-exact @lbdremy/command-contract@0.1.0` and commit `package.json` and `pnpm-lock.yaml` (open question q-install). If pnpm refuses the version for its age, wait; `pnpm-workspace.yaml` stays unchanged. Do not push this commit to `main` alone, because Knip reports the package as unused until phase-01 lands. It goes in as a development dependency because phase-01 uses it in a test only, and Knip's production run would report a runtime dependency that no shipped code uses. phase-03 makes it a runtime dependency.

**After the run, one closing commit in the same pull request, by the maintainer**

1. `git rm -r src/commands` and `git rm src/cli/onlyHoldlineNamed.test.ts`.
2. `.oxlintrc.json`: remove the first two entries of `overrides` with their comments, the one that turns `typescript/no-explicit-any` off for `command.ts` and `define.ts`, and the one for `src/commands/**`.
3. `knip.json`: remove the whole `entry` key, whose two values are the copy's doors, and from `project` the two exclusions `!src/commands/contract/conformance/**!` and `!src/commands/contract/conformanceReport.ts!`. Remove the comment above `entry`, and reword the header comment, which speaks of the entries below.
4. `steme.unit.json`: remove `"commands": "src/commands/**"` from `scopes`. The `commands` concepts of `core` and `cli` stay.
5. `standard/steme.standard.json`: remove the scope `vocabulary.scopes.commands`, and `"commands"` from `scopes.cli.imports`, `scopes.tests.imports`, `cli.commands.only`, `cli.contracts.only` and `cli.composition.only`. Remove `"node:worker_threads"` from `scopes.tests.imports`: only the copy's `boundedSpawn.ts` imports it.
6. `package.json` and `pnpm-lock.yaml`: `pnpm remove commander`. It must wait until here because the copy imports it.
7. `scripts/package/verify.sh`: the expected list becomes `@lbdremy/command-contract,effect,jsonc-parser,oxc-parser`, and the message says four dependencies again.
8. `oxlint-baseline.json`: run `pnpm lint:prune`. The nine entries under `src/commands/` go, and the one for `src/contracts/history.test.ts` stays with its reason.
9. Run `pnpm check:full`, `steme audit`, `pnpm build` and `pnpm package:verify`, with the recorded answers of phase-01 still in place. CI runs the package check on Node 22.12.0.
10. Add an import of the package to a file of `src/core/`, then to a renderer of `src/cli/`. `steme audit` must fail naming each one, and pass once both are removed.
11. Delete the recording, `src/cli/keptAnswers.test.ts` and `src/cli/testing/keptAnswers.json.fixture`, run `pnpm check:full` again, and commit.

`NOTICE` stays, since other code of holdline is ported from phax. So does `src/cli/testing/typeEscapes/unwiredOxlintrc.jsonc.fixture`, a snapshot that names the copy. The ROADMAP's two items are the maintainer's to tick.

**Criteria that only the closing commit can meet:** `ac-no-copy`, `ac-dependency` (`commander` is still listed after the run), `ac-installs` (the same list), `ac-config-clean`, `ac-lint-debt` and `ac-boundary`. No phase claims them. `ac-same-surface` is met in phase-03 and checked again at step 9.

**In every phase**

- `src/commands/`, `ROADMAP.md`, `pnpm-workspace.yaml` and the protected paths of `phax.json` are not edited.
- No baseline is raised, no override added, and there is no `as`, `!`, `any` or comment that silences a checker. If a type of the package does not fit, stop and write it down for the package's repository.
- Any exit code, stdout or stderr that differs from the copy's without being named by the spec stops the phase. Report it in the handoff; never adapt the recording to it.
- Oxlint holds a file to 300 lines, tests included, and `src/cli/main.test.ts` is at its limit: add nothing to it.

## Gate profile

`standard`

## Required commands

- `pnpm gen:usage-spec`
- `pnpm gen:reference`

Both commands are already in `security.agentCommands` of `phax.json`, and `pnpm gen:reference` needs the `usage` CLI that `mise.toml` pins, so nothing has to be added when q-install is decided as recommended. If it is decided `grant-pnpm-add`, the maintainer adds `pnpm add` to `security.agentCommands` before the run and to this list. `pnpm package:verify` is not listed: it installs from npm, so CI and the maintainer run it, not a phase.

## Technical arbitrations

- The copy's answers are recorded in one file, `src/cli/testing/keptAnswers.json.fixture`, which no later phase edits. The test holds the spec's named differences as code and applies them to the recording before comparing byte for byte. Loss accepted: the test carries transformations that would be simpler as an updated snapshot. In exchange, an unnamed difference cannot be accepted by regenerating a file.
- The recording goes with the copy, in the closing commit. Loss accepted: after it, nothing pins the commands' help and `--json-schema` byte for byte, so a later version of the package has to be compared again. Keeping it would make every future change of a help text edit a file that says what the copy answered.
- The seven commands stop declaring exit code 1 before the move, on the copy. Loss accepted: one more phase. In exchange, the `--json-schema` difference and the package's differences are each checked alone.
- The package is a development dependency until phase-03, then a runtime one. Loss accepted: the manifest is touched twice. Knip leaves no other order, since the recording must come before the import changes and a runtime dependency must be used by shipped code.
- `commander` stays in `package.json` during the run, beside the package, and `scripts/package/verify.sh` expects five dependencies until the closing commit. Loss accepted: the run ends on a manifest that is not the spec's.
- The formats' properties call `fc.assert` with a fixed seed written in the test, as holdline's other property tests do, and assert inside the property so that fast-check's own report is the failure message. Loss accepted: the `PROPERTY_RUNS` deep pass and the ready-made replay command, as decided in the spec's q-harness.

## Arbitrated questions

### q-install — How does `@lbdremy/command-contract` 0.1.0 reach `package.json`, `pnpm-lock.yaml` and `node_modules`, when no session of a run may install a package today?

- maintainer-adds — The maintainer installs it as a development dependency on the branch the run starts from. phase-03 moves its line to the runtime dependencies in `package.json` and its three lines in `pnpm-lock.yaml`, by hand. — abandons: A run that stands alone: the dependency lands in a commit no phase made and that leaves Knip failing until phase-01, and a phase edits the lockfile by hand, which only CI's `pnpm install --frozen-lockfile` then verifies.
- grant-pnpm-add — Grant `pnpm add` to the run's sessions: phase-01 installs the package and phase-03 makes it a runtime dependency with the same command. — abandons: The registry boundary: a session can download any package from npm into the worktree, run its code through a test it writes, and rewrite the lockfile that CI and the release install from.

Recommendation: maintainer-adds — The package and its exact version are already settled, so installing it is one command that the maintainer can review. The hand edit in phase-03 moves lines without changing them, and CI refuses a lockfile that does not match the manifest. A grant would give every session of the run a path to the registry for one package known in advance.

Decision: maintainer-adds — by operator (Rémy Loubradou), 2026-12-28
Why: The package and its version are settled, so installing it is one command to review. The run's sessions keep no access to the registry. Advocate: The strongest case for grant-pnpm-add: the run would stand alone. The package would arrive in the phase that first uses it, no commit would leave Knip failing in between, and pnpm would write the lockfile instead of a phase moving its lines by hand. Principles: C2, C4, E0. Reversibility: cheap. Revised: none. Phase: phase-01.

## Decision log

- 2026-12-28 q-install decided maintainer-adds — operator (Rémy Loubradou)

---

## phase-01 — Record the copy's answers and run the package's conformance suite {#phase-01-record-and-conformance}

**Recommended model:** claude-sonnet-5-6
**Recommended effort:** medium

What the move will be judged by is in place before any existing import changes: the exact answers the copy gives today are recorded and tested, and the package's own conformance suite holds on the versions of `effect` and `commander` that holdline installs.

### Detailed instructions

- First check that `package.json` lists `@lbdremy/command-contract` at exactly `0.1.0` under `devDependencies` and that `node_modules/@lbdremy/command-contract` exists. The maintainer adds it before the run (q-install). If q-install was decided `grant-pnpm-add`, run `pnpm add --save-dev --save-exact @lbdremy/command-contract@0.1.0` instead. If the package is missing and the command is not granted, or if pnpm refuses the version for its age, stop and say so in the handoff.
- Change no import of `src/cli/main.ts`, `src/cli/base.command.ts`, the three `src/cli/*.command.ts` files or any existing test: holdline must still run on the copy when the answers are recorded.
- Create `src/cli/keptAnswers.test.ts`. It runs each call below through `runHoldline` of `src/cli/testing/runHoldline.ts`, each in a new project of `raiseProject()` (`src/cli/testing/oxlintRaiseProject.ts`) with `commit()` called and the project removed afterwards. The input on stdin is that module's `REPORT`.
- The calls are: `--help` at the root, for `oxlint`, `tsconfig` and `knip`, and for each of the twelve commands; `--version`; no argument; `--json-schema`; `frobnicate`, with and without `--json`; `--colour`, with and without `--json`; `oxlint check --colour`, with and without `--json`; `--usage --colour`; `oxlint check` without `--base`; `oxlint check --base -` and `oxlint check --base=-`; `oxlint raise --reason -` and `oxlint raise --reason=-`. Name each call by its words, as `holdline oxlint check --base -`.
- Before comparing or recording, replace in stdout and stderr what changes from one run to the next: the version of `package.json` by `<version>`, the full hash of the project's HEAD by `<commit>`, then its first seven characters by `<commit>`. The version must be replaced because CI's release rehearsal runs the tests again on the next version. Replace nothing else.
- Record the answers in `src/cli/testing/keptAnswers.json.fixture`: one JSON object, indented by two spaces, from each call's name to `{ code, stdout, stderr }`. The `.fixture` ending keeps oxfmt from rewriting it. To write it without a new command, use a temporary test that collects every answer and calls `toMatchFileSnapshot`, with a timeout of its own, and run it once with `pnpm test src/cli/keptAnswers.test.ts`. Then remove that temporary test.
- In its final form, the test reads the file with `readFileSync`, decodes it with an Effect `Schema.Record`, and compares each call's answer with `toStrictEqual` through `test.each`. A missing file, or a missing call, must fail and never be written again. A separate test checks that the recorded names are exactly the names of the calls.
- Say in the header comment that the file holds what the copy answered, that it is never regenerated, and that both files go when the copy is deleted.
- Create `src/cli/conformance.test.ts`. It imports `conformance` from `@lbdremy/command-contract/conformance` and `runner` from `@lbdremy/command-contract/commander`, which is the runner holdline's program is run with from phase-03 on. Read the package's installed declarations for the exact names. Follow `src/commands/contract/conformance/conformance.test.ts` for the shape: run the suite once with `Effect.runPromise`, then `test.each(report.cases)("$id", …)` comparing `{ held, why }` with `{ held: true, why: undefined }`, so that a case that fails shows its id and its reason. Leave no case out.
- In the same file, check that the report holds at least one case, and that a runner which does nothing (`run` succeeding with 0) leaves some cases not held, each with a non-empty `why`. This proves that the suite can fail.

### Planned files to create

- `src/cli/keptAnswers.test.ts`
- `src/cli/testing/keptAnswers.json.fixture`
- `src/cli/conformance.test.ts`

### Planned files to edit

- (none)

### Optional files that may be edited

- `package.json`
- `pnpm-lock.yaml`

### Boundary contracts

holdline's tests need proof that the runner applies what commands declare. The package provides it through its `./conformance` door: a function that takes a runner and answers a report of cases, each with an `id`, `held`, and a `why` when it does not hold.

### Test strategy

- each recorded call answers the recorded exit code, stdout and stderr on the copy — medium · example · the answers recorded from the copy, version and commit replaced · in-phase · ac-same-surface
- the recording holds every call of the list and no other — small · example · the list of the calls' names · in-phase
- every case of the package's conformance suite holds on the package's runner, and a case that does not hold shows its id and reason — small · contract · the suite's report, held with no why · in-phase · ac-conformance
- a runner that does nothing leaves cases not held, each with its reason — small · example · a non-empty list of cases not held, each with a non-empty why · in-phase

### Implementation order

1. Check that the package is installed.
2. Write the list of calls and the replacement of the version and the commit.
3. Record the answers with the temporary test, then switch to the read-only comparison.
4. Run the test twice, to see that nothing in the answers varies.
5. Write the conformance test.

### Excluded scope

- Any change to code that ships.
- Moving any existing import to the package.
- A recording of `holdline knip check -`, whose message the spec changes: phase-03 tests it.
- Editing `scripts/package/verify.sh`: the runtime dependencies do not change here.

### Verification

`git diff` shows no change to an existing file under `src/`. Searching the recording for the version of `package.json` finds nothing. The recorded `--help` of a command has the detailed list of its exit codes and no block between its options and its examples.

### Expected handoff content

Give the paths of the recording and its test, the number of calls, the two replacements made, and the exact export names and types found in the package's three doors, including how `defineProgram` takes `exitLabels`. Give the number of conformance cases, which the spec says is 117. Explain any file-plan deviation phax flags.

### Commit subject

`test(cli): record the answers of the copied command library`

### Commit body

The exit code, stdout and stderr that holdline gives today are recorded before
any import changes, so that the move to @lbdremy/command-contract can be
compared byte for byte. The package's conformance suite runs against its own
runner, on the versions of effect and commander that holdline installs.

---

## phase-02 — Declare only the codes a command can answer {#phase-02-declared-codes}

**Recommended model:** claude-sonnet-5-6
**Recommended effort:** medium

A script or an agent that reads `holdline --json-schema` finds, for each command, exactly the exit codes its help lists: seven commands stop announcing exit code 1, which they never answer.

### Detailed instructions

- In `src/cli/verdicts.contract.ts`, keep `verdicts` (1 and 2) as it is, and export a second record, `refusedOnly`, that holds only the predicate for 2, taken from `verdicts`. Its comment says that a command uses it when it can only succeed or be refused.
- Use `refusedOnly` as the `verdicts` of these seven commands: `oxlint prune`; `tsconfig init`, `tsconfig prune` and `tsconfig raise`; `knip init`, `knip prune` and `knip raise`. The three `check` commands, `oxlint init` and `oxlint raise` keep `verdicts`.
- The header comments of the three `src/cli/*.command.ts` files say that the exit is the same for every command. Rewrite those sentences, and the header of `verdicts.contract.ts` where it needs it, to say which commands can answer 1.
- Create `src/cli/exitCodes.test.ts`. It holds a table of the twelve commands and their codes, written as literals: 1 and 2 for the five commands above that keep `verdicts`, 2 alone for the other seven. For each command, compare the table with two readings: the `verdicts` of its entry in `holdline --json-schema`, decoded with an Effect Schema, and the codes of the detailed list in `holdline <command> --help`, the lines that start with `- <code>`, leaving out 0 and 64.
- In `src/cli/keptAnswers.test.ts`, hold this named difference as code. For the call `--json-schema`, the expected stdout is the recorded one parsed, with `verdicts` set to `[2]` on the entries of the seven commands, then written again with an indentation of two spaces and a final newline. First assert that parsing and writing the recorded text without that change gives the recorded text back, so that nothing else is hidden. A reviver given to `JSON.parse`, working on `unknown`, does it without `as`.
- Do not edit `src/cli/testing/keptAnswers.json.fixture`, and do not change what `src/cli/verdicts.contract.test.ts` expects.

### Planned files to create

- `src/cli/exitCodes.test.ts`

### Planned files to edit

- `src/cli/verdicts.contract.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/knip.command.ts`
- `src/cli/keptAnswers.test.ts`

### Optional files that may be edited

- (none)

### Boundary contracts

The command definitions need the verdicts that fit what they can answer. `src/cli/verdicts.contract.ts` provides two records from an exit code to a predicate on the answer's `ok` and `refused`: `verdicts` for 1 and 2, `refusedOnly` for 2.

### Test strategy

- each command's declared codes are the codes of its help's detailed list, leaving out 0 and 64 — medium · table · the table of the twelve commands and their codes, as literals · in-phase · ac-true-codes
- --json-schema differs from the copy's recorded answer by the seven verdicts lists alone, and every other recorded call is unchanged — medium · metamorphic · the recorded answers with verdicts set to 2 alone on seven entries · in-phase · ac-same-surface
- the commands exit as before, with no expectation changed in their existing tests — medium · example · the existing expectations of the oxlint, tsconfig and knip tests · in-phase · ac-verdicts-kept

### Implementation order

1. Write `exitCodes.test.ts` and see the seven commands fail.
2. Add `refusedOnly` and use it in the seven commands.
3. Hold the named difference in `keptAnswers.test.ts`.
4. Bring the comments in line.

### Excluded scope

- Moving any import to the package.
- Exit labels, and `exit_code` nodes: phase-03.
- Rewording a command's help, or removing its detailed list of codes.
- Changing how an answer's `ok` or `refused` is computed.

### Verification

`holdline.usage.kdl` and `docs/cli/reference.md` have no change: the copy writes no command's codes there. `git diff` shows the recording untouched.

### Expected handoff content

Name the new export and its module (`refusedOnly`, `src/cli/verdicts.contract.ts`), list the seven commands that use it, and say how `keptAnswers.test.ts` applies a named difference, since the next phase adds one. Explain any file-plan deviation phax flags.

### Commit subject

`fix(cli): declare only the exit codes a command can answer`

### Commit body

oxlint prune, and the init, prune and raise of tsconfig and knip, declared exit
code 1 through the shared verdicts, but never answer it and do not list it in
their help. They now declare 2 alone, so their contracts in --json-schema say
what they do. No exit code changes.

---

## phase-03 — Run holdline on the package {#phase-03-run-on-the-package}

**Recommended model:** claude-sonnet-5-6
**Recommended effort:** medium

holdline's command line runs on `@lbdremy/command-contract` 0.1.0, and nothing outside `src/commands/` imports the copy, apart from the test that reads its files. A person sees each command's exit codes in its help, and a tool reads them in the usage spec and the reference.

### Detailed instructions

- Make the package a runtime dependency. In `package.json`, move `"@lbdremy/command-contract": "0.1.0"` from `devDependencies` to the top of `dependencies`, and keep `commander`, which the copy still imports. In `pnpm-lock.yaml`, in the importer `.` of the second document, move the package's three lines (its name, `specifier`, `version`) unchanged from `devDependencies` to the top of `dependencies`. Change nothing else in that file. If q-install was decided `grant-pnpm-add`, run `pnpm add --save-prod --save-exact @lbdremy/command-contract@0.1.0` instead of both edits.
- In `scripts/package/verify.sh`, the expected list becomes `@lbdremy/command-contract,commander,effect,jsonc-parser,oxc-parser`, and the message says five dependencies.
- Change the import paths. `../commands/contract/index.js` becomes `@lbdremy/command-contract` in `src/cli/main.ts`, `src/cli/base.command.ts`, `src/cli/base.command.test.ts`, `src/cli/oxlint.command.ts`, `src/cli/tsconfig.command.ts` and `src/cli/knip.command.ts`. `../commands/commander/index.js` becomes `@lbdremy/command-contract/commander` in `src/cli/main.ts`. The names imported stay the same.
- In `src/cli/main.ts`, declare `exitLabels` on the program, once: 0 is `done: nothing fails, or the file is written`, 1 is `something fails`, 2 is `refused: an input cannot be used`. Read the exact shape in the package's installed declarations. The labels of 64 and 70 are the library's own. Name the package in the header comment, where it speaks of the command library.
- In `src/contracts/formats.property.test.ts`, stop importing the copy's harness. Each `checkProperty(arbitrary, predicate)` becomes `fc.assert(fc.property(arbitrary, …), { seed: 20_261_113 })`, with an `expect` inside the property, as `src/core/baseline/compare.logic.test.ts` does. Do not wrap it in `not.toThrow`, which could shorten fast-check's report. Drop `propertyTimeout`: `vitest.config.ts` already gives 30 seconds. Keep the arbitraries and every other test as they are.
- In `src/cli/keptAnswers.test.ts`, hold the second named difference as code. For the `--help` of each of the twelve commands, the expected stdout is the recorded one with a block inserted before its `Examples:` line: `Exit codes:`, then one line per code, `  <code>  <label>`, for 0 and each declared code, then an empty line. Every other call must still equal its expected answer. Do not edit the recording. If any other byte differs, stop and report it.
- Create `src/cli/strayDash.test.ts`: in a fixture repository that holds the reports and baseline of `src/cli/testing/knipCheckProject.ts`, committed, `holdline knip check - --base HEAD` exits 64 with nothing on stdout. Its stderr is `error: too many arguments: -`, then ``Run `holdline --help` for usage.``. The baseline's bytes are the same, and `git status --porcelain` prints nothing.
- Run `pnpm gen:usage-spec`, then `pnpm gen:reference`. Never edit the two generated files by hand.
- Extend `src/cli/exitCodes.test.ts`, with the labels written as literals. In the committed `holdline.usage.kdl`, each command has, before its first `example`, one `exit_code` node for 0 and for each of its declared codes and no other, each with its label. The root has the two nodes of 64 and 70 with the texts of the spec's Surface, no `after_long_help`, and still `min_usage_version "1.0.0"`. `docs/cli/reference.md` has sixteen `Exit Status` headings: the program, three groups, twelve commands. The help of `oxlint check` shows its block after the options and before the examples with 0, 1 and 2, and that of `knip prune` with 0 and 2. If the file nears 300 lines, put the part on the generated files in a file of its own and say so in the handoff.
- Add the change to `docs/releases/0.4.0.md`, following the `write-docs` skill (`.claude/skills/write-docs/`). If 0.4.0 has been released by then, use the notes of the version `package.json` names. Write for users: a command's `--help` sums up its exit codes; the usage spec and the reference hold the codes of the program and of each command; the contracts of `oxlint prune` and of the `init`, `prune` and `raise` of `tsconfig` and `knip` no longer announce exit code 1, which they never answered; a stray `-` is still refused with 64, with a new message; holdline now depends on `@lbdremy/command-contract`, which brings `commander`.
- To check that a failing property is reported, make one property of `formats.property.test.ts` false, run that file, and read the message: it must hold the seed, the path and the shrunk counter-example. Then restore the property, and quote the message in the handoff.

### Planned files to create

- `src/cli/strayDash.test.ts`

### Planned files to edit

- `package.json`
- `pnpm-lock.yaml`
- `scripts/package/verify.sh`
- `src/cli/main.ts`
- `src/cli/base.command.ts`
- `src/cli/base.command.test.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/knip.command.ts`
- `src/contracts/formats.property.test.ts`
- `src/cli/keptAnswers.test.ts`
- `src/cli/exitCodes.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`
- `docs/releases/0.4.0.md`

### Optional files that may be edited

- `src/cli/conformance.test.ts`
- `src/cli/verdicts.contract.ts`
- `src/cli/usage.command.ts`

### Boundary contracts

The command definitions need `defineCommand`, `defineGroup`, `reject` and the preflight's types, and the composition needs `defineProgram`, `usageSpec`, `processIo` and `runner`. The package provides them through its `.` and `./commander` doors, under the names the copy used. The program owes it one thing more, `exitLabels`, one label for each code a command declares. Only the command definitions, the composition and the tests may import it.

### Test strategy

- every recorded call answers as the copy did, except the Exit codes block of each command's help and the seven verdicts lists — medium · metamorphic · the recorded answers with the two named differences applied · in-phase · ac-same-surface
- the oxlint, tsconfig and knip commands behave as before, with no expectation changed — medium · example · the existing expectations of their tests · in-phase · ac-verdicts-kept
- each command has one labelled exit_code node for 0 and each declared code, before its examples, and no other — small · table · the table of commands and codes and the three labels, as literals · in-phase · ac-exit-labels
- the root has the exit_code nodes of 64 and 70, no after_long_help, and min_usage_version 1.0.0 — small · example · the lines of the spec's Surface, as literals · in-phase · ac-program-codes
- the Exit codes block stands between the options and the examples, with 0, 1 and 2 for oxlint check and 0 and 2 for knip prune — medium · example · the block as a literal and the order of the three headings · in-phase · ac-exit-help
- the committed reference is what the pinned usage CLI writes, with an Exit Status table for the program, each group and each command — medium · example · the generator's output and a count of sixteen headings · in-phase · ac-reference
- a stray lone dash is refused before the command runs, changing no file — medium · example · exit code 64, empty stdout, the two stderr lines of the spec and a clean git status · in-phase · ac-dash-argument
- every conformance case holds on the runner that the program now runs with — small · contract · the suite's report, held with no why · in-phase · ac-conformance
- every parse function answers every text with a value, and a property made false fails with its seed, path and shrunk counter-example — small · property · the answer's shape, and fast-check's own failure report · in-phase · ac-properties

### Implementation order

1. Make the package a runtime dependency and bring `verify.sh` in line.
2. Change the imports and declare the exit labels, then run `pnpm typecheck`.
3. Hold the help's named difference in `keptAnswers.test.ts` and see every recorded call pass.
4. Move the formats' properties to fast-check, and check a failing one.
5. Regenerate the usage spec, then the reference.
6. Write the stray dash test and extend `exitCodes.test.ts`.
7. Write the release notes.

### Excluded scope

- Deleting `src/commands/`, `src/cli/onlyHoldlineNamed.test.ts`, the recording or the `commander` dependency: the closing commit.
- Any edit of `.oxlintrc.json`, `knip.json`, `steme.unit.json`, `standard/` or a baseline.
- A command's manual, or the package's help topics.
- Removing the detailed lists of exit codes from the helps.
- A workaround in holdline for a gap of the package: write it down for its repository.

### Verification

Outside `src/commands/`, no file of `src/` imports from it: a search for `commands/contract/`, `commands/commander/` and `commands/testing/` finds only `src/cli/onlyHoldlineNamed.test.ts`, which reads the copy's files, and `src/cli/testing/typeEscapes/unwiredOxlintrc.jsonc.fixture`. The diff of `pnpm-lock.yaml` moves three lines and changes none. The diff of `holdline.usage.kdl` only adds `exit_code` nodes and removes `after_long_help`. CI installs with the frozen lockfile and runs `scripts/package/verify.sh` on Node 22.12.0.

### Expected handoff content

Say that holdline runs on the package and that the copy is unused, with the result of the import search. List any difference met and any type of the package that did not fit. Quote the failure message of the property made false, and confirm that it was restored. Say how the lockfile was changed, that the list in `scripts/package/verify.sh` agrees with `package.json`, and that the closing commit is what remains. Explain any file-plan deviation phax flags.

### Commit subject

`feat(cli): run on the published command library`

### Commit body

holdline's commands, program and tests import @lbdremy/command-contract 0.1.0
instead of the copy under src/commands/, which stays, unused, until the
maintainer deletes it. Each command's help sums up its exit codes, and the usage
spec and the reference hold the codes of the program and of each command. A stray
`-` is still refused with 64, as an argument too many. The formats' properties
call fast-check directly.
