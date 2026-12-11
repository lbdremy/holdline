---
status: Abandoned
source-spec: docs/specs/2612110848-baseline-raise.md
completes-spec: true
---
# Baseline raise

This run implements the approved spec `baseline-raise`: `holdline oxlint raise`, `holdline knip raise` and `holdline tsconfig raise`. Each one accepts what the code has past the baseline committed at HEAD, keeps every entry and reason, and names the entries the code no longer has. `--reason` gives the added entries one reason. `--commit` makes one local commit that holds the raised baseline alone. The three answers move to stamp 0.2.0 and gain a `raised` key.

One run and one pull request carry the three tools (q-prs one-pr). This departs from the ROADMAP's 'one tool per pull request', as `shrink-against-base` did, because the change is the same for the three tools: one adding rule, one text, one `raised` key, one `--commit`.

Order of the phases, each leaving holdline's own gates green:

1. The answers' 0.2.0 shapes. The history check accepts an unreleased stamp equal to the opened version, 0.2.0, whose module exports the current shape. The lock is not touched.
2. The pure, shared adding logic.
3. Oxlint's `raise`. It sets the pattern for the other two tools.
4. A review stop.
5. Knip's `raise`.
6. TypeScript's `raise`.
7. `--commit` for the three tools: holdline's first write through git.
8. The docs.

No phase edits a `*-baseline.json`, `history.lock.json`, a released `v0.1.0` module, a tsconfig, a tool configuration, `phax.json` or `.github/`. No phase adds a dependency or wires `raise` into a script, a CI step or a phax step.

Protected paths a phase plans to write, for the maintainer's pre-run commit:

- `src/contracts/frozen/**`. phase-01 creates `src/contracts/frozen/check-answer/v0.2.0.ts`, `src/contracts/frozen/knip-answer/v0.2.0.ts` and `src/contracts/frozen/tsconfig-answer/v0.2.0.ts`: the new shapes, as docs/formats.md 'Changing a format' requires. That is the only protected path on the list.
- The narrowest lift: in `phax.json` `protectedPaths`, replace `src/contracts/frozen/**` with `src/contracts/frozen/*/v0.1.0.ts`. Every released module stays protected. `guardrails.test.ts` needs no change: its frozen entries are the seven `v0.1.0.ts` modules, which the narrower glob still matches. After the merge, the maintainer's commit restores `src/contracts/frozen/**`.

Testing: no phase writes the repository's git index, commits, pushes, tags or signs in holdline's own repository. Every test of `raise`, and of `--commit` in particular, runs in a scratch git repository that the test creates in a temporary folder, as `src/adapters/testing/fixtureRepository.ts` and `src/release/testing/scratchRelease.ts` do. Those repositories carry their own identity, hooks and throwaway SSH signing key, with an environment that keeps the maintainer's global git configuration out (`HOME` and `GIT_CONFIG_GLOBAL` pointed into the temporary folder, `GIT_CONFIG_NOSYSTEM=1`).

## Gate profile

`standard`

## Required commands

