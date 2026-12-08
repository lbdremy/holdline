---
status: Completed
source-spec: docs/specs/2612080937-shrink-against-base.md
completes-spec: true
approved:
  date: 2026-12-08
  baseline: a685769
---
# Shrink against the base

Make `holdline <tool> check --base <ref>` fail when a baseline grew since the commit `<ref>` names: a new entry, a higher Oxlint count, `debt` relabelled as an exception, or a TypeScript configuration newly listed. Make `--base <ref>` required on every `check` and `prune` of `oxlint`, `tsconfig` and `knip`. This is the spec's only plan.

The phases, inside-out and one tool at a time:

- phase-01 gives every command its base. `--base` becomes required on the six commands, so a call without it exits 64. Every `check` resolves its base, decodes the baseline committed there and names it in its `--json` answer; it refuses `base-unresolved` and an unreadable base. The `package.json` scripts gain `--base`.
- phase-02 adds the shared, pure growth comparison (`src/core/baseline/growth.logic.ts`) and Oxlint's growth, end to end.
- phase-03 stops the run so the maintainer can review that pattern before Knip and TypeScript repeat it.
- phase-04 adds Knip's growth.
- phase-05 adds TypeScript's growth, judged on the whole file.
- phase-06 follows git's renames for Oxlint and Knip.
- phase-07 tests every wiring, writes `docs/against-the-base.md`, updates the tool pages and `docs/formats.md`, and ticks the ROADMAP item.

**Before `phax run`: the maintainer's protected changes.** Commit these on `main`, run `phax validate`, push, then `git fetch origin` so that `origin/main` is main's tip.

1. `phax.json`, `gateProfiles.standard`: append `--base HEAD` to each `prune` command and `--base origin/main` to each `check` command. Nothing else changes: `protectedPaths` keeps `*-baseline.json`, and the three before-gate steps keep their ids, `protectedWrites` and `runsFrom`. Afterwards the eight holdline commands read exactly:
   - before-gate `prune-tsconfig`: `pnpm holdline tsconfig prune --base HEAD` and `pnpm holdline tsconfig prune --project tsconfig.test.json --base HEAD`
   - before-gate `prune-lint`: `pnpm holdline oxlint prune --base HEAD`
   - before-gate `prune-dead-code`: `pnpm holdline knip prune --report reports/knip-default.json --report - --base HEAD`
   - gate steps: `pnpm holdline tsconfig check --base origin/main`, `pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main`, `pnpm holdline oxlint check --base origin/main`, `pnpm holdline knip check --report reports/knip-default.json --report - --base origin/main`
2. `.github/workflows/ci.yml`: add `fetch-depth: 0` under the `with:` of the `actions/checkout` step, beside `persist-credentials: false`. With the full history, `refs/remotes/origin/main` exists in both pull-request and push checkouts. The change is harmless until the scripts pass `--base`.

**Why the code must accept the wiring from phase-01.** The wiring is in force from phase-01's gate on. `prune --base` already exists, but `check` rejects `--base` today, so phase-01 must make all three `check` commands accept `--base <ref>` and resolve it.

**How the gate sees `origin/main`.** A phase worktree shares the main checkout's refs, so `origin/main` resolves to what the main checkout last fetched. The gate compares the run's baselines with `origin/main`'s. In this run, those baselines are only lowered, by the before-gate `prune --base HEAD`. So no gate finds growth, provided `origin/main` holds today's three baselines. If `origin/main` is stale and lacks one, every entry of that file is growth from the phase that judges its tool. If a gate step refuses with exit 2 (`base-unresolved`), the main checkout holds no `origin/main`: fetch it, then `phax resume`.

No phase edits a protected path or writes the git index. Every test that needs git builds its own temporary repository (`src/adapters/testing/fixtureRepository.ts`); those tests may run `git mv`, `git update-ref`, `git clone` and `git push` inside it.

## Gate profile

`standard`

## Required commands

- (none)

No new command: the gates are the `standard` profile's. The phases also run `pnpm gen:usage-spec`, `pnpm gen:reference` and `pnpm gen:json-schemas`, which `security.agentCommands` already grants.

## Technical arbitrations

- One run and one pull request carry all three tools. This departs from the ROADMAP's 'one tool per pull request' rule, a departure the spec allows when it is named. `--base` is required on all six commands, and the maintainer commits the `phax.json` and CI wiring once, so the three tools must land together. The loss accepted: one pull request holds Oxlint, Knip and TypeScript changes. One phase per tool keeps each commit reviewable on its own.
- Phase-01 gives every `check` its base (it resolves the base, decodes the baseline there and names it in the answer) before any tool judges growth. This is because the maintainer's `phax.json` calls all three checks with `--base origin/main` from phase-01's gate on. The loss accepted: between phase-01 and phases 04 and 05, the Knip and TypeScript answers name a base they do not yet judge against. Nothing is released in between.
- An entry that grew in two ways (a higher count and relabelled debt) is listed once per way, `higher-count` first. Each item's `growth` stays a single value, as the spec's answers show. The loss accepted: one key may appear on two rows.
- Renames come from `git --no-optional-locks diff --name-status -z -M --diff-filter=R --relative <commit> --`, with git's default similarity. This compares the base commit with the working tree for the files git tracks, staged or committed, so `git mv` is followed. The loss accepted: a move git does not see yet (a plain `mv`, not added) is not followed. Its entries fail loudly as new until the move is staged; they never pass silently.
- The refusal of a missing `--base` keeps the command library's usage error: exit 64, naming `--base <ref>` on stderr. The flag's description and the commands' examples carry the hint (`--base origin/main` for `check`, `--base HEAD` for `prune`). The loss accepted: the spec's indicative sentence is not reproduced verbatim.
- If git fails while listing renames after the base resolved, `check` refuses with the existing reason `base-unresolved` and git's first stderr line, rather than a new refusal reason. The loss accepted: the reason is less precise for a failure that should not happen once the commit resolved.
- Shared code lives in `src/core/baseline/`, behind its facade. It holds the base's resolution (`base.logic.ts`), the growth comparison (`growth.logic.ts`) and the re-keying of a base's entries through renames (`renamed.logic.ts`). TypeScript's `configs` growth and Knip's rewrite of a `files` entry's name stay in their own modules. git is reached only from `src/adapters/system/git.ts`.
- The wiring test is a new root file, `wirings.test.ts`, beside `guardrails.test.ts`; vitest already includes `*.test.ts`. It is not a protected path. The loss accepted: a later phase could edit it, until the maintainer adds it to `protectedPaths`.
- The user documentation (`docs/oxlint.md`, `docs/tsconfig.md`, `docs/knip.md`, `docs/formats.md`, the new `docs/against-the-base.md`) lands in the last phase. The generated reference (`holdline.usage.kdl`, `docs/cli/reference.md`) and the JSON Schemas are regenerated in every phase that changes them. The loss accepted: inside the run, the tool pages lag behind the commands between phase-01 and phase-07.

---

## phase-01 — Every check and prune names its base {#phase-01-base-on-every-command}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The phase crosses the git adapter, the shared core, all three tools' check use cases, answers and commands at once, and reworks the fixtures of every check and prune process test.

`--base <ref>` becomes required on `check` and `prune` of `oxlint`, `tsconfig` and `knip`: a call without it exits 64. Every `check` resolves its base, decodes the baseline committed there like any baseline, and names `{ ref, commit }` in its `--json` answer. It refuses with exit 2 a ref that names no commit, and a base's baseline it cannot read. The package scripts pass `--base`, so the gate wiring the maintainer committed (`check --base origin/main`, `prune --base HEAD`) runs green from this phase on. No growth is judged yet.

### Detailed instructions

- Port, `src/core/baseline/inputs.reader.ts`: the `text` and `missing` variants of `BaselineAtBase` gain `commit: string`, the full hash the ref resolved to. `unresolved` stays as it is.
- Adapter, `src/adapters/system/git.ts` `baselineAt`: return the trimmed `rev-parse --verify --quiet --end-of-options <ref>^{commit}` output as `commit`, and read the file at that hash as today. Decode the hash totally: anything other than 40 or 64 lowercase hex characters is `unresolved`. Never fetch, write a ref or write the index. Update `src/adapters/system/git.test.ts`: every expectation of `text` or `missing` now holds the hash `git rev-parse HEAD` gives in the fixture.
- Shared logic, new `src/core/baseline/base.logic.ts`, exported through `src/core/baseline/index.ts`. Add `baseOf(ref, atBase)`, which returns either `{ ok: true, base: { ref, commit }, text: string | null }` (`text` is null when the file is missing at that commit) or `{ ok: false, refusal: { reason: "base-unresolved", message } }`. The message reads: ``the base `<ref>` names no commit. Fetch it, or name another with --base.`` Type the refusal so each tool's `Refusal` accepts it: all three answers already list `base-unresolved`. Export only what production code uses in this phase (Knip fails an export only a test uses).
- Each tool's check use case (`src/core/oxlint/check.query.ts`, `src/core/tsconfig/check.query.ts`, `src/core/knip/check.query.ts`): `CheckInputs` gains `base: string` and `baselineAtBase: () => Effect.Effect<BaselineAtBase>`. After every refusal the use case has today, read the base. For Oxlint, that is before `foundIn` reads the comments; for Knip, after `uncovered`; for TypeScript, after `not-listed`. Refuse `base-unresolved` through `baseOf`. When the base holds text, decode it with the tool's own reader (`entriesOf` for Oxlint and Knip, `readBaseline` for TypeScript), named ``<file> at `<ref>` ``, so a refusal names the base and the failure: `baseline-unreadable` with the failure kind (`newer-release`, or `invalid at entries[1].count`), or `duplicate-entries` with the key. A missing file is an empty baseline. Keep the decoded base baseline in a small per-tool helper (for example `readBase`) that later phases compare with. In this phase the use case only puts `base: { ref, commit }` on its answer: no unused variable, no growth.
- Answers, `src/contracts/checkAnswer.ts`, `src/contracts/tsconfigAnswer.ts` and `src/contracts/knipAnswer.ts`: add `base: Schema.optionalKey(Schema.Struct({ ref: Schema.String, commit: Schema.String }))` with a doc comment. A `check` that resolved its base sets it, whether it passes or fails. The stamp stays 0.1.0: the formats change in place before the first release. Regenerate `json/*.schema.json` with `pnpm gen:json-schemas`.
- Commands, `src/cli/oxlint.command.ts`, `src/cli/tsconfig.command.ts` and `src/cli/knip.command.ts`: `check` and `prune` take a required `base` flag (`Schema.String` with no `withDecodingDefaultKey`, `identifier: "ref"`). `check` gets a flags struct of its own; for TypeScript and Knip, spread it beside `ConfigFlags` or `ReportFlags`. Describe the flag: for `check`, the commit whose committed baseline the working copy's is compared with, for example `--base origin/main`; for `prune`, the commit to start from, for example `--base HEAD`, with no default. Update every `examples` entry to show `--base`. Update the help: `check` reads the baseline committed at `--base` and exits 2 when the ref names no commit or its baseline cannot be read; `prune` loses its HEAD default. A call without `--base` is the command library's usage refusal, exit 64, naming `--base`. Check the stderr names it.
- Compositions, `src/cli/oxlint.composition.ts`, `src/cli/tsconfig.composition.ts` and `src/cli/knip.composition.ts`: `check`'s inputs become a function of the base, as `prune`'s already are (`(base) => CheckInputs`, `(call, base)`, `(reports, base)`), with `baselineAtBase: () => baselineAt(base, BASELINE_FILE)`. The commands import no adapter.
- `package.json`: the six scripts take exactly the spelling of spec §6. `lint`, `knip` and `tsconfig:check` (both pipes) pass `--base origin/main` as the last option of each `pnpm holdline … check`. `lint:prune`, `knip:prune` and `tsconfig:prune` (both pipes) pass `--base HEAD` as the last option of each `pnpm holdline … prune`. Change nothing else in the file.
- Messages that tell the reader to run `prune` (for example the stale heading ``run `holdline oxlint prune` ``) may gain `--base HEAD`. Keep each such change to the message and its test.
- Existing tests: the process tests of `check` and `prune` (`src/cli/*Check.test.ts`, `src/cli/*Prune.test.ts`, and any `*Real*.test.ts` that calls them) now pass `--base HEAD` and commit their fixture first, so that HEAD resolves. `src/cli/testing/tsconfigProject.ts` does not commit, so commit in the test or add a helper. The core prune tests' fakes of `BaselineAtBase` gain a `commit`. Never weaken an assertion to make it pass.
- New tests: see the test strategy. Build a shallow clone with `git clone --depth 1 --single-branch --branch <other> file://<fixture>`, so that `origin/main` is not in it. Write every fixture in a temporary repository.
- Regenerate `holdline.usage.kdl` (`pnpm gen:usage-spec`) and `docs/cli/reference.md` (`pnpm gen:reference`).
- `phax.json` already holds the new wiring (the maintainer's commit before the run, quoted in the preamble). This phase's gate is the first to run `check --base origin/main`, so leave every check of holdline itself passing against it.

### Planned files to create

- `src/core/baseline/base.logic.ts`
- `src/core/baseline/base.logic.test.ts`
- `src/cli/baseRequired.test.ts`

### Planned files to edit

- `src/core/baseline/inputs.reader.ts`
- `src/core/baseline/index.ts`
- `src/adapters/system/git.ts`
- `src/adapters/system/git.test.ts`
- `src/core/oxlint/check.query.ts`
- `src/core/oxlint/check.query.test.ts`
- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/core/knip/check.query.ts`
- `src/core/knip/check.query.test.ts`
- `src/core/oxlint/prune.command.test.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/core/knip/prune.command.test.ts`
- `src/contracts/checkAnswer.ts`
- `src/contracts/tsconfigAnswer.ts`
- `src/contracts/knipAnswer.ts`
- `json/check-answer.schema.json`
- `json/tsconfig-answer.schema.json`
- `json/knip-answer.schema.json`
- `src/cli/oxlint.command.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/knip.command.ts`
- `src/cli/oxlint.composition.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/knip.composition.ts`
- `src/cli/oxlintCheck.test.ts`
- `src/cli/oxlintPrune.test.ts`
- `src/cli/tsconfigCheck.test.ts`
- `src/cli/tsconfigPrune.test.ts`
- `src/cli/knipCheck.test.ts`
- `src/cli/knipPrune.test.ts`
- `package.json`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/testing/oxlintReports.ts`
- `src/cli/oxlintRealOxlint.test.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `src/cli/knipRealKnip.test.ts`
- `src/cli/knipRecording.test.ts`
- `src/cli/main.test.ts`
- `src/core/oxlint/phaxPrune.test.ts`
- `src/core/knip/phaxPrune.test.ts`
- `src/core/tsconfig/answer.logic.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/core/knip/answer.logic.ts`
- `src/core/oxlint/index.ts`
- `src/core/tsconfig/index.ts`
- `src/core/knip/index.ts`
- `src/core/oxlint/prune.command.ts`
- `src/core/tsconfig/prune.command.ts`
- `src/core/knip/prune.command.ts`
- `src/cli/oxlint.render.ts`
- `src/cli/oxlint.render.test.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/knip.render.ts`
- `src/cli/knip.render.test.ts`
- `src/contracts/formats.test.ts`
- `src/contracts/tsconfigFormats.test.ts`
- `src/contracts/knipFormats.test.ts`

### Boundary contracts

The check use cases (consumers) need, from the git adapter (producer), the commit a ref names and the baseline committed there. The port is `BaselineAtBase` in `src/core/baseline/inputs.reader.ts`, whose `text` and `missing` variants now carry `commit`. The commands (consumers) need from the compositions (producers) check inputs for the call's base: `check: (base) => CheckInputs` for Oxlint, `(call, base)` for TypeScript, `(reports, base)` for Knip. Scripts and the decoders (consumers) need from the answers (producers) the optional key `base: { ref, commit }` on all three answer formats, at stamp 0.1.0.

### Test strategy

- each of the six check and prune commands without --base exits 64, names --base on stderr, prints no verdict and leaves every baseline's bytes unchanged — medium · table · exit code, stderr text and file bytes before and after, per command · in-phase · ac-base-required
- prune --base HEAD drops the entry the code no longer has and keeps every other entry and reason, for each tool — medium · example · the expected baseline text after the run · in-phase · ac-prune-explicit
- check --base origin/nope for each tool, and check --base origin/main in a shallow clone without it, exits 2, names the ref on stderr, prints no verdict and answers refused.reason base-unresolved under --json — medium · example · exit code, stderr text, empty stdout and the decoded answer · in-phase · ac-unresolved
- a base oxlint-baseline.json stamped by holdline 0.5.0, with entries[1].count "2", or with two entries for one file, rule and kind refuses check with exit 2 naming the base and the failure, the working copy unchanged — medium · table · exit code and refusal message per fixture, file bytes before and after · in-phase · ac-base-unreadable
- baselineAt names the full commit its ref resolves to beside the text or the missing file, and stays unresolved for refs spelled like options — medium · example · git rev-parse of the fixture repository · in-phase
- baseOf turns an unresolved base into the base-unresolved refusal and a resolved one into its ref, commit and text — small · example · expected value · in-phase
- each check use case reads its base only after every earlier refusal, and names the base on a passing and a failing answer — small · example · fake ports and the expected answer · in-phase

### Implementation order

1. The port and the git adapter, with their tests.
2. `base.logic.ts` and its test.
3. The three answer contracts, then `pnpm gen:json-schemas`.
4. The three check use cases and their tests; the prune tests' fakes.
5. The three commands and compositions.
6. The existing process tests, then `src/cli/baseRequired.test.ts`.
7. `package.json`, then `pnpm gen:usage-spec` and `pnpm gen:reference`.

### Excluded scope

- Any growth comparison or its text lines (phases 02, 04, 05).
- Renames (phase-06).
- `phax.json`, `.github/workflows/ci.yml` and every `*-baseline.json`: protected paths, changed by the maintainer before the run.
- The docs pages and the ROADMAP (phase-07).
- Any change to `init`, or to `prune` beyond requiring `--base`.
- Computing a merge base, or fetching.

### Verification

In a temporary repository: `holdline oxlint check` without `--base` exits 64 naming `--base`; `holdline oxlint check --base HEAD` passes on a committed fixture; `--base origin/nope` exits 2 with `base-unresolved`. On holdline itself, `pnpm lint`, `pnpm knip` and `pnpm tsconfig:check` pass with the new script spellings, and the regenerated usage spec, reference and JSON Schemas match the code.

### Expected handoff content

- The final shape of `BaselineAtBase`, and the signature and exact message of `baseOf`.
- The name and module of each tool's base-reading helper, and what it returns, which phases 02, 04 and 05 compare with.
- The new shape of `CheckInputs` for each tool, and of the compositions' `check` functions.
- The `base` key's shape in the three answers.
- How the process tests commit a fixture and pass `--base`, including any helper added to `src/adapters/testing/fixtureRepository.ts` or `src/cli/testing/`.
- The exact stderr the library prints for a missing `--base`.
- Every file created or edited beyond the planned lists, with the reason.

### Commit subject

`feat(cli): require --base on check and prune, and read the base in check`

### Commit body

`--base <ref>` is now required on `check` and `prune` of oxlint, tsconfig and knip: a call without it exits 64, and `prune` loses its HEAD default. Every `check` resolves its base through git, decodes the baseline committed there like any baseline, refuses a ref that names no commit (`base-unresolved`) or a base's baseline it cannot read with exit 2, and names `{ ref, commit }` in its answer. The package scripts pass `--base origin/main` to `check` and `--base HEAD` to `prune`, matching the gate wiring of phax.json. Growth is judged by the following commits.

---

## phase-02 — Oxlint check fails on growth since the base {#phase-02-oxlint-growth}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The phase designs the shared growth comparison that the Knip and TypeScript phases reuse. No code in the repository compares two baselines yet.

`holdline oxlint check --base <ref>` fails (exit 1) when `oxlint-baseline.json` grew since the baseline committed at `<ref>`: a new entry, a higher count, or `debt` relabelled as an exception. Lowering stays free. Growth is listed under its own heading in the text and under `grown` in the answer, beside every other failure. The passing line says nothing grew since the base. The pure comparison is shared, ready for Knip and TypeScript.

### Detailed instructions

- New `src/core/baseline/growth.logic.ts`, exported through `src/core/baseline/index.ts`: a pure, generic comparison of two baselines. It takes the base's entries, the working copy's entries, and a projection giving each entry's key text, reason and count. Tools without a count give 1. It returns the growth items in the working copy's entry order, each with the entry, its `growth` (`"new-entry" | "higher-count" | "debt-relabelled"`) and the base's count (0 when new). The rules follow spec §4. `new-entry`: the key is absent at the base; such an entry is never also `debt-relabelled`. `higher-count`: the count is above the base's. `debt-relabelled`: the base's reason is exactly `DEBT` and the current one is anything else. An entry that grew in two ways yields two items, `higher-count` first. A removed entry, a lowered count, a reason that became `debt` and a reason reworded from one exception to another yield nothing. Export the `Growth` type too.
- Oxlint check (`src/core/oxlint/check.query.ts`): compare the working copy's entries with the base's entries phase-01 decoded (an empty list when the base has no file). Put `grown` on the answer: one item per growth, `{ file, rule, kind, growth, base, count }`.
- `src/contracts/checkAnswer.ts`: add `grown: Schema.optionalKey(Schema.Array(...))` with the item shape above and a doc comment. `growth` is `Schema.Literals(["new-entry", "higher-count", "debt-relabelled"])`. `base` and `count` are non-negative integers. A check that resolved its base sets `grown`, empty when nothing grew. Regenerate `json/check-answer.schema.json`.
- `src/core/oxlint/answer.logic.ts` `answerWith`: `ok` also requires `grown` to be absent or empty, so the exit (derived in `src/cli/verdicts.contract.ts`) is 1 when anything grew.
- Render (`src/cli/oxlint.render.ts`): when `grown` holds anything, print the heading ``✗ grown since <ref> (<first 7 characters of the commit>) — only the maintainer raises the baseline``. Under it, one row per item, aligned with `columns`: file, rule, kind, then `0 → 1, new` for a new entry, `2 → 3` for a higher count, and `debt → exception` for relabelled debt. Place it after the other failure sections, so one text names every failure. The passing line becomes ``✓ oxlint: nothing past the baseline (N entries, D debt), nothing grown since <ref> (<short>)``. Text stays indicative; the tests hold the spec's lines as §6 shows them.
- Command help (`src/cli/oxlint.command.ts`): `check` also fails when the baseline grew since `--base`. Name the three forms and that lowering never fails. Regenerate `holdline.usage.kdl` and `docs/cli/reference.md`.
- Process tests in the new `src/cli/oxlintGrowth.test.ts`, each in a temporary repository whose reports match the working baseline (`src/cli/testing/oxlintReports.ts`). Make `origin/main` with `git update-ref refs/remotes/origin/main <commit>` in the fixture, or from a bare remote, the same way in every test. Cover the spec's criteria: the three growth forms; lowering; on the base branch, where only an uncommitted entry fails and it passes once committed and `origin/main` moves; the ref read as it is, with `--base main` against `--base "$(git merge-base main HEAD)"`, the merge base computed by the test; the answer's `base` and `grown` with the same exit with and without `--json`, read by `holdline.parseDocument`; and one answer listing a past count, a stale entry, an unreasoned entry, a ruleless directive and a grown entry together.
- Any fixture helper this file and later phases share (making `origin/main`, the HEAD hash) goes to `src/adapters/testing/fixtureRepository.ts` or a `src/cli/testing/` file, never into production code.

### Planned files to create

- `src/core/baseline/growth.logic.ts`
- `src/core/baseline/growth.logic.test.ts`
- `src/cli/oxlintGrowth.test.ts`

### Planned files to edit

- `src/core/baseline/index.ts`
- `src/core/oxlint/check.query.ts`
- `src/core/oxlint/check.query.test.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/contracts/checkAnswer.ts`
- `json/check-answer.schema.json`
- `src/cli/oxlint.render.ts`
- `src/cli/oxlint.render.test.ts`
- `src/cli/oxlint.command.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/testing/oxlintReports.ts`
- `src/cli/oxlintCheck.test.ts`
- `src/core/oxlint/baseline.logic.ts`
- `src/core/oxlint/index.ts`
- `src/cli/verdicts.contract.test.ts`
- `src/contracts/formats.test.ts`

### Boundary contracts

`src/core/baseline/growth.logic.ts` (producer) gives the tools' check use cases (consumers: Oxlint now, Knip and TypeScript later) one pure function. Its inputs are two entry lists and a projection to `{ key, reason, count }`; its output is ordered items `{ entry, growth, base }`. It reaches no port. The check-answer (producer) gives scripts (consumers) `grown: [{ file, rule, kind, growth, base, count }]` beside `base`, and `ok` is false when `grown` is not empty.

### Test strategy

- every combination of an absent, lower, equal or higher count with debt or an exception at the base and now yields exactly the growth items the spec's growth definition lists, in order — small · table · the growth table of spec §4 · in-phase
- any lowering of a baseline (entries removed, counts lowered, reasons set to debt or reworded between exceptions) yields no growth — small · property · the empty growth list, fast-check on a fixed seed · in-phase · ac-lowering
- oxlint check exits 1 listing a raised count 2 → 3, relabelled debt and a new entry 0 → 1 under a heading naming origin/main, nothing past, stale or unreasoned — medium · example · exit code and the expected text rows · in-phase · ac-oxlint-growth
- oxlint check exits 0 and says nothing grew since origin/main when the working copy lowers A, removes B, sets C to debt and rewords D — medium · example · exit code and the passing line · in-phase · ac-lowering
- on origin/main's tip, a working copy equal to HEAD passes naming HEAD's commit, an added entry fails as new, and it passes once committed and origin/main moves — medium · example · exit codes and the commit each answer names · in-phase · ac-base-branch
- check --base main compares with main's tip and lists E as grown, while check --base with the merge base compares with the fork point and passes — medium · example · exit codes and the commit each answer names · in-phase · ac-ref-itself
- the oxlint answer of a growing and a passing run holds base.ref origin/main and the full commit, lists grown with its growth kind, keeps the same exit with and without --json, and is read by parseDocument — medium · example · the decoded answer, git rev-parse origin/main and exit codes · in-phase · ac-json
- one oxlint check answer lists a past count, a stale entry, an unreasoned entry, a ruleless directive and a grown entry, each under its own key — medium · example · each list of the decoded answer · in-phase · ac-one-answer
- the grown section and the passing line render as the spec's surface shows them — small · example · expected text · in-phase

### Implementation order

1. `growth.logic.ts` with its table and property tests.
2. The check-answer shape and its JSON Schema; `answerWith`'s `ok`.
3. The Oxlint check use case and its test.
4. The render and its test; the command's help, then the usage spec and reference.
5. `src/cli/oxlintGrowth.test.ts`.

### Excluded scope

- Knip's and TypeScript's growth (phases 04 and 05).
- Renames, and `renamedFrom` (phase-06).
- The docs pages (phase-07).
- Any change to `prune` or `init`.

### Verification

In a temporary repository with `origin/main`: raising a count, relabelling debt and adding an entry each make `holdline oxlint check --base origin/main` exit 1, with the rows the spec shows; lowering exits 0 with the line naming `origin/main` and its short commit. holdline's own `pnpm lint` passes against its unchanged baseline.

### Expected handoff content

- The exported names and signatures of `growth.logic.ts` (the function, `Growth`, the item shape), and how a tool without a count projects its entries.
- The `grown` item shape in check-answer.
- The exact heading, row and passing-line texts.
- The fixture helper that makes `origin/main` (module path and signature) and how the growth tests build their repositories, which phases 04 to 06 reuse.
- Every file created or edited beyond the planned lists, with the reason.

### Commit subject

`feat(oxlint): fail check when the baseline grew since the base`

### Commit body

Add the shared, pure comparison of two baselines in src/core/baseline/growth.logic.ts: a new entry, a higher count, or debt relabelled as an exception is growth, and every lowering is free. `holdline oxlint check --base <ref>` now lists what grew since the baseline committed at `<ref>` under its own heading and under `grown` in the check-answer, beside every other failure, exits 1 when anything grew, and says nothing grew on the passing line.

---

## phase-03 — Review the growth pattern before it repeats {#phase-03-review-growth-pattern}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium
**Mode:** interactive

The run stops so the maintainer can review the base and growth pattern that phases 01 and 02 set, and correct it in place, before Knip (phase-04), TypeScript (phase-05) and renames (phase-06) repeat it.

### Detailed instructions

- Review `src/core/baseline/growth.logic.ts`. Does its projection fit Knip's entries (file, type and name, no count) and TypeScript's (configuration and option, no count, with `configs` judged apart)? Does one item per way of growing read well?
- Review `src/core/baseline/base.logic.ts` and the refusal wording for a ref that names no commit. All three tools reuse it.
- Review the answer keys in `src/contracts/checkAnswer.ts`: the spelling of `base: { ref, commit }`, of `grown`, and of each item's `growth`, `base` and `count`. `knip-answer` and `tsconfig-answer` copy them, and phase-06 adds `renamedFrom` to the items.
- Review the text in `src/cli/oxlint.render.ts`: the heading ``✗ grown since <ref> (<short>) — only the maintainer raises the baseline``, the rows (`0 → 1, new`, `2 → 3`, `debt → exception`), and the passing line's clause. Knip and TypeScript repeat them.
- Review how `src/cli/oxlintGrowth.test.ts` builds `origin/main` and the base commits (update-ref or a bare remote), and where the shared fixture helper lives. Phases 04, 05 and 06 reuse it.
- Correct what should change in the files below. Each correction keeps the gate green.

### Planned files to create

- (none)

### Planned files to edit

- (none)

### Optional files that may be edited

- `src/core/baseline/growth.logic.ts`
- `src/core/baseline/growth.logic.test.ts`
- `src/core/baseline/base.logic.ts`
- `src/core/baseline/base.logic.test.ts`
- `src/core/baseline/index.ts`
- `src/core/oxlint/check.query.ts`
- `src/core/oxlint/check.query.test.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/contracts/checkAnswer.ts`
- `json/check-answer.schema.json`
- `src/cli/oxlint.render.ts`
- `src/cli/oxlint.render.test.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/oxlintGrowth.test.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Test strategy

- (none)

### Implementation order

1. Read the growth logic and its tests.
2. Read the answer keys and the render.
3. Read the growth process tests and their fixture helper.
4. Correct, then let the gate judge.

### Excluded scope

- Knip's and TypeScript's growth, and renames: the following phases.
- Protected paths.

### Verification

The maintainer's corrections, if any, keep holdline's own checks passing, and the growth tests still state the spec's criteria.

### Expected handoff content

- What the maintainer changed in the pattern (names, keys, wording, the fixture helper), so that phases 04 to 06 copy the corrected form.
- Any decision taken on the review that a later phase must follow.

### Commit subject

`chore(review): correct the growth pattern before Knip and TypeScript repeat it`

### Commit body

The maintainer's review of the base and growth pattern set for Oxlint: the shared comparison, the answer keys, the text and the test fixtures that the Knip, TypeScript and rename phases repeat.

---

## phase-04 — Knip check fails on growth since the base {#phase-04-knip-growth}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`holdline knip check --base <ref>` fails (exit 1) when `knip-baseline.json` grew since the baseline committed at `<ref>`: a new entry (file, issue type and name) or `debt` relabelled as an exception. Lowering stays free, and a base with no baseline is an empty one. Growth is listed under its own heading and under `grown` in the knip-answer, beside the findings past the baseline, the stale entries, the unreasoned entries and the hints.

### Detailed instructions

- Repeat the pattern `src/cli/oxlintGrowth.test.ts`, `src/core/oxlint/check.query.ts` and `src/cli/oxlint.render.ts` hold (as corrected by the review phase, see its handoff). Use the shared `grownSince` comparison of `src/core/baseline/growth.logic.ts` (read its exact name in the facade `src/core/baseline/index.ts`), projecting a Knip entry to its key (`keyOf` of `src/core/knip/baseline.logic.ts`), its reason and a count of 1, so only `new-entry` and `debt-relabelled` occur.
- `src/core/knip/check.query.ts`: compare the working copy's entries with the base's entries decoded in phase-01 (an empty list when the base holds no `knip-baseline.json`). Put `grown: [{ file, type, name, growth }]` on the answer.
- `src/contracts/knipAnswer.ts`: add `grown: Schema.optionalKey(Schema.Array(Schema.Struct({ file, type, name, growth })))` with the same `growth` literals as check-answer (`new-entry`, `debt-relabelled` and `higher-count`, or only the first two if the review chose to narrow them per tool), and a doc comment. Regenerate `json/knip-answer.schema.json`.
- `src/core/knip/answer.logic.ts`: `ok` also requires `grown` to be absent or empty.
- `src/cli/knip.render.ts`: the heading ``✗ grown since <ref> (<short>) — only the maintainer raises the baseline``, then one aligned row per item: file, type, name, then `new` or `debt → exception`. The passing line gains ``, nothing grown since <ref> (<short>)`` (spec §6, Knip). Update `src/cli/knip.command.ts`'s `check` help to say it also fails on growth since `--base`. Regenerate `holdline.usage.kdl` and `docs/cli/reference.md`.
- Process tests in the new `src/cli/knipGrowth.test.ts`, with reports that match the working baseline and the shared helper for `origin/main`. Cover the spec's criteria for Knip: `parseLegacy` relabelled and `runLegacy` new under a heading naming `origin/main`; lowering by removal or relabelling to `debt`, which passes; a base holding no `knip-baseline.json`, where both `debt` entries are new; the answer's `base` and `grown` with the same exit with and without `--json`, read by `holdline.parseDocument`; and one answer listing a finding past the baseline, a configuration hint and a grown entry.

### Planned files to create

- `src/cli/knipGrowth.test.ts`

### Planned files to edit

- `src/core/knip/check.query.ts`
- `src/core/knip/check.query.test.ts`
- `src/core/knip/answer.logic.ts`
- `src/contracts/knipAnswer.ts`
- `json/knip-answer.schema.json`
- `src/cli/knip.render.ts`
- `src/cli/knip.render.test.ts`
- `src/cli/knip.command.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/knip/baseline.logic.ts`
- `src/core/knip/index.ts`
- `src/core/baseline/growth.logic.ts`
- `src/core/baseline/index.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/knipCheck.test.ts`
- `src/contracts/knipFormats.test.ts`

### Boundary contracts

The Knip check use case (consumer) reuses the shared growth comparison (producer, `src/core/baseline/growth.logic.ts`) through the baseline facade. The knip-answer (producer) gives scripts (consumers) `grown: [{ file, type, name, growth }]` beside `base`, and `ok` is false when `grown` is not empty.

### Test strategy

- knip check exits 1 listing parseLegacy as debt → exception and runLegacy as new under a heading naming origin/main — medium · example · exit code and the expected text rows · in-phase · ac-knip-growth
- knip check exits 0 and says nothing grew since origin/main when entries are only removed or relabelled debt — medium · example · exit code and the passing line · in-phase · ac-lowering
- a base holding no knip-baseline.json makes both debt entries of the working copy new — medium · example · exit 1 and the two new rows · in-phase · ac-absent-base
- the knip answer of a growing and a passing run holds base.ref and the full commit, lists grown with its growth kind, keeps the same exit with and without --json, and is read by parseDocument — medium · example · the decoded answer, git rev-parse origin/main and exit codes · in-phase · ac-json
- one knip check answer lists a finding past the baseline, a configuration hint and a grown entry, each under its own key — medium · example · each list of the decoded answer · in-phase · ac-one-answer
- the Knip check use case puts the growth of its entries on the answer and fails it, and never fails on lowering — small · example · fake ports and the expected answer · in-phase
- the Knip grown section and passing line render as the spec's surface shows them — small · example · expected text · in-phase

### Implementation order

1. The knip-answer shape and its JSON Schema; `answerWith`'s `ok`.
2. The Knip check use case and its test.
3. The render and its test; the help, then the usage spec and reference.
4. `src/cli/knipGrowth.test.ts`.

### Excluded scope

- Renames and `renamedFrom` (phase-06).
- TypeScript (phase-05).
- The docs pages (phase-07).
- Any change to `prune` or `init`, or to the reporter.

### Verification

In a temporary repository with `origin/main`: relabelling a `debt` entry and adding one make `holdline knip check --report - --base origin/main` exit 1, with the rows the spec shows; removing entries exits 0 with the line naming `origin/main`. holdline's own `pnpm knip` passes.

### Expected handoff content

- The `grown` item shape of knip-answer, and the heading, rows and passing line.
- How the Knip growth tests build their reports and repositories, which phase-06 reuses for renames.
- Every file created or edited beyond the planned lists, with the reason.

### Commit subject

`feat(knip): fail check when the baseline grew since the base`

### Commit body

`holdline knip check --base <ref>` now compares knip-baseline.json with the one committed at `<ref>` through the shared growth comparison: a new file, issue type and name, or debt relabelled as an exception, fails the check under its own heading and under `grown` in the knip-answer, beside every other failure. Lowering never fails, and a base without the file is an empty baseline.

---

## phase-05 — TypeScript check fails on growth of the whole file {#phase-05-tsconfig-growth}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

Each `holdline tsconfig check --base <ref>` run fails (exit 1) when `tsconfig-baseline.json` grew since the baseline committed at `<ref>`, whichever configuration `--project` names. Growth is a configuration newly listed in `configs`, a new (configuration, option) entry, or `debt` relabelled. A configuration removed with its entries, and an absent base, follow the spec. Growth is listed in `grownConfigs` and `grown` of the tsconfig-answer, and under its own heading.

### Detailed instructions

- Repeat the pattern of the Oxlint and Knip growth phases (`src/core/oxlint/check.query.ts`, `src/core/knip/check.query.ts`, their renders and their `*Growth.test.ts`). Use the shared `grownSince` comparison of `src/core/baseline/growth.logic.ts` (its exact name is in the facade `src/core/baseline/index.ts`), projecting a TypeScript entry to the key `config` + `option`, its reason and a count of 1.
- `src/core/tsconfig/check.query.ts`: judge the growth of the whole file. Compare every entry of the working baseline, of every listed configuration, with every entry of the base's baseline phase-01 decoded. With no `tsconfig-baseline.json` at the base, the base's baseline is `NO_BASELINE` (`configs: []`). `grownConfigs` lists the configurations in the working copy's `configs` that the base does not list, in written order. A configuration removed (with its entries) is lowering and never fails. The same growth appears whichever configuration `--project` names.
- Keep the comparison of `configs` in the tsconfig module (`src/core/tsconfig/baseline.logic.ts`, for example `newConfigs(base, now)`), not in the shared logic.
- `src/contracts/tsconfigAnswer.ts`: add `grownConfigs: Schema.optionalKey(Schema.Array(Schema.String))` and `grown: Schema.optionalKey(Schema.Array(Schema.Struct({ config, option, growth })))`, with doc comments saying they cover the whole file, not only `config`. Regenerate `json/tsconfig-answer.schema.json`.
- `src/core/tsconfig/answer.logic.ts`: `ok` also requires `grownConfigs` and `grown` to be absent or empty.
- `src/cli/tsconfig.render.ts`: the heading ``✗ grown since <ref> (<short>) — only the maintainer raises the baseline``, then aligned rows. A new configuration reads `<config>  new configuration`, with the option column empty. An entry reads `<config>  <option>  new` or `debt → exception`. New configurations come first, as spec §6 shows. The passing line gains ``, nothing grown since <ref> (<short>)``. Update `src/cli/tsconfig.command.ts`'s `check` help: growth of the whole file since `--base`. Regenerate `holdline.usage.kdl` and `docs/cli/reference.md`.
- Process tests in the new `src/cli/tsconfigGrowth.test.ts`, with fixture projects from `src/cli/testing/tsconfigProject.ts` and the shared helper for `origin/main`. Cover the spec's criteria. The base lists only `tsconfig.json`, and the working copy adds `tsconfig.test.json` with an entry and relabels `skipLibCheck`; check runs piping `tsconfig.json`, then with `--project tsconfig.test.json`, and both runs list the same growth. A working copy that removes `tsconfig.test.json` from `configs` with its entries passes. A base holding no `tsconfig-baseline.json` makes `tsconfig.json` a new configuration and its entry new. The answer's `base`, `grownConfigs` and `grown` keep the same exit with and without `--json` and are read by `holdline.parseDocument`.

### Planned files to create

- `src/cli/tsconfigGrowth.test.ts`

### Planned files to edit

- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/answer.logic.ts`
- `src/contracts/tsconfigAnswer.ts`
- `json/tsconfig-answer.schema.json`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfig.command.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/index.ts`
- `src/core/baseline/growth.logic.ts`
- `src/core/baseline/index.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/tsconfigCheck.test.ts`
- `src/contracts/tsconfigFormats.test.ts`

### Boundary contracts

The TypeScript check use case (consumer) reuses the shared growth comparison (producer) for entries, and keeps its own comparison of `configs`. The tsconfig-answer (producer) gives scripts (consumers) `grownConfigs: string[]` and `grown: [{ config, option, growth }]`, both covering the whole file whatever `config` names, beside `base`.

### Test strategy

- piping tsconfig.json, then tsconfig.test.json, each run exits 1 listing tsconfig.test.json as a new configuration, its skipLibCheck as new and tsconfig.json's skipLibCheck as debt → exception, the same growth in both runs — medium · example · exit codes and the decoded answers of both runs · in-phase · ac-tsconfig-growth
- a working copy that removes tsconfig.test.json from configs with its entries passes and says nothing grew since origin/main — medium · example · exit code and the passing line · in-phase · ac-lowering
- a base holding no tsconfig-baseline.json lists tsconfig.json as a new configuration and its entry as new — medium · example · exit 1 and the decoded answer · in-phase · ac-absent-base
- the tsconfig answer of a growing and a passing run holds base.ref and the full commit, grownConfigs and grown, keeps the same exit with and without --json, and is read by parseDocument — medium · example · the decoded answer, git rev-parse origin/main and exit codes · in-phase · ac-json
- the configurations newly listed are exactly those the working copy lists and the base does not, in written order — small · table · expected lists for added, removed, kept and empty configs · in-phase
- the TypeScript grown section and passing line render as the spec's surface shows them — small · example · expected text · in-phase

### Implementation order

1. The `configs` comparison in `baseline.logic.ts` with its table test.
2. The tsconfig-answer shape and its JSON Schema; `answerWith`'s `ok`.
3. The check use case and its test.
4. The render and its test; the help, then the usage spec and reference.
5. `src/cli/tsconfigGrowth.test.ts`.

### Excluded scope

- Following a renamed configuration: a configuration under a new path is new (spec non-goal).
- Renames of source files (phase-06, Oxlint and Knip only).
- The docs pages (phase-07).
- Any change to `prune` or `init`.

### Verification

In a temporary project with `origin/main`: listing a new configuration and relabelling an entry makes `holdline tsconfig check --base origin/main` exit 1 with the same rows whichever `--project` is piped; removing a configuration exits 0. holdline's own `pnpm tsconfig:check` passes for both configurations.

### Expected handoff content

- The `grownConfigs` and `grown` shapes of the tsconfig-answer.
- The heading, rows and passing line.
- The name of the `configs` comparison in `src/core/tsconfig/baseline.logic.ts`.
- Every file created or edited beyond the planned lists, with the reason.

### Commit subject

`feat(tsconfig): fail check when the baseline file grew since the base`

### Commit body

Each `holdline tsconfig check --base <ref>` now judges the growth of the whole tsconfig-baseline.json against the one committed at `<ref>`, whichever configuration is piped: a configuration newly listed in `configs`, a new entry, or debt relabelled as an exception fails the check, under `grownConfigs` and `grown` in the tsconfig-answer and under its own heading. A configuration removed with its entries is lowering, and a base without the file is an empty baseline.

---

## phase-06 — Renamed files keep their entries {#phase-06-renames}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The phase adds a new reach into git (rename detection between a commit and the working tree) with a total parser of its output, and threads it through the shared comparison and two tools.

When git reports a file renamed between the base and the working copy, `holdline oxlint check --base` and `holdline knip check --base` compare the entries under the new path with the base's entries under the old path. For a Knip `files` entry, the name follows the path too. Any growth they show names the old path, as `renamedFrom` in the answer and `renamed from <old>` in the text. No check with a base ever writes a file or a ref, or fetches.

### Detailed instructions

- Port, `src/core/baseline/inputs.reader.ts`: add `Renames`, either `{ ok: true, renames: readonly { from: string; to: string }[] }` or `{ ok: false, message: string }`. Export it through `src/core/baseline/index.ts`.
- Adapter, `src/adapters/system/git.ts`: add `renamesSince(commit, cwd = process.cwd())`. It runs `git --no-optional-locks diff --name-status -z -M --diff-filter=R --relative --no-ext-diff <commit> --`: the commit (already a resolved hash) against the working tree, for tracked files staged or committed, with paths relative to `cwd` as `baselineAt` reads them. Parse the output with a total parser: NUL-separated triples `R<digits>`, old path, new path. Any other shape, or a git that fails, gives `{ ok: false, message }` with git's first stderr line or the shape found. Never write the index, a ref or a file, and never fetch.
- Shared logic, new `src/core/baseline/renamed.logic.ts`, exported through the facade. Given the renames and a tool-supplied `move(entry, to)`, it re-keys the base's entries: an entry whose file is a rename's `from` takes the `to` path. It also answers, for a new path, the old one. Knip's `move` also rewrites a `files` entry's name when it equals the old path. Oxlint's `move` changes only the file. Growth is then compared with the re-keyed base (`grownSince` of `src/core/baseline/growth.logic.ts`), and each item under a renamed path carries `renamedFrom`.
- Oxlint and Knip check use cases (`src/core/oxlint/check.query.ts`, `src/core/knip/check.query.ts`): `CheckInputs` gains `renamesSince: (commit: string) => Effect.Effect<Renames>`. Read the renames after the base resolved and its baseline decoded. On `ok: false`, refuse with `base-unresolved` and a message naming the base and git's message. Wire `renamesSince` in `src/cli/oxlint.composition.ts` and `src/cli/knip.composition.ts`. TypeScript does not follow renames.
- Answers: the grown items of `src/contracts/checkAnswer.ts` and `src/contracts/knipAnswer.ts` gain `renamedFrom: Schema.optionalKey(Schema.String)`. Regenerate `json/check-answer.schema.json` and `json/knip-answer.schema.json`.
- Render (`src/cli/oxlint.render.ts`, `src/cli/knip.render.ts`): a grown row with `renamedFrom` appends ``, renamed from <old>`` to its last cell, as spec §6 shows (`2 → 3, renamed from src/core/read.ts`; `debt → exception, renamed from src/core/read.ts`).
- Process tests, new `src/cli/renamedGrowth.test.ts`. The base holds the Oxlint entry `src/core/read.ts no-await-in-loop diagnostic 2 debt` and the Knip `files` entry for `src/core/read.ts`. The test runs `git mv src/core/read.ts src/core/load.ts` in its temporary repository and moves both entries unchanged: both checks list no growth. Raising the moved Oxlint count to 3 then lists `src/core/load.ts` as `2 → 3`, renamed from `src/core/read.ts`.
- Process tests, new `src/cli/baseReadOnly.test.ts`. In a fixture repository with a bare remote and `origin/main` fetched, runs of `check --base origin/main` that pass, fail on growth, and are refused (an unreadable base) leave unchanged the baseline's bytes, `git status --porcelain`, `git for-each-ref` and `.git/FETCH_HEAD`. Run them for Oxlint at least, and for Knip and TypeScript where their fixtures allow it.
- Adapter tests in `src/adapters/system/git.test.ts`: a staged `git mv` is listed; a committed rename is listed; a plain `mv` not added is not; a subfolder project reads relative paths; names with spaces or newlines come back whole; `.git/index` is unchanged after the call. Add a fuzz of the parser over arbitrary NUL-separated input that never throws, on a fixed seed. The parser is exported only if production code uses it, so the fuzz runs through `renamesSince` on a fake or through a non-exported seam the adapter's test reaches by its module.

### Planned files to create

- `src/core/baseline/renamed.logic.ts`
- `src/core/baseline/renamed.logic.test.ts`
- `src/cli/renamedGrowth.test.ts`
- `src/cli/baseReadOnly.test.ts`

### Planned files to edit

- `src/core/baseline/inputs.reader.ts`
- `src/core/baseline/index.ts`
- `src/adapters/system/git.ts`
- `src/adapters/system/git.test.ts`
- `src/core/oxlint/check.query.ts`
- `src/core/oxlint/check.query.test.ts`
- `src/core/knip/check.query.ts`
- `src/core/knip/check.query.test.ts`
- `src/cli/oxlint.composition.ts`
- `src/cli/knip.composition.ts`
- `src/contracts/checkAnswer.ts`
- `src/contracts/knipAnswer.ts`
- `json/check-answer.schema.json`
- `json/knip-answer.schema.json`
- `src/cli/oxlint.render.ts`
- `src/cli/oxlint.render.test.ts`
- `src/cli/knip.render.ts`
- `src/cli/knip.render.test.ts`

### Optional files that may be edited

- `src/core/baseline/growth.logic.ts`
- `src/core/baseline/growth.logic.test.ts`
- `src/core/knip/baseline.logic.ts`
- `src/core/oxlint/index.ts`
- `src/core/knip/index.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/knip.command.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Boundary contracts

The Oxlint and Knip check use cases (consumers) need, from the git adapter (producer), the renames between a resolved commit and the working tree, through the port `Renames` of `src/core/baseline/inputs.reader.ts`: a list of `{ from, to }` paths relative to the project's folder, or why it could not be listed. `src/core/baseline/renamed.logic.ts` (producer) gives them the base's entries re-keyed to the new paths, and the old path of a renamed one. The answers (producers) give scripts `renamedFrom` on a grown item.

### Test strategy

- after git mv with the entries moved unchanged, oxlint and knip check list no growth; with the moved count raised to 3, oxlint check exits 1 listing src/core/load.ts as 2 → 3 renamed from src/core/read.ts — medium · example · exit codes, the expected rows and renamedFrom in the decoded answer · in-phase · ac-rename
- check --base origin/main that passes, fails or is refused leaves the baseline's bytes, git status, git for-each-ref and .git/FETCH_HEAD as they were — medium · example · the same outputs and bytes captured before each run · in-phase · ac-no-writes
- renamesSince lists staged and committed renames relative to the folder, ignores an unstaged move, and leaves .git/index unchanged — medium · example · the renames git made in the fixture and the index bytes before and after · in-phase
- the parser of git's rename output answers a list or a failure for any NUL-separated input, never throwing — small · fuzz · a typed result for every input, fast-check on a fixed seed · in-phase
- re-keying moves an Oxlint entry's file, and a Knip files entry's file and name, and leaves every other entry as it was — small · example · expected entries and old paths · in-phase
- a grown row with renamedFrom renders with renamed from and its old path — small · example · expected text · in-phase

### Implementation order

1. The `Renames` port and `renamesSince` in the git adapter, with its tests and fuzz.
2. `renamed.logic.ts` and its test.
3. The Oxlint and Knip check use cases and their tests; the compositions.
4. The two answers, their JSON Schemas and the renders.
5. `src/cli/renamedGrowth.test.ts` and `src/cli/baseReadOnly.test.ts`.

### Excluded scope

- TypeScript configurations renamed: a configuration under a new path is new (spec non-goal).
- Moving entries in `prune` to a renamed file's new path (spec non-goal).
- Following a move git does not see as a rename, or one not staged.
- The docs pages (phase-07).

### Verification

In a temporary repository: `git mv` of a file with Oxlint and Knip entries, with the entries moved, passes both checks against `origin/main`; raising the moved count fails with `renamed from` and the old path. A run of `check --base` leaves the refs, `FETCH_HEAD`, the index and the baseline as they were.

### Expected handoff content

- The signature of `renamesSince` and the `Renames` port.
- The exported names of `renamed.logic.ts`, and how each tool's `move` is written.
- The `renamedFrom` key and its rendering.
- What git sees as a rename and what it does not (unstaged moves, similarity), for phase-07's docs.
- Every file created or edited beyond the planned lists, with the reason.

### Commit subject

`feat(baseline): follow git's renames when comparing with the base`

### Commit body

`holdline oxlint check --base` and `holdline knip check --base` now ask git which files were renamed between the base and the working tree, and compare the entries under a new path with the base's entries under the old one (a Knip `files` entry's name too), so moving a file with its entries is not growth. Growth under a renamed path names the old one, as `renamedFrom` and `renamed from` in the text. Reading the base never writes a file, a ref or the index, and never fetches.