- `pnpm gen:json-schemas`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`

All three generators are already in `security.agentCommands` in `phax.json`, so no security configuration changes. They regenerate `json/*.schema.json` (phase-01), and `holdline.usage.kdl` with `docs/cli/reference.md` (each phase that adds or changes a command). `src/cli/main.test.ts` and `src/contracts/jsonSchemas.test.ts` hold those files fresh.

## Technical arbitrations

- Protected paths: only `src/contracts/frozen/**` is lifted, narrowed to `src/contracts/frozen/*/v0.1.0.ts` for the run. Loss accepted: for the run, a phase could also write a frozen module of another format or stamp without protection stopping it. The history check, which requires an unreleased stamp to be the opened version and its module to export the current shape, and the review catch it.
- The 0.2.0 answer shapes: each is the 0.1.0 shape widened. `command` gains `raise`. The refusal reasons gain `baseline-modified`, `detached-head`, `operation-in-progress` and `staged-changes`. An optional `raised` key holds `from { ref, commit }`, `reason`, `added`, `raised` (Oxlint only), `gone`, and the optional `committed` and `notCommitted` (git's first line of error). The upgrade from 0.1.0 returns its value unchanged, so no fact is unknown. Loss accepted: readers learn `notCommitted`, a key the spec's indicative example does not show. It exists because the exit is derived from the answer alone, and a refused commit must make `ok` false (exit 1).
- Where the raise lives: the adding is pure and shared in `src/core/baseline/raise.logic.ts`. Each tool's use case, `src/core/<tool>/raise.command.ts`, decides the refusals (`--commit`'s state included, read through a reader port), the raised baseline's text and whether to commit. Writing and committing happen in the command line, through inputs the composition gives, as `writeBaseline` does today, in the shared `src/cli/raise.command.ts`. The git write is a new adapter, `src/adapters/system/gitCommit.ts`, so `src/adapters/system/git.ts` keeps its promise never to write. Loss accepted: the commit's outcome is folded into the answer in the command line, not decided in the core, because core readers change nothing outside.
- Nothing past: the raise writes nothing and commits nothing. Once `baseline-modified` has passed, the working copy already holds HEAD's entries. Loss accepted: a working copy that holds HEAD's entries in other bytes, such as reformatted, is left as it is.
- The working-copy check compares entries, every field included (key, count, reason), and for TypeScript also the `configs` list, never bytes. A working copy that is missing, or cannot be read as the format, counts as modified and is refused with `baseline-modified`. Loss accepted: a deleted baseline must be restored with git before a raise.
- `--commit`'s refusals are decided whatever is past, after the working-copy check and before any write, in this order: a detached HEAD (`detached-head`); a merge, rebase, cherry-pick or revert in progress (`operation-in-progress`); a change already staged anywhere in the repository (`staged-changes`). A raise that finds nothing past is still refused in such a state. Loss accepted: a raise with nothing to add is refused when it could have printed its warning.
- The commit: `git add -- <file>`, then `git commit --file=-` with the message on stdin and no other option (no `--no-verify`, no signing flag, no `-c`). After a refused commit, `git reset --quiet -- <file>` leaves the file written and unstaged. git is spawned with an argument list and no shell. It never pushes, fetches, or writes a ref but the current branch's.
- Answer keys for a raise: `baseline` is HEAD's baseline (what the run read). `written` is the raised baseline, present only when it is written. `raised.reason` and the header's reason are the `--reason` text, or `debt`. An added Oxlint entry whose directives give their own reason (` -- `) keeps that reason in the file. Loss accepted: the header can say `debt` while such an entry carries the directive's text.
- Text, the same for the three tools: the spec's §6 spelling. The short commit is the first 7 characters of the full hash. When something was written without `--commit`, every tool ends with `  Not committed: commit <file> alone, or run again with --commit.`. When nothing is past: `✓ nothing raised: <file> at HEAD (<short>) already accepts what the code has`, then the warning, if any. Commit subject: `raise <file>: N added[, M raised]`. For TypeScript it is `raise tsconfig-baseline.json: <config>, N added`. The body has the sections `Added, with the reason `<reason>`:`, `Raised:` (Oxlint) and `No longer found, kept:` (`No longer needed, kept:` for TypeScript), with the same rows as the text.
- A Knip raise refuses with `uncovered-type`, as `prune` does, when an entry's issue type is reported by no report, since the reports cannot tell whether that entry is gone. A TypeScript raise refuses a configuration HEAD's baseline does not list with `not-listed`, whose message names `holdline tsconfig init`. A HEAD with no commit, or one with no baseline, is refused with `no-baseline`, naming `init`.
- An empty `--reason` exits 64 with the spec's text, `error: option '--reason <text>' needs a text`. If the command library's refusal of a refined flag does not print that text, the program's preflight refuses it, as `basePreflight` refuses a missing `--base`. The copied library under `src/commands/` is not edited.
- ac-json's 'validates against its published 0.2.0 JSON Schema': no JSON Schema engine is a dependency, and a phase cannot add one. So the tests decode each answer with holdline's own parse function, which is the verdict per docs/formats.md, and `src/contracts/jsonSchemas.test.ts` holds `json/*.schema.json` fresh from the same shapes. Loss accepted: no independent engine validates the published files.
- One pull request for the three tools (q-prs one-pr): it departs from the ROADMAP's 'one tool per pull request', as named in the summary and in the docs phase's ROADMAP entry.

## Open questions

### q-formatter — `--commit` commits the baseline as holdline writes it. In a project whose formatter rewrites the baseline (holdline's own wiring runs `oxfmt` after `prune`), the committed file then fails that project's format check. What do the docs tell such a project?

- commit-by-hand — The docs say: where a formatter rewrites the baseline, run `raise` without `--commit`, run the formatter on the file, then commit the file alone by hand, copying the text's rows into the message if wanted. `--commit` is for projects whose formatter leaves the file as holdline writes it. — abandons: The one-command raise in such projects, holdline's own repository included: the maintainer writes the commit message, and holdline's subject and body do not reach the log.
- formatter-hook — The docs ask such a project to run its formatter in a pre-commit hook that formats the staged baseline and stages it again, so `raise --commit` commits the formatted file. — abandons: A commit that is exactly what the index showed: a hook re-stages the file in the middle of a commit holdline promised would hold the baseline as the index shows it. Each project, holdline included, would also have to install such a hook, which holdline cannot ship without a new dependency or wiring.

Recommendation: commit-by-hand — Committing by hand keeps q-commit's promise: the commit is what the index shows and the hooks see. It asks nothing of the project's setup, and the look-first flow (`raise`, read, format, commit) is the one the spec already shows. ac-rerun keeps a later `raise` from refusing the formatted file, since it compares entries, not bytes.

---

## phase-01 — The three answers take stamp 0.2.0 {#phase-01-answers-stamp}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`check-answer`, `knip-answer` and `tsconfig-answer` move to stamp 0.2.0, the opened version. Each gains `command: "raise"`, a `raised` key and the raise's refusal reasons. A 0.1.0 answer is still read, upgraded unchanged, and the released 0.1.0 modules and the history lock are untouched.

### Detailed instructions

- Read docs/formats.md 'Changing a format', src/contracts/format.ts, src/contracts/formats.ts, src/contracts/testing/fixtureFormats.ts and src/contracts/testing/currentAdded.ts (a current module with its upgrade) before writing.
- Create `src/contracts/frozen/check-answer/v0.2.0.ts`. It exports exactly one schema, `CheckAnswerV020`, and the function `upgrade`. Its only imports are `effect` and `import type { CheckAnswerV010 } from "./v0.1.0.js"`. Write the whole shape in this module's text and import no schema from 0.1.0: the history lock will pin this text. The shape is 0.1.0's with: `command: Schema.Literals(["check", "prune", "init", "raise"])`; the refusal reasons plus `baseline-modified`, `detached-head`, `operation-in-progress` and `staged-changes`; and `raised: Schema.optionalKey(Schema.Struct({ from: Schema.Struct({ ref: Schema.String, commit: Schema.String }), reason: Schema.String, added: Schema.Array(Counted), raised: Schema.Array(Counted), gone: Schema.Array(Counted), committed: Schema.optionalKey(Schema.String), notCommitted: Schema.optionalKey(Schema.String) }))`, each field with a doc comment. `notCommitted` is git's first line of error when it refused the commit. `upgrade(older: typeof CheckAnswerV010.Type): typeof CheckAnswerV020.Type` returns `older` unchanged: 0.2.0 only widens 0.1.0, so no fact is unknown.
- Create `src/contracts/frozen/knip-answer/v0.2.0.ts` (`KnipAnswerV020` and `upgrade`) the same way. It widens 0.1.0's command and refusal reasons the same way, and adds `raised: optionalKey(Struct({ from, reason, added: Array(Named), gone: Array(Named), committed?, notCommitted? }))`, where `Named` is `{ file, type, name }` with no reason. There is no `raised` list: a Knip entry has no count.
- Create `src/contracts/frozen/tsconfig-answer/v0.2.0.ts` (`TsconfigAnswerV020` and `upgrade`) the same way, adding `raised: optionalKey(Struct({ from, reason, added: Array(Struct({ config, option })), gone: Array(Struct({ config, option })), committed?, notCommitted? }))`. `not-listed` already exists among its refusal reasons.
- In `src/contracts/checkAnswer.ts`, `knipAnswer.ts` and `tsconfigAnswer.ts`: set the stamp to `0.2.0` and take the shape from the v0.2.0 module. List the 0.1.0 shape as frozen, with the `upgrade` the v0.2.0 module exports. Derive the exported types (`CheckAnswer`, `RefusalReasonName`, `KnipAnswer`, `KnipRefusalReasonName`, `TsconfigAnswer` and the tsconfig reason type) from the 0.2.0 shape, and update each header comment.
- Today the three definitions are plain objects with `frozen: []`, while a frozen shape is built by the kit's `frozen` inside `defineFormats`. Make the smallest change that lets a holdline definition name its frozen 0.1.0 shape with its upgrade: for example, a definition that carries `FrozenDefinition`s which `holdline.ts` passes through `kit.frozen`. Keep what the `@lbdremy/holdline/schemas` door exports unchanged, except that the types widen.
- Run `pnpm gen:json-schemas` to regenerate `json/check-answer.schema.json`, `json/knip-answer.schema.json` and `json/tsconfig-answer.schema.json`.
- Update every test that asserts one of the three answers is at stamp 0.1.0 (for example `src/contracts/oxlintFormats.test.ts`'s list of formats, and `src/cli/oxlintInit.test.ts` reading a `check-answer`). Search `src/` for `stamp: "0.1.0"` and for `@0.1.0/json/` followed by `check-answer`, `knip-answer` or `tsconfig-answer`. The baselines and `knip-report` stay at 0.1.0: leave their assertions alone.
- In `src/contracts/oxlintFormats.test.ts`, `knipFormats.test.ts` and `tsconfigFormats.test.ts`, add tests for each answer: a 0.1.0 answer (a `prune` answer with `pruned`) parses with `stamp: "0.2.0"`, `upgradedFrom: "0.1.0"` and the value as given; a 0.2.0 `raise` answer with a full `raised` key parses with `upgradedFrom: null`; the same `raise` body stamped 0.1.0 is `invalid`.
- If widening `command` breaks an exhaustive switch or a type in the core's answer logic or the renderers, make the smallest change that compiles. No command answers `raise` yet.
- Do not edit `history.lock.json`, any `v0.1.0.ts` module, `src/contracts/history*.test.ts`, `src/contracts/testing/history.ts` or `src/contracts/testing/fixtureModules.ts`. The history check must pass as it stands, with 0.2.0 unlocked.
- No `as`, `!`, `any` or disable comment. Export nothing that nothing imports: the knip gate runs in production strict mode.

### Planned files to create

- `src/contracts/frozen/check-answer/v0.2.0.ts`
- `src/contracts/frozen/knip-answer/v0.2.0.ts`
- `src/contracts/frozen/tsconfig-answer/v0.2.0.ts`

### Planned files to edit

- `src/contracts/checkAnswer.ts`
- `src/contracts/knipAnswer.ts`
- `src/contracts/tsconfigAnswer.ts`
- `json/check-answer.schema.json`
- `json/knip-answer.schema.json`
- `json/tsconfig-answer.schema.json`
- `src/contracts/oxlintFormats.test.ts`
- `src/contracts/knipFormats.test.ts`
- `src/contracts/tsconfigFormats.test.ts`
- `src/cli/oxlintInit.test.ts`

### Optional files that may be edited

- `src/contracts/holdline.ts`
- `src/contracts/formats.ts`
- `src/contracts/format.ts`
- `src/contracts/index.ts`
- `src/contracts/formats.test.ts`
- `src/contracts/holdline.test.ts`
- `src/contracts/door.test.ts`
- `src/cli/oxlintCheck.test.ts`
- `src/cli/oxlintPrune.test.ts`
- `src/cli/oxlintGrowth.test.ts`
- `src/cli/knipInit.test.ts`
- `src/cli/knipGrowth.test.ts`
- `src/cli/knipCheckRefusals.test.ts`
- `src/cli/tsconfigInit.test.ts`
- `src/cli/oxlint.render.ts`
- `src/cli/knip.render.ts`
- `src/cli/tsconfig.render.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/core/knip/answer.logic.ts`
- `src/core/tsconfig/answer.logic.ts`

### Boundary contracts

contracts → every reader of the answers (the core's answer logic, the renderers, the door). The 0.2.0 shapes are a superset of 0.1.0's, so every answer the code builds today still type-checks. The door's `parse["check-answer"]`, `parse["knip-answer"]` and `parse["tsconfig-answer"]` read both stamps into the 0.2.0 value.

### Test strategy

- a 0.1.0 answer of each format reads as 0.2.0 with its value unchanged and upgradedFrom 0.1.0 — small · example · the input value and the parse result's stamp and upgradedFrom · in-phase · ac-json
- a raise answer with a full raised key parses at 0.2.0 for each tool, and the same body stamped 0.1.0 is invalid — small · example · the parse result's ok, stamp and failure kind · in-phase · ac-json
- the history check passes with the three answers unlocked at the opened version 0.2.0 and their 0.1.0 modules locked as published — small · example · the existing history tests, unchanged · in-phase
- json/ holds the JSON Schemas the 0.2.0 shapes derive — small · example · the existing freshness test of src/contracts/jsonSchemas.test.ts · in-phase · ac-json

### Implementation order

1. The three v0.2.0 modules.
2. The definitions and whatever wiring lets them name a frozen shape.
3. `pnpm gen:json-schemas`.
4. The stamp assertions and the new format tests.

### Excluded scope

- Any command that answers `raise`: phase-03, phase-05 and phase-06.
- The `ok` derivation for a refused commit: phase-07.
- `history.lock.json`, the released v0.1.0 modules and the history tests: the release cut locks 0.2.0.
- docs/formats.md: phase-08.

### Verification

`parseDocument` on an answer printed by `holdline oxlint prune --json` before this phase (stamped 0.1.0) answers `ok: true`, `stamp: "0.2.0"` and `upgradedFrom: "0.1.0"`. Every answer the commands print now carries the 0.2.0 stamp URL.

### Expected handoff content

The three module paths and their exports (`CheckAnswerV020`, `KnipAnswerV020`, `TsconfigAnswerV020`, each with `upgrade`). The exact field names of each `raised` key and the four new refusal reasons. How a definition now names its frozen shape (which file builds the `kit.frozen`). Every test whose stamp assertion changed. Any deviation from the planned files, with the reason.

### Commit subject

`feat(contracts): the three answers take stamp 0.2.0 with a raised key`

### Commit body

check-answer, knip-answer and tsconfig-answer take the opened version's stamp, 0.2.0, in new frozen modules under src/contracts/frozen/<format>/v0.2.0.ts. Each widens 0.1.0: command gains raise, the refusal reasons gain baseline-modified, detached-head, operation-in-progress and staged-changes, and an optional raised key carries from, reason, added, raised (Oxlint), gone, committed and notCommitted.

The upgrade from 0.1.0 returns its value unchanged. The released 0.1.0 modules and history.lock.json are untouched. The JSON Schemas under json/ are regenerated.

---

## phase-02 — Pure adding of what is past to a baseline {#phase-02-shared-raise}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The core gains the pure logic every tool's `raise` is built on. It adds what is past to the baseline committed at HEAD, raises Oxlint counts, names the entries gone, and never lowers, drops or relabels. Beside it sit the reason rule `init` already applies and an entry-wise comparison of two baselines.

### Detailed instructions

- Read src/core/baseline/prune.logic.ts, compare.logic.ts, entries.logic.ts and index.ts first: the new module mirrors `prune.logic.ts`.
- In `src/core/baseline/entries.logic.ts`, extract the reason rule of `initialEntries` as `initialReason(reasons: readonly string[]): string`: the reasons joined by `; `, or `DEBT` when there is none. `initialEntries` uses it. `init`'s behaviour does not change.
- Create `src/core/baseline/raise.logic.ts` (pure, no Effect needed) with the following functions.
- `raiseCounted<K extends string>(found: readonly Found<K>[], entries: readonly Entry<K>[], reason: string | null)` returns `{ entries, added, raised, gone }`. The entries are every given entry with its reason unchanged, its count brought up to the count found when that is higher, plus one added entry per found key with a count above 0 that no entry names. An added entry has the found count and the reason `reason ?? initialReason(found.reasons)`. `added`, `raised` and `gone` are items `{ file, rule, kind, baseline, found }` (the `Change` type `prune.logic.ts` uses): `added` with `baseline` 0, `raised` with `baseline` the old count, `gone` for every entry whose key has no count found or a count of 0 (`found` 0). An entry found more than 0 times but fewer than its count is left as it is and appears in no list. Every list and the entries are ordered by file, rule and kind.
- `withAdded<E>(entries: readonly E[], candidates: readonly E[], keyOf: (item: E) => string)` returns `{ entries, added }`: the given entries unchanged and in order, then each candidate whose key no entry and no earlier candidate has, in the order met. Knip and TypeScript order the result themselves.
- `sameEntries<E>(a: readonly E[], b: readonly E[], textOf: (item: E) => string)` is true when `a` and `b` hold the same items, counted with repeats, whatever their order. The caller's `textOf` covers every field (key, count, reason). `raise` uses it to tell an uncommitted edit from HEAD's baseline or the raise's own result.
- `addedReason(given: string | null, reasons: readonly string[]): string` is `given` when given, else `initialReason(reasons)`.
- Export the new functions and their result types from `src/core/baseline/index.ts`. Export only what phase-03, phase-05 and phase-06 will import: the knip gate fails an unused export. Write them so these phases need no change here.
- Add `src/core/baseline/raise.logic.test.ts`: examples and fast-check properties on a fixed seed (as `prune.logic.test.ts` does).

### Planned files to create

- `src/core/baseline/raise.logic.ts`
- `src/core/baseline/raise.logic.test.ts`

### Planned files to edit

- `src/core/baseline/entries.logic.ts`
- `src/core/baseline/index.ts`

### Optional files that may be edited

- `src/core/baseline/entries.logic.test.ts`

### Test strategy

- a raise keeps every given entry with its reason, never lowers a count, and adds no entry for a key it already has — small · property · invariant over generated found counts and entries on a fixed seed · in-phase · ac-oxlint-raise
- after a raise nothing is past: comparing the found counts with the raised entries lists no past item — small · property · compare(found, raised.entries).past is empty · in-phase · ac-oxlint-raise
- raising a raised baseline again with the same counts adds and raises nothing and gives the same entries — small · metamorphic · the second result equals the first's entries with empty added and raised · in-phase · ac-rerun
- the spec's Oxlint example: no-console 1 with CLI output found twice becomes 2 with CLI output, and eqeqeq found 3 times is added with debt — small · example · the expected entries and lists from the spec · in-phase · ac-oxlint-raise
- a given reason goes to added entries only, and a directive's own reason is taken when none is given — small · example · the expected reasons per entry · in-phase · ac-reason-flag
- an added entry whose occurrences give a directive reason takes it, as init does — small · example · the reason prints the usage · in-phase · ac-oxlint-directive-reason
- an entry found 0 times is kept with its count and reason and listed gone; one found fewer times but more than 0 is in no list — small · boundary · the expected entries and gone list · in-phase · ac-gone
- sameEntries is true across reorderings and false on any changed field or repeat — small · property · invariant over shuffled and mutated lists on a fixed seed · in-phase · ac-modified

### Implementation order

1. `initialReason` in entries.logic.ts.
2. `raiseCounted`, `withAdded`, `sameEntries` and `addedReason` in raise.logic.ts, test-first.
3. The facade's exports.

### Excluded scope

- Any use case, command, text or answer: phase-03 onwards.
- Knip's and TypeScript's own past and stale computations: they stay in their modules and feed `withAdded`.

### Verification

The property tests run on a fixed seed and pass. `init`'s existing tests pass unchanged, which proves that extracting `initialReason` changed nothing.

### Expected handoff content

The exact signatures and result types exported from `src/core/baseline/index.ts` (`raiseCounted`, `withAdded`, `sameEntries`, `addedReason`, `initialReason` if exported), and the item type of `added`, `raised` and `gone`. Any deviation from the planned files, with the reason.

### Commit subject

`feat(baseline): pure adding of what is past to a baseline`

### Commit body

Add src/core/baseline/raise.logic.ts, the logic every tool's raise is built on. raiseCounted adds what the code has past a counted baseline and raises counts, keeps every entry and reason, and names the entries found 0 times. withAdded appends keyed candidates no entry holds. sameEntries compares two baselines entry for entry, whatever their order. addedReason applies init's reason rule, now extracted as initialReason.

Nothing is ever lowered, dropped or relabelled. Covered by examples and fixed-seed properties.

---

## phase-03 — holdline oxlint raise {#phase-03-oxlint-raise}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** This phase designs the raise pattern that phase-05, phase-06 and phase-07 repeat: the split between the core decision and the command-line write, the shared text, and the working-copy refusal. It crosses the core, the command line and the composition, which calls for a stronger model than the default.

`holdline oxlint raise [--reason <text>] [--json]` accepts every Oxlint finding the code has past the baseline committed at HEAD. It keeps every entry and reason, warns on entries gone, and refuses an uncommitted edit, a missing git or HEAD baseline, and every report `prune` refuses. It prints the text all three tools will share, and answers a 0.2.0 `check-answer` with `command: "raise"`.

### Detailed instructions

- Read src/core/oxlint/prune.command.ts, init.command.ts, answer.logic.ts, code.reader.ts and baseline.reader.ts, then src/cli/oxlint.command.ts, oxlint.composition.ts, oxlint.render.ts, base.command.ts, lines.contract.ts and verdicts.contract.ts, before writing. The use case mirrors `prune`. The command mirrors `prune`'s, without `--base`.
- Create `src/core/oxlint/raise.command.ts`, exporting `raise(inputs: RaiseInputs): Effect.Effect<Decision>`. `RaiseInputs extends CodeInputs` with `reason: string | null`, `baselineAtHead: () => Effect.Effect<BaselineAtBase>` and `workingCopy`, the working copy's text read as `check` reads it (reuse the reader port `check` uses). Refusals, in this order, each writing nothing: (1) the report and file list, exactly as `readReportAndFiles(inputs, "raise")` refuses them for `prune`; (2) HEAD's baseline: `unresolved` or `missing` → `no-baseline`, with a message naming `holdline oxlint init` and the pipe; unreadable → `baseline-unreadable`; two entries for one key → `duplicate-entries` (reuse `entriesOf`); (3) the working copy: when it is missing, cannot be read, or holds entries that are `sameEntries` (key, count and reason) to neither HEAD's nor the raised baseline → `baseline-modified`, with the spec's message: `oxlint-baseline.json differs from HEAD's: commit it, or restore it (\`git restore oxlint-baseline.json\`), then raise.`
- The use case then computes `foundIn`, then `raiseCounted(found, headEntries, inputs.reason)`. The answer: `answerWith({ tool: "oxlint", command: "raise", past: [], stale: [], unreasoned: [], ruleless, baseline: sizeOf(headEntries), raised: { from: { ref: "HEAD", commit }, reason: inputs.reason ?? "debt", added, raised, gone }, written? })`. The write is `holdline.write("oxlint-baseline", { entries })`, and `written: { file, entries, debt }`, only when `added` or `raised` is not empty. When nothing is past, there is no write and no `written`. A ruleless directive leaves the write as it is, and `answerWith` already makes `ok` false (exit 1).
- Export `raise` and `RaiseInputs` from `src/core/oxlint/index.ts`.
- Create `src/cli/raise.command.ts`, a shared helper (cli.commands: it imports only core facades, `commands`, `contracts`, cli contracts and renderers, never adapters). It holds what every tool's `raise` command shares: the `no-git` refusal of a raise where the preflight says git does not answer, with a message saying `raise` reads the baseline committed at HEAD (reuse `NO_GIT_TEXT`), and a step that writes a decision's baseline when it has one, through the `writeBaseline` input, before the stamped answer is returned. Shape it so phase-07 can add the commit there, and Knip and TypeScript can call it.
- Create `src/cli/raise.render.ts`, the text the three tools share, as pure functions: the header line, the rows, the warning and the footer. Each tool's renderer passes its own cells. Spell it as spec §6: `✓ raised <file> from HEAD (<first 7 characters of the commit>): <N> added[, <M> raised], the added with the reason \`<reason>\`` for Oxlint; Knip and TypeScript use their own header forms in phase-05 and phase-06. Then one row per added or raised entry, columns aligned (Oxlint: file, rule, kind, `<baseline> → <found>`, with `, new` on an added row). Then, when an entry is gone: `! no longer found, kept: a rule renamed or turned off? Prune once the raise is committed`, with one row per gone entry. When something was written: `  Not committed: commit <file> alone, or run again with --commit.`. When nothing is past: `✓ nothing raised: <file> at HEAD (<short>) already accepts what the code has`, then the warning if any. A refusal renders as every refusal does today (`✗ <message>`). A ruleless directive is named by its file and line, as `init` names it.
- In `src/cli/oxlint.render.ts`, render an answer whose `command` is `raise` through `raise.render.ts`.
- In `src/cli/oxlint.command.ts`, add `raiseCommand` with flags `reason: Schema.optionalKey(Schema.String)` (identifier `text`), a `summary`, a `help` that states the exits (0 written, 1 a directive names no rule with the baseline written, 2 refused with nothing written, 64 an empty `--reason`), and the example `${PIPE} raise`. Register it in the group after `prune`. `OxlintInputs` gains `raise: (reason: string | null) => RaiseInputs`. The run refuses `no-git` through the shared helper when the preflight answered `absent`. Otherwise it runs the use case and writes through the helper. `raise` takes no `--base`: leave `BASED` in `base.command.ts` as `check` and `prune`.
- An empty or whitespace-only `--reason` exits 64 with exactly `error: option '--reason <text>' needs a text` and writes nothing. Get it from the flag's schema if the command library's refusal prints that text. Otherwise refuse it in the program's preflight (src/cli/base.command.ts or src/cli/tools.composition.ts), as `basePreflight` refuses a missing `--base`, with the refusal hint after it outside `--json`. Do not edit `src/commands/`. Make the check shared, since Knip and TypeScript reuse it.
- In `src/cli/oxlint.composition.ts`, wire `raise`: the code inputs, `baselineAtHead: () => baselineAt("HEAD", BASELINE_FILE)` and the working copy via `readBaseline(BASELINE_FILE)`.
- Add `src/core/oxlint/raise.command.test.ts`: the use case against fake inputs, with every refusal in order, the answer and the written text.
- Add `src/cli/oxlintRaise.test.ts`: end-to-end tests that run holdline with `runHoldline` in fixture repositories (`src/adapters/testing/fixtureRepository.ts`), with Oxlint reports built as the existing Oxlint CLI tests build them (`src/cli/testing/oxlintReports.ts`). For the folder in no work tree, do as `src/cli/baseWithoutGit.test.ts` does. Never run git or holdline in holdline's own repository.
- Run `pnpm gen:usage-spec` and then `pnpm gen:reference`.
- No `as`, `!`, `any` or disable comment. Holdline's own lint, knip and tsconfig checks accept no new finding.

### Planned files to create

- `src/core/oxlint/raise.command.ts`
- `src/core/oxlint/raise.command.test.ts`
- `src/cli/raise.command.ts`
- `src/cli/raise.render.ts`
- `src/cli/raise.render.test.ts`
- `src/cli/oxlintRaise.test.ts`

### Planned files to edit

- `src/core/oxlint/index.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/oxlint.composition.ts`
- `src/cli/oxlint.render.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/oxlint/answer.logic.ts`
- `src/core/oxlint/baseline.reader.ts`
- `src/core/oxlint/baseline.logic.ts`
- `src/core/oxlint/code.reader.ts`
- `src/core/baseline/inputs.reader.ts`
- `src/core/baseline/index.ts`
- `src/cli/base.command.ts`
- `src/cli/base.command.test.ts`
- `src/cli/tools.composition.ts`
- `src/cli/main.ts`
- `src/cli/lines.contract.ts`
- `src/cli/oxlint.render.test.ts`
- `src/cli/testing/oxlintReports.ts`
- `src/cli/testing/runHoldline.ts`
- `src/adapters/testing/fixtureRepository.ts`

### Boundary contracts

cli command → core use case: the command needs a decision (the answer, and the raised baseline's text or none). `raise(inputs)` provides it through the readers the composition wires: stdin, the listed files, the comments, HEAD's baseline as git holds it, and the working copy's text. Core → contracts: the answer is a 0.2.0 `check-answer` with `command: "raise"` and `raised`. cli command → renderer: `raise.render.ts` takes rows of cells and the header facts, and returns lines.

### Test strategy

- the use case refuses, in order, the report, HEAD's missing, unreadable or duplicated baseline, and a modified working copy, and writes nothing then — small · table · the refusal reason per row of the table · in-phase · ac-refused-git
- piping the spec's report raises no-console to 2 keeping CLI output, adds eqeqeq 3 with debt, exits 0 and prints the header 1 added, 1 raised with one row each — medium · smoke · the file's entries, the exit code and the header text from the spec · in-phase · ac-oxlint-raise
- an added entry for a file whose directive says -- prints the usage takes that reason — medium · smoke · the written entry's reason · in-phase · ac-oxlint-directive-reason
- --reason Turned on in December goes to the added eqeqeq entry, and no-console keeps CLI output — medium · smoke · the written entries' reasons · in-phase · ac-reason-flag
- --reason with only spaces exits 64 with the spec's text and leaves the file byte for byte — medium · smoke · exit 64, the stderr text and the file bytes before and after · in-phase · ac-reason-empty
- an entry gone is kept with its count and reason, warned after the raised rows, and listed in raised.gone under --json — medium · smoke · the file, the warning row order and the answer's raised.gone · in-phase · ac-gone
- with nothing past, raise exits 0, says nothing was raised, still warns on the gone entry and leaves the file as HEAD holds it — medium · smoke · exit 0, the text and the file bytes · in-phase · ac-nothing
- a reason edited and not committed is refused with baseline-modified, the file byte for byte as before — medium · smoke · exit 2, the answer's reason and the file bytes · in-phase · ac-modified
- a raised file reformatted with other whitespace and not committed is accepted by the same raise run again, which writes the same entries — medium · metamorphic · the entries of the first and second runs are equal · in-phase · ac-rerun
- raise refuses with no-git in a folder in no work tree, no-baseline naming init where HEAD holds none, and duplicate-entries for a doubled key, writing no file — medium · smoke · exit 2, the reasons and the folder's files · in-phase · ac-refused-git
- an empty stdin and a report covering fewer files than git lists are refused with prune's reasons — medium · smoke · exit 2 and the reasons stdin-empty and file-count · in-phase · ac-report-refused
- a directive that names no rule leaves the added entry written, names its file and line and exits 1 — medium · smoke · exit 1, the text and the file · in-phase · ac-ruleless
- without --commit, HEAD is unchanged, nothing is staged and git status shows only the baseline modified — medium · smoke · git rev-parse HEAD, git diff --cached and git status --porcelain · in-phase · ac-no-commit
- raise --json prints one check-answer at 0.2.0 with command raise and raised holding from, reason, added, raised and gone, read by the format's parse function — medium · smoke · parse[check-answer] result ok at stamp 0.2.0 and the expected raised key · in-phase · ac-json
- the shared text renders the header, aligned rows, warning, footer and nothing-raised line as spelled — small · example · expected lines · in-phase

### Implementation order

1. The use case and its tests against fake inputs.
2. The shared renderer and its tests.
3. The shared command helper, the empty `--reason` refusal, the Oxlint command, its renderer and its composition.
4. The end-to-end tests.
5. `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Excluded scope

- `--commit`, the `--commit` refusals and any git write: phase-07.
- Knip and TypeScript raise: phase-05 and phase-06.
- The docs pages: phase-08.
- Any change to `check`, `prune` or `init`'s behaviour, text or answer.

### Verification

In a fixture repository, the spec's Oxlint scenario piped into `holdline oxlint raise` gives the spec's file and header. Running it again on the formatted result writes the same entries. `git status` shows only `oxlint-baseline.json` modified.

### Expected handoff content

The exact exports of `src/core/oxlint/raise.command.ts`, `src/cli/raise.command.ts` and `src/cli/raise.render.ts`, with their signatures. Where the empty `--reason` refusal lives and how Knip and TypeScript call it. The order of the refusals as implemented. How the working copy is read and compared. Which test helpers were added or extended. Any deviation from the planned files, with the reason.

### Commit subject

`feat(oxlint): holdline oxlint raise`

### Commit body

Add `holdline oxlint raise [--reason <text>] [--json]`. It starts from the oxlint-baseline.json committed at HEAD, adds every finding the code has past it and raises counts, keeps every entry and reason, warns on entries found 0 times, and writes the file. It refuses an uncommitted edit (baseline-modified), a folder without git, a HEAD without a readable baseline, and every report prune refuses. An empty --reason exits 64.

The text the three tools will share lives in src/cli/raise.render.ts, and the write step in src/cli/raise.command.ts. The answer is a 0.2.0 check-answer with command raise and a raised key.

---

## phase-04 — Review the raise pattern before it repeats {#phase-04-review-raise-pattern}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium
**Mode:** interactive

The run stops after Oxlint's `raise` so a person can review the pattern Knip, TypeScript and `--commit` will repeat, and correct it once rather than three times.

### Detailed instructions

- Review, in the work phase-03 committed: the split between the use case (`src/core/oxlint/raise.command.ts`, which decides refusals and the write) and the command line (`src/cli/raise.command.ts`, which writes). phase-07 adds the commit to that split.
- Review the text in `src/cli/raise.render.ts` against spec §6: the header, the row columns, the warning, the 'Not committed' footer and the nothing-raised line. phase-05 and phase-06 reuse it with their own cells. phase-07 adds the committed line, the not-committed line and the commit message.
- Review the refusal order and messages: report, HEAD's baseline, working copy. phase-07 appends the `--commit` refusals after the working copy.
- Review the working-copy comparison (entries, not bytes) and the empty `--reason` refusal (exit 64, the spec's text), which the other tools reuse.
- Review the `raised` key the answer carries, and the end-to-end test layout in `src/cli/oxlintRaise.test.ts`, which phase-05, phase-06 and phase-07 copy.
- Correct the pattern in place where it should change. Later phases read this phase's handoff.

### Planned files to create

- (none)

### Planned files to edit

- (none)

### Optional files that may be edited

- `src/core/oxlint/raise.command.ts`
- `src/core/oxlint/raise.command.test.ts`
- `src/core/oxlint/index.ts`
- `src/core/baseline/raise.logic.ts`
- `src/core/baseline/raise.logic.test.ts`
- `src/core/baseline/index.ts`
- `src/cli/raise.command.ts`
- `src/cli/raise.render.ts`
- `src/cli/raise.render.test.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/oxlint.composition.ts`
- `src/cli/oxlint.render.ts`
- `src/cli/oxlintRaise.test.ts`
- `src/cli/base.command.ts`
- `src/cli/tools.composition.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Test strategy

- (none)

### Implementation order

1. Read the phase-03 handoff and diff.
2. Review in the order of the instructions, and correct in place.

### Excluded scope

- Knip, TypeScript and `--commit`: phase-05, phase-06 and phase-07.

### Verification

The person's corrections, if any, keep every test of phase-03 passing. The handoff states what changed in the pattern.

### Expected handoff content

What the person changed in the pattern, and why. The final exports of `src/cli/raise.command.ts` and `src/cli/raise.render.ts` that Knip and TypeScript must call. 'No change' when the pattern stood.

### Commit subject

`refactor(raise): settle the raise pattern after review`

### Commit body

The reviewer's corrections to the pattern Oxlint's raise set, before Knip, TypeScript and --commit repeat it: the split between the use case and the command line, the shared text, the refusal order and the test layout.

---

## phase-05 — holdline knip raise {#phase-05-knip-raise}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`holdline knip raise --report <file> [--report <file>]... [--reason <text>] [--json]` accepts every Knip finding the reports have past the baseline committed at HEAD, as an entry with `init`'s reason or the given one. It keeps every entry and reason, warns on entries no finding matches, and refuses as Oxlint's `raise` does, with the text and `raised` key the three tools share.

### Detailed instructions

- Read the handoffs of phase-03 and phase-04 first, then src/core/knip/prune.command.ts, init.command.ts, compare.logic.ts, baseline.logic.ts, findings.logic.ts, reports.reader.ts and answer.logic.ts, then src/cli/knip.command.ts, knip.composition.ts and knip.render.ts. Follow the pattern `src/core/oxlint/raise.command.ts` and `src/cli/raise.command.ts` set, as phase-04 left it.
- Create `src/core/knip/raise.command.ts`, exporting `raise(inputs: RaiseInputs): Effect.Effect<Decision>`. `RaiseInputs extends ReportsInputs` with `reason: string | null`, `baselineAtHead` and the working copy reader. Refusals, in this order, each writing nothing: the reports, as `readReports(inputs, "raise")` refuses them; a configuration hint → `config-hints`, with `prune`'s message and the hints; HEAD's baseline (`no-baseline` naming `holdline knip init`, `baseline-unreadable`, `duplicate-entries`, via `entriesOf`); the working copy (`baseline-modified`, comparing entries with `sameEntries` against HEAD's and the raised baseline, keyed by file, type, name and reason); an entry of HEAD's whose issue type no report reports → `uncovered-type`, as `prune` refuses it.
- Then `compare(report, headEntries)`. Every `past` finding becomes a candidate `{ file, type, name, reason: addedReason(inputs.reason, []) }`. `withAdded(headEntries, candidates, keyOf)` gives the entries, ordered as `prune` orders them (`byPlace`). `gone` is `compare`'s `stale`, kept in the file. The answer is `answerWith({ tool: "knip", command: "raise", past: [], stale: [], unreasoned: [], hints: [], baseline: sizeOf(headEntries), raised: { from: { ref: "HEAD", commit }, reason: inputs.reason ?? "debt", added, gone }, written? })`, where `added` and `gone` are `{ file, type, name }`. There is a write (and `written`) only when something is added.
- Export `raise` and `RaiseInputs` from `src/core/knip/index.ts`.
- In `src/cli/knip.render.ts`, render a `raise` answer through `src/cli/raise.render.ts`. The header is `✓ raised knip-baseline.json from HEAD (<short>): <N> added, with the reason \`<reason>\``. Rows are file, type and name, with `new` on an added row. The warning is `! no longer found, kept: prune once the raise is committed`, with one row per gone entry. Footer and nothing-raised line as in Oxlint.
- In `src/cli/knip.command.ts`, add the `raise` command with the same `--report` option as `prune`, `--reason`, help that states the exits, and the spec's example. Use the shared `no-git` refusal, write step and empty `--reason` refusal. In `src/cli/knip.composition.ts`, wire it.
- Add `src/core/knip/raise.command.test.ts` (fake inputs) and `src/cli/knipRaise.test.ts` (end-to-end in fixture repositories, with reports built as the existing Knip CLI tests build them: `src/cli/testing/knipFixture.ts`, `knipCheckProject.ts`). Never run in holdline's own repository.
- Run `pnpm gen:usage-spec` and then `pnpm gen:reference`.
- No `as`, `!`, `any` or disable comment.

### Planned files to create

- `src/core/knip/raise.command.ts`
- `src/core/knip/raise.command.test.ts`
- `src/cli/knipRaise.test.ts`

### Planned files to edit

- `src/core/knip/index.ts`
- `src/cli/knip.command.ts`
- `src/cli/knip.composition.ts`
- `src/cli/knip.render.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/knip/answer.logic.ts`
- `src/core/knip/baseline.logic.ts`
- `src/core/knip/baseline.reader.ts`
- `src/core/knip/compare.logic.ts`
- `src/core/knip/findings.logic.ts`
- `src/cli/raise.command.ts`
- `src/cli/raise.render.ts`
- `src/cli/raise.render.test.ts`
- `src/cli/knip.render.test.ts`
- `src/cli/testing/knipFixture.ts`
- `src/cli/testing/knipCheckProject.ts`
- `src/cli/testing/knipReports.ts`
- `src/adapters/testing/fixtureRepository.ts`

### Boundary contracts

cli command → core use case: as for Oxlint, a decision (answer and text or none) from `raise(inputs)` over the reports, HEAD's baseline and the working copy. Core → contracts: a 0.2.0 `knip-answer` with `command: "raise"` and `raised.added` and `raised.gone` as `{ file, type, name }`.

### Test strategy

- the use case refuses, in order, the reports, a hint, HEAD's baseline, a modified working copy and an uncovered type, writing nothing — small · table · the refusal reason per row · in-phase · ac-report-refused
- reports adding src/b.ts exports runLegacy keep parseLegacy with plugin loader and add runLegacy with debt, exit 0 and list runLegacy as new — medium · smoke · the file's entries, exit 0 and the text rows · in-phase · ac-knip-raise
- a Knip report carrying a configuration hint is refused with config-hints and the baseline is unchanged — medium · smoke · exit 2, the reason and the file bytes · in-phase · ac-report-refused
- an entry no finding matches is kept and named in the warning and in raised.gone — medium · smoke · the file, the warning and the answer · in-phase · ac-gone
- with nothing past, knip raise exits 0, says nothing was raised, warns on the gone entry and leaves the file — medium · smoke · exit 0, the text and the file bytes · in-phase · ac-nothing
- an uncommitted reason edit is refused with baseline-modified, the file byte for byte as before — medium · smoke · exit 2, the reason and the file bytes · in-phase · ac-modified
- --reason with only spaces exits 64 for knip raise and leaves the file — medium · smoke · exit 64 and the file bytes · in-phase · ac-reason-empty
- knip raise --json prints one knip-answer at 0.2.0 with raised.from, reason, added and gone, read by the format's parse function — medium · smoke · parse[knip-answer] result at stamp 0.2.0 and the expected raised key · in-phase · ac-json

### Implementation order

1. The use case and its tests against fake inputs.
2. The renderer, the command and the composition.
3. The end-to-end tests.
4. `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Excluded scope

- `--commit`: phase-07.
- Any change to Knip's `check`, `prune` or `init`.
- The docs pages: phase-08.

### Verification

In a fixture repository, the spec's Knip scenario gives the spec's file and rows. The shared text and refusals are the ones Oxlint's raise prints.

### Expected handoff content

The exports of `src/core/knip/raise.command.ts`. Any change made to the shared `src/cli/raise.command.ts` or `src/cli/raise.render.ts`, with the reason. The refusal order as implemented. Any deviation from the planned files, with the reason.

### Commit subject

`feat(knip): holdline knip raise`

### Commit body

Add `holdline knip raise --report <file>... [--reason <text>] [--json]`. It starts from the knip-baseline.json committed at HEAD, adds every finding past it with init's reason or the one given, keeps every entry and reason, warns on entries no finding matches, and writes the file. It refuses as prune does (the reports, a configuration hint, an uncovered type), and refuses an uncommitted edit.

It uses the text and write step Oxlint's raise set, and answers a 0.2.0 knip-answer with command raise.

---

## phase-06 — holdline tsconfig raise {#phase-06-tsconfig-raise}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`holdline tsconfig raise [--project <path>] [--reason <text>] [--json]` accepts every compiler option of a listed configuration that is looser than its entries accept, as an entry of that configuration. Every other entry and the `configs` list stay unchanged. It refuses a configuration HEAD's baseline does not list, naming `holdline tsconfig init`, with the text and `raised` key the three tools share.

### Detailed instructions

- Read the handoffs of phase-03, phase-04 and phase-05 first, then src/core/tsconfig/prune.command.ts, init.command.ts, baseline.logic.ts, effective.logic.ts, config.reader.ts and answer.logic.ts, then src/cli/tsconfig.command.ts, tsconfig.composition.ts and tsconfig.render.ts.
- Create `src/core/tsconfig/raise.command.ts`, exporting `raise(inputs: RaiseInputs): Effect.Effect<Decision>`. `RaiseInputs extends ConfigInputs` with `reason: string | null`, `baselineAtHead` and the working copy reader. Refusals, in this order, each writing nothing: what `readConfig(inputs, "raise")` refuses (stdin, a configuration that does not match its `--project`, the pipe guard, the version); HEAD's baseline (`no-baseline` naming `holdline tsconfig init`, then what `readBaseline` refuses); HEAD's baseline not listing the project → `not-listed`, with `prune`'s message naming `holdline tsconfig init --project <path>`; the working copy (`baseline-modified` when its `configs` or its entries, keyed by config, option and reason, match neither HEAD's nor the raised baseline).
- Then the looser options of the project (`looserOptions(flags, running.at)` against the set) with no entry for the project become candidates `{ config: project, option, reason: addedReason(inputs.reason, []) }`. `withAdded` gives the entries, ordered by configuration then option. `configs` stays as HEAD holds it. `gone` is `staleEntries(own, looser, set)`, kept in the file. The answer is `answerWith({ tool: "tsconfig", command: "raise", config: project, typescript, newestSet?, looser: [], stale: [], unreasoned: [], baseline: sizeOf(own), raised: { from: { ref: "HEAD", commit }, reason: inputs.reason ?? "debt", added, gone } })`, where `added` and `gone` are `{ config, option }`. There is a write, through `writes`, only when something is added.
- Export `raise` and `RaiseInputs` from `src/core/tsconfig/index.ts`.
- In `src/cli/tsconfig.render.ts`, render a `raise` answer through `src/cli/raise.render.ts`. The header is `✓ raised tsconfig-baseline.json from HEAD (<short>): <config>, <N> added, with the reason \`<reason>\``. Rows are config and option, with `new` on an added row. The warning is `! no longer needed, kept: prune once the raise is committed`, with one row per gone entry. The unlisted refusal reads as spec §6: `✗ tsconfig.e2e.json is not listed in tsconfig-baseline.json at HEAD: list it once with \`holdline tsconfig init --project tsconfig.e2e.json\`.`
- In `src/cli/tsconfig.command.ts`, add the `raise` command with `--project` as `prune` has it, `--reason`, help that states the exits, and the spec's examples. Use the shared `no-git` refusal, write step and empty `--reason` refusal. In `src/cli/tsconfig.composition.ts`, wire it.
- Add `src/core/tsconfig/raise.command.test.ts` (fake inputs) and `src/cli/tsconfigRaise.test.ts` (end-to-end in fixture repositories, with piped configurations built as the existing tsconfig CLI tests build them: `src/cli/testing/tsconfigProject.ts`, `tsconfigPruneProject.ts`). Never run in holdline's own repository.
- Run `pnpm gen:usage-spec` and then `pnpm gen:reference`.
- No `as`, `!`, `any` or disable comment.

### Planned files to create

- `src/core/tsconfig/raise.command.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/cli/tsconfigRaise.test.ts`

### Planned files to edit

- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.render.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/answer.logic.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/effective.logic.ts`
- `src/cli/raise.command.ts`
- `src/cli/raise.render.ts`
- `src/cli/raise.render.test.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/testing/tsconfigPruneProject.ts`
- `src/adapters/testing/fixtureRepository.ts`

### Boundary contracts

cli command → core use case: a decision (answer, and `writes` or none) from `raise(inputs)` over the piped configuration, HEAD's baseline and the working copy. Core → contracts: a 0.2.0 `tsconfig-answer` with `command: "raise"`, and `raised.added` and `raised.gone` as `{ config, option }`.

### Test strategy

- the use case refuses, in order, the configuration, HEAD's baseline, an unlisted project and a modified working copy, writing nothing — small · table · the refusal reason per row · in-phase · ac-report-refused
- a piped tsconfig.json looser on one option adds that entry with debt, exits 0, and leaves configs and every tsconfig.test.json entry unchanged — medium · smoke · the file's configs and entries before and after, and exit 0 · in-phase · ac-tsconfig-raise
- raise --project tsconfig.e2e.json on a baseline not listing it exits 2, names holdline tsconfig init and leaves the file — medium · smoke · exit 2, the text and the file bytes · in-phase · ac-tsconfig-unlisted
- a configuration that does not match its --project is refused with prune's reason — medium · smoke · exit 2 and prune's reason for the same input · in-phase · ac-report-refused
- an entry no longer needed is kept and named in the warning and in raised.gone — medium · smoke · the file, the warning and the answer · in-phase · ac-gone
- with nothing looser, tsconfig raise exits 0, says nothing was raised, warns on the gone entry and leaves the file — medium · smoke · exit 0, the text and the file bytes · in-phase · ac-nothing
- tsconfig raise --json prints one tsconfig-answer at 0.2.0 with raised.from, reason, added and gone, read by the format's parse function — medium · smoke · parse[tsconfig-answer] result at stamp 0.2.0 and the expected raised key · in-phase · ac-json

### Implementation order

1. The use case and its tests against fake inputs.
2. The renderer, the command and the composition.
3. The end-to-end tests.
4. `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Excluded scope

- `--commit`: phase-07.
- Listing a new configuration: `init`'s.
- Any change to TypeScript's `check`, `prune` or `init`.
- The docs pages: phase-08.

### Verification

In a fixture repository, the spec's TypeScript scenarios give the spec's file, text and exits. The `configs` list is byte-identical before and after a raise.

### Expected handoff content

The exports of `src/core/tsconfig/raise.command.ts`. Any change to the shared raise helpers, with the reason. The refusal order as implemented. Any deviation from the planned files, with the reason.

### Commit subject

`feat(tsconfig): holdline tsconfig raise`

### Commit body

Add `holdline tsconfig raise [--project <path>] [--reason <text>] [--json]`. It starts from the tsconfig-baseline.json committed at HEAD, adds an entry for every option of the checked configuration that is looser than its entries accept, keeps every other entry and the configs list, warns on entries no longer needed, and writes the file. A configuration HEAD's baseline does not list is refused, naming holdline tsconfig init.

It uses the shared raise text and write step, and answers a 0.2.0 tsconfig-answer with command raise.

---

## phase-07 — --commit commits the raised baseline alone {#phase-07-raise-commit}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** holdline's first write through git: a new adapter, refusal states and an end-to-end commit path through hooks and signing, across the core, the command line and three compositions. That calls for a stronger model than the default.

`raise --commit`, for the three tools, makes one commit on the current branch whose only change is the raised baseline, through git as the repository configures it: hooks and signing included, no overriding option. Before writing, it refuses a detached HEAD, an operation in progress and a change already staged. When git refuses the commit, it leaves the raise written and unstaged with exit 1. It pushes, fetches and writes no other ref. The raise stays growth to `check --base` until the base holds it.

### Detailed instructions

- Read the handoffs of phase-03 to phase-06 first, then src/adapters/system/git.ts, src/core/baseline/inputs.reader.ts, src/cli/raise.command.ts, src/cli/raise.render.ts, and the three `raise.command.ts` use cases with their commands and compositions.
- In `src/core/baseline/inputs.reader.ts`, add the reader port type `CommitState`: `{ kind: "ready" } | { kind: "detached" } | { kind: "in-progress"; operation: "merge" | "rebase" | "cherry-pick" | "revert" } | { kind: "staged"; files: readonly string[] }`. Export it from `src/core/baseline/index.ts`. Also add the type of the commit's outcome, `{ ok: true; commit: string } | { ok: false; message: string }`, wherever the command line's inputs can name it without importing an adapter (core/baseline readers or a cli contract).
- Create `src/adapters/system/gitCommit.ts`, holdline's only git write. Its header says what it writes and what it never does: push, fetch, or write a ref but the current branch's through `git commit`. git is spawned with an argument list, no shell, and files after `--`. `commitState(cwd)` checks, in order: `git symbolic-ref --quiet HEAD` failing → `detached`; `git rev-parse --git-path <name>` for `MERGE_HEAD`, `rebase-merge`, `rebase-apply`, `CHERRY_PICK_HEAD` and `REVERT_HEAD`, the first that exists → `in-progress` with its operation; `git --no-optional-locks diff-index --cached --name-only -z HEAD --` listing anything → `staged` with the files; else `ready`. `commitFile(file, message, cwd)` runs `git add -- <file>`, then `git commit --quiet --file=-` with the message on stdin and no other option (no `--no-verify`, no signing flag, no `-c`, no `--author`). On success it returns the full hash of `HEAD`. On failure it runs `git reset --quiet -- <file>`, so the file stays written and unstaged, and returns git's first non-empty line of stderr.
- Each tool's use case (`src/core/{oxlint,knip,tsconfig}/raise.command.ts`) gains `commit: boolean` among its inputs, with `commitState: () => Effect.Effect<CommitState>`. When `commit` is true, after the working-copy check and before anything else, it refuses `detached` → `detached-head` (`--commit: HEAD is detached: check out a branch, then raise.`), `in-progress` → `operation-in-progress` (`--commit: a <operation> is in progress: finish or abort it, then raise.`), and `staged` → `staged-changes` (`--commit: changes are staged (<files>): commit or unstage them, then raise.`). The decision then says whether to commit: only when `--commit` was given, something was added or raised, and no directive names no rule.
- In each tool's `answer.logic.ts`, `answerWith` also makes `ok` false when `raised.notCommitted` is present, so a refused commit exits 1.
- In `src/cli/raise.command.ts`, after writing, when the decision says to commit, build the message with `raise.render.ts` and call the `commit` input. Then set `raised.committed` to the full hash, or `raised.notCommitted` to git's line, and recompute `ok` through the tool's `answerWith`, which the command passes in.
- In `src/cli/raise.render.ts`, add the commit message builder. The subject is `raise <file>: <N> added[, <M> raised]`, or for TypeScript `raise tsconfig-baseline.json: <config>, <N> added`. The body has the sections `Added, with the reason \`<reason>\`:`, `Raised:` (Oxlint) and `No longer found, kept:` (`No longer needed, kept:` for TypeScript), each followed by its rows, and an empty section is left out. Add the lines `✓ committed <short>: <subject>` and `✗ not committed: git: <line>. <file> is written; commit it alone.`. After a commit, the 'Not committed' footer is not printed.
- Each tool's command gains `--commit` (a boolean flag, described in help, with the exits: 0 written and committed, 1 git refused the commit with the baseline written, 2 refused with nothing written). Each composition wires `commitState: () => commitState(process.cwd())` and `commit: (message) => commitFile(BASELINE_FILE, message)`. Only compositions import the adapter.
- Add `src/adapters/system/gitCommit.test.ts`, in scratch repositories only, each with an isolated environment: `HOME` and `GIT_CONFIG_GLOBAL` in the temporary folder, `GIT_CONFIG_NOSYSTEM=1`, `PATH` inherited, and a local `user.name` and `user.email`. Follow `src/release/testing/scratchRelease.ts` for the environment, the refusing hooks and a throwaway SSH signing key (`gpg.format ssh`, `user.signingkey`, `gpg.ssh.allowedSignersFile`). Pass the environment to the adapter by spawning it in a child process, or by letting the adapter take an optional `env`, whichever keeps production code free of test-only branches. Set `core.hooksPath` locally to a folder the test writes the hooks in.
- Add `src/cli/raiseCommit.test.ts`: end-to-end tests with `runHoldline` and its `env` option, in scratch repositories with the same isolation. Never run git or holdline in holdline's own repository. For ac-red, point `refs/remotes/origin/main` at the commit before the raise (`pointOriginMainAt`), then run `holdline oxlint check --base origin/main` there.
- Run `pnpm gen:usage-spec` and then `pnpm gen:reference`.
- No `as`, `!`, `any` or disable comment. `src/adapters/system/git.ts` stays read-only, header included.

### Planned files to create

- `src/adapters/system/gitCommit.ts`
- `src/adapters/system/gitCommit.test.ts`
- `src/cli/raiseCommit.test.ts`

### Planned files to edit

- `src/core/baseline/inputs.reader.ts`
- `src/core/baseline/index.ts`
- `src/core/oxlint/raise.command.ts`
- `src/core/oxlint/raise.command.test.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/core/knip/raise.command.ts`
- `src/core/knip/raise.command.test.ts`
- `src/core/knip/answer.logic.ts`
- `src/core/tsconfig/raise.command.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/core/tsconfig/answer.logic.ts`
- `src/cli/raise.command.ts`
- `src/cli/raise.render.ts`
- `src/cli/raise.render.test.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/oxlint.composition.ts`
- `src/cli/knip.command.ts`
- `src/cli/knip.composition.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.composition.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/oxlint/index.ts`
- `src/core/knip/index.ts`
- `src/core/tsconfig/index.ts`
- `src/cli/oxlint.render.ts`
- `src/cli/knip.render.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/lines.contract.ts`
- `src/cli/oxlintRaise.test.ts`
- `src/cli/knipRaise.test.ts`
- `src/cli/tsconfigRaise.test.ts`
- `src/cli/testing/runHoldline.ts`
- `src/adapters/testing/fixtureRepository.ts`

### Boundary contracts

core use case → reader port: the use case needs to know, before writing, whether a commit could hold the baseline alone on a branch. `CommitState` provides it, read by `commitState` and changing nothing. cli command → adapter, through the composition: the command needs one commit of the baseline file with a message, and gets back the full hash, or git's first line of error with the file left unstaged. `commitFile(file, message)` provides it. Contract: the commit changes only that path and no ref but the current branch's.

### Test strategy

- commitState reads ready, detached, each operation in progress and staged files, in that order of precedence — medium · table · the expected CommitState per scratch repository state · in-phase · ac-commit-refused
- commitFile commits only the file through the repository's hooks and signing key, and moves no ref but the current branch — medium · example · git show --name-only, the hook's marker, git log %G? and for-each-ref before and after · in-phase · ac-commit
- a refusing pre-commit hook leaves the file written and unstaged, HEAD unmoved, and returns git's first line — medium · example · git diff --cached, git rev-parse HEAD and the returned message · in-phase · ac-commit-fails
- each use case refuses detached-head, operation-in-progress and staged-changes after the working-copy check under --commit, and commits only when something is raised and nothing is ruleless — small · table · the refusal reason or the commit flag per row · in-phase · ac-commit-refused
- oxlint raise --commit with a modified .oxlintrc.json and a marker-writing hook exits 0 and advances HEAD by one commit changing only oxlint-baseline.json, whose subject and body list the added, raised and gone rows — medium · smoke · git rev-list count, git show --name-only and the message, git status for .oxlintrc.json, the marker and the remote-tracking refs · in-phase · ac-commit
- under --json, raised.committed is the new commit's full hash — medium · smoke · git rev-parse HEAD · in-phase · ac-json
- a staged change, a detached HEAD and a merge in progress each exit 2 with a reason naming the cause, the file unchanged and HEAD unmoved — medium · smoke · exit 2, the reasons, the file bytes and git rev-parse HEAD · in-phase · ac-commit-refused
- a pre-commit hook that exits 1 makes raise --commit exit 1 with git's first line, the raise written, nothing staged and HEAD unmoved — medium · smoke · exit 1, stdout, the file, git diff --cached and git rev-parse HEAD · in-phase · ac-commit-fails
- raise --commit with nothing past, for each tool, exits 0, says nothing was raised, lists the gone entry and leaves HEAD unmoved — medium · smoke · exit 0, the text, the file and git rev-parse HEAD · in-phase · ac-nothing
- a ruleless directive under --commit exits 1, names the directive, writes the added entry and leaves HEAD unmoved — medium · smoke · exit 1, the text, the file and git rev-parse HEAD · in-phase · ac-ruleless
- raise then raise --commit on the uncommitted raised file is accepted and commits the same entries — medium · smoke · the committed file's entries equal the first run's · in-phase · ac-rerun
- after raise --commit adds one Oxlint entry, check --base origin/main at the commit before exits 1 listing it as grown new-entry — medium · smoke · exit 1 and the answer's grown item · in-phase · ac-red
- the commit message builder spells subject and body for each tool and drops empty sections — small · example · expected message text · in-phase

### Implementation order

1. The port types.
2. The adapter and its scratch-repository tests.
3. The use cases' `--commit` refusals and their tests.
4. `answerWith`'s `notCommitted` rule.
5. The message builder and the shared commit step.
6. The three commands' flags and compositions.
7. The end-to-end tests.
8. `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Excluded scope

- Pushing, fetching, opening a pull request, or any wiring that runs `raise` (a script, a CI step, a phax step).
- Any write through git in holdline's own repository, in tests or otherwise.
- The docs pages: phase-08.

### Verification

In a scratch repository with a pre-commit hook and a throwaway SSH signing key, `holdline oxlint raise --commit` produces one signed commit whose `git show --name-only` lists only `oxlint-baseline.json`. The hook's marker exists, and `git for-each-ref` shows only the current branch moved. `holdline oxlint check --base origin/main` then exits 1 on the raise.

### Expected handoff content

The exports of `src/adapters/system/gitCommit.ts` and the exact git argument lists it runs. The `CommitState` type and where the commit outcome type lives. The three refusal messages. The commit message format with one example per tool. How the tests isolate git from the maintainer's configuration. Any deviation from the planned files, with the reason.

### Commit subject

`feat(raise): --commit commits the raised baseline alone`

### Commit body

raise --commit, for oxlint, knip and tsconfig, stages the raised baseline and commits it alone through git as the repository configures it (author, hooks, signing), with a subject naming the file and counts and a body listing the added, raised and gone rows. Before writing, it refuses a detached HEAD, a merge, rebase, cherry-pick or revert in progress, and staged changes. When git refuses the commit, the baseline is left written and unstaged, raised.notCommitted carries git's first line, and the exit is 1.

The write lives in a new adapter, src/adapters/system/gitCommit.ts, so git.ts stays read-only. Nothing is pushed or fetched, and no ref but the current branch's moves. Tested only in scratch repositories with their own hooks and signing key.

---

## phase-08 — Raising a baseline in the docs {#phase-08-raise-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The docs tell the maintainer who has just turned a rule on how to raise each baseline. They cover the reason, the warning, `--commit`, the exits and the `--json` answer, and say that a raise stays red against the base until it lands there. The release notes and ROADMAP record the change.

### Detailed instructions

- Read spec §6 and §11, the run's arbitrations in the plan preamble, and the existing pages first. Write in the pages' own voice: short declarative sentences for the maintainer.
- `docs/against-the-base.md`, section 'Raising a baseline': this is the spec §11 page. Its reader is the maintainer who just turned a rule on and sees hundreds of findings past the baseline. Give the spec §11 example (`raise`, then `raise --commit`, then landing on the base). Say that `raise` starts from HEAD and refuses an uncommitted edit; that it adds and never lowers, and that gone entries are kept and warned, so `prune` once the raise is committed; that `--reason` names the added entries; that `--commit` commits the baseline alone through the repository's git and refuses a detached HEAD, an operation in progress or staged changes; and that `check --base` reports the raise as grown until the base holds it, with no marker or trailer that changes that.
- Answer q-formatter there as the operator decided it. Under the recommendation (commit-by-hand): where a formatter rewrites the baseline, as holdline's own repository's does, run `raise` without `--commit`, run the formatter on the file, then commit the file alone.
- `docs/oxlint.md`, `docs/knip.md`, `docs/tsconfig.md`: the 'Accept an exception' (or 'Accept a finding') section keeps the single hand-written entry for one exception and links to 'Raising a baseline' for many. Add `raise` to each page's commands, with the spec's §6 example for that tool. Update the exit code table to the spec's 'after' table. In the `--json` section, add `command: "raise"`, the `raised` key and the 0.2.0 stamp. Remove or correct the 'What holdline does not do' line 'It does not raise a baseline', which is now false. Say instead that it never raises one on its own, and never lets a raise pass `check --base`.
- `docs/formats.md`: the format table gives `check-answer`, `knip-answer` and `tsconfig-answer` stamp 0.2.0. Add a section 'What `raise` adds to the answers', with the `raised` key per answer (`from`, `reason`, `added`, `raised` for Oxlint, `gone`, `committed`, `notCommitted`), the four new refusal reasons, and that a 0.1.0 answer reads unchanged into 0.2.0. The baselines keep 0.1.0.
- `docs/releases/0.2.0.md`: under its title, add the user-visible changes: `holdline <tool> raise` with `--reason` and `--commit`, and the three answers at 0.2.0 with the `raised` key.
- `ROADMAP.md`: tick the `baseline-raise` item, naming the single pull request for the three tools as the departure from 'one tool per pull request', as `shrink-against-base` did.
- Change no generated file (`docs/cli/reference.md` is generated) and no file outside the list.

### Planned files to create

- (none)

### Planned files to edit

- `docs/against-the-base.md`
- `docs/oxlint.md`
- `docs/knip.md`
- `docs/tsconfig.md`
- `docs/formats.md`
- `docs/releases/0.2.0.md`
- `ROADMAP.md`

### Optional files that may be edited

- `README.md`
- `docs/get-started.md`
- `docs/why.md`

### Test strategy

- (none)

### Implementation order

1. docs/against-the-base.md, the page every other one links to.
2. The three tool pages.
3. docs/formats.md.
4. The release notes and ROADMAP.

### Excluded scope

- Any code, test or generated file.
- Any wiring, script or CI step that runs `raise`.

### Verification

Every command line and output shown in the pages matches what the commands print, as the end-to-end tests of phase-03, phase-05, phase-06 and phase-07 pin it. No page still says holdline does not raise a baseline. `pnpm format:check` accepts the pages.

### Expected handoff content

The sections added or changed in each page, how q-formatter's decision is worded, and any deviation from the planned files, with the reason.

### Commit subject

`docs: raise a baseline after turning a rule on`

### Commit body

docs/against-the-base.md gains 'Raising a baseline': raise, then raise --commit, then landing on the base, with the warning on entries gone and what to do when a formatter rewrites the file. The Oxlint, Knip and TypeScript pages link to it from 'Accept an exception', list raise and its exits, show the raised key at 0.2.0, and drop 'It does not raise a baseline'. docs/formats.md gives the three answers stamp 0.2.0 and describes the raised key.

The 0.2.0 release notes name the change, and the ROADMAP item is ticked, naming the one pull request for the three tools.