---

## phase-07 — Every wiring tested, the docs and the ROADMAP {#phase-07-wirings-and-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

A root test proves that every wiring names its base: `package.json`'s scripts, CI's checkout, and `phax.json`'s `standard` profile, with the baselines still protected. The docs explain `--base` and growth to a maintainer wiring holdline: a new `docs/against-the-base.md`, `--base` on every invocation of the tool pages, the CI fetch and the phax wiring. The ROADMAP item is ticked.

### Detailed instructions

- New root test `wirings.test.ts`, beside `guardrails.test.ts` (vitest includes `*.test.ts`). Read `package.json`, `.github/workflows/ci.yml` and `phax.json` from the repository root. Decode the two JSON files with Effect Schema or a total check like `guardrails.test.ts`'s: no `as`, no `!`, no `any`.
- For `package.json`: every `pnpm holdline … check` in `lint`, `knip` and `tsconfig:check` ends with `--base origin/main`, and every `pnpm holdline … prune` in `lint:prune`, `knip:prune` and `tsconfig:prune` ends with `--base HEAD`. Split each script on `|` and `&&` to find the holdline commands.
- For `.github/workflows/ci.yml`: read it as text. The checkout step sets `fetch-depth: 0`, and the steps still run `pnpm tsconfig:check`, `pnpm lint` and `pnpm knip`. Add no YAML dependency.
- For `phax.json`: `protectedPaths` holds `*-baseline.json`. `gateProfiles.standard.beforeGate` holds `prune-tsconfig`, `prune-lint` and `prune-dead-code`, each with its `protectedWrites`. Every holdline `prune` command of those steps ends with `--base HEAD`. Collect the gate steps' holdline commands (strings, and the elements of `pipe` objects): they are exactly `pnpm holdline tsconfig check --base origin/main`, `pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main`, `pnpm holdline oxlint check --base origin/main` and `pnpm holdline knip check --report reports/knip-default.json --report - --base origin/main`. No command string of any step contains `|`, `||`, `&&` or `>`.
- New `docs/against-the-base.md`, following spec §11. Its reader is a maintainer wiring holdline into CI and phax, and the agent working in the project. Cover:
    - the required `--base` (64 without it);
    - what `check --base` compares;
    - growth and lowering for each tool, with TypeScript judged on the whole file;
    - a base with no file, which is an empty baseline;
    - what a clone must hold (`fetch-depth: 0`), and the exit 2 `base-unresolved`;
    - the ref read as it is, and how to pass a merge base (`--base "$(git merge-base origin/main HEAD)"`);
    - renamed files (what git sees as a rename, staged or committed, and what it does not);
    - on the base branch;
    - how the maintainer raises a baseline, by landing the change on the base branch.
    Use spec §11's example block.
- `docs/oxlint.md`, `docs/tsconfig.md` and `docs/knip.md`:
    - add `--base` to every `check` and `prune` example;
    - describe `grown`, `base`, `grownConfigs` and `renamedFrom` under `--json`;
    - update the 'In a phax run' sections to the new `phax.json` wiring;
    - replace the line "`check` compares the baseline file with the code. It does not compare the file with the git base, so review the changes" and any other line that is now false;
    - link `docs/against-the-base.md`.
- `docs/formats.md`: the answers' new keys (`base`, `grown`, `grownConfigs`, `renamedFrom`), changed in place at 0.1.0 before the first release.
- `ROADMAP.md`: tick `shrink-against-base` with a 'Landed' line in the style of the items above it. Say what landed: `check --base` on the three tools, `--base` required on `check` and `prune`, renames followed, and the wirings. Name the departure from 'one tool per pull request'.
- Read the handoffs of phases 01 to 06 for the exact texts, keys and rename behaviour before writing the docs.

### Planned files to create

- `wirings.test.ts`
- `docs/against-the-base.md`

### Planned files to edit

- `docs/oxlint.md`
- `docs/tsconfig.md`
- `docs/knip.md`
- `docs/formats.md`
- `ROADMAP.md`

### Optional files that may be edited

- `AGENTS.md`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Test strategy

- every holdline check in the lint, knip and tsconfig:check scripts and the standard profile's gate steps ends with --base origin/main, every holdline prune in the prune scripts and before-gate steps ends with --base HEAD, CI's checkout sets fetch-depth: 0 and CI still runs pnpm tsconfig:check, pnpm lint and pnpm knip — small · example · the strings of package.json, ci.yml and phax.json against the spec's wiring · in-phase · ac-wirings
- phax.json keeps *-baseline.json protected and the three before-gate prune steps with their protectedWrites, its gate's holdline commands are exactly the four the spec names, and no step's command string holds |, ||, && or > — small · example · phax.json decoded against the spec's list · in-phase · ac-phax

### Implementation order

1. `wirings.test.ts`.
2. `docs/against-the-base.md`.
3. The three tool pages and `docs/formats.md`.
4. `ROADMAP.md`.

### Excluded scope

- `phax.json`, `.github/workflows/ci.yml` and the baselines: protected, and already changed by the maintainer before the run.
- Adding `wirings.test.ts` to `protectedPaths`: the maintainer's decision.
- `prune`'s report (its own ROADMAP item).
- Any code change.

### Verification

`wirings.test.ts` passes against the files the maintainer committed before the run, and fails when one `--base` is removed from a copy of a script string in the test's own inputs. The docs show `--base` on every `check` and `prune` invocation, the CI fetch and the phax wiring. `phax validate` on `phax.json` is the maintainer's check before the run.

### Expected handoff content

- The checks `wirings.test.ts` makes, and how it decodes each file.
- The docs pages written or changed, and the lines that were false and were replaced.
- A note for the maintainer: whether to add `wirings.test.ts` to `protectedPaths` and to the guardrails' list.
- Every file created or edited beyond the planned lists, with the reason.

### Commit subject

`docs: hold the baselines against the base, and test every wiring`

### Commit body

Add wirings.test.ts, which holds package.json's scripts, CI's checkout and phax.json's standard profile to the spec's wiring: `check --base origin/main`, `prune --base HEAD`, `fetch-depth: 0`, and the baselines still protected with their before-gate prune steps. Write docs/against-the-base.md, show `--base` on every invocation of the tool pages with the CI fetch and the phax wiring, describe the answers' new keys in docs/formats.md, and tick shrink-against-base in the ROADMAP.
