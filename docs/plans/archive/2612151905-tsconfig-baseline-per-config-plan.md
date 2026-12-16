---
status: Completed
source-spec: docs/specs/2612151402-tsconfig-baseline-per-config.md
completes-spec: true
approved:
  date: 2026-12-16
  baseline: 6c2c5c6
---
# TSConfig baseline per config

Gives each TypeScript configuration that holdline holds its own baseline file, named after it: `tsconfig.json` → `tsconfig-baseline.json`, `tsconfig.test.json` → `tsconfig.test-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`. `init`, `check`, `prune` and `raise` each read and write only the named configuration's file, so chained prunes and raises keep every change. `tsconfig-baseline` takes the stamp 0.3.0 (`{ config, entries: [{ option, reason }] }`), and its released 0.1.0 shape stays frozen and is read. A 0.1.0 file listing only `tsconfig.json` is that configuration's file. Any other 0.1.0 `tsconfig-baseline.json` is a legacy baseline. Every command refuses one in the state it starts from (the working copy for `init` and `check`, HEAD for `prune` and `raise`), with the new reason `legacy-baseline` of `tsconfig-answer` 0.3.0, and names `holdline tsconfig split`. A legacy baseline is still read per configuration at a base. `holdline tsconfig split` rewrites a legacy baseline into one file per configuration, once, and prints the wiring to change and the commit that lands the split. The run ends by splitting holdline's own baseline.

The maintainer's pre-run lift. Before the run, one pull request of the maintainer's, restored after the merge:

- phax.json's global `*-baseline.json` protected path is replaced by `oxlint-baseline.json` and `knip-baseline.json`, so that phase-06 can write holdline's three TypeScript baseline files.
- `prune-tsconfig` runs without `protectedWrites`, and so without `runsFrom`, because during the run it writes files that do not exist yet.
- `wirings.test.ts`'s expectation of that step is adjusted to match.
- `src/contracts/frozen/**` is narrowed so that `src/contracts/frozen/tsconfig-baseline/` is writable for its unreleased 0.3.0 module only. Every released module (`*/v0.1.0.ts`, `*/v0.2.0.ts`) and every other format's folder stay protected. The open question q-answer-lift asks whether `src/contracts/frozen/tsconfig-answer/` is opened the same way.

The run edits neither `phax.json` nor `wirings.test.ts`. A phase that finds it needs any other protected path stops and says why in its handoff. `tsconfig.json` and `tsconfig.test.json` are unprotected today, and `prune-tsconfig`'s `runsFrom` holds only `tsconfig.site.json`, because of the lift for the paused `tsconfig-erasable-and-lib-check` run. No phase edits `tsconfig.json`, `tsconfig.test.json` or `tsconfig.site.json`.

Why the phases come in this order. holdline's gates run holdline from source over its own baseline. Until phase-06, that baseline is the legacy three-configuration `tsconfig-baseline.json`: in the working copy, at HEAD (the phase's base, which the `prune-tsconfig` before-gate step prunes from) and on `origin/main` (which the three `check --base origin/main` steps compare with) for the whole run. So:

- phase-01 changes both formats and no behaviour.
- phase-02 gives `init` and `check` their own files. `init` refuses a legacy working copy, which the gate never meets. Until phase-07, `check` reads a legacy working copy per configuration, so that the gate's three checks pass over holdline's legacy file.
- phase-03 stops for the maintainer's review of that pattern.
- phase-04 gives `raise` its own file. It refuses a legacy HEAD, which the gate never meets.
- phase-05 ships `holdline tsconfig split`.
- phase-06 gives `prune` its own file and runs `split` at holdline's root, in one phase. A per-configuration prune run by the gate over a legacy HEAD would otherwise either write the legacy file back, undoing the split, or split the file as a side effect, without the command. Only in phase-06 does `prune` read a legacy HEAD per configuration, so that the gate's prune writes the same three files as `split`.
- phase-07 replaces both transitional readings with the `legacy-baseline` refusal. By then, HEAD and the working copy hold the split, and `origin/main` is still read per configuration.
- phase-08 writes the docs.

Each phase says what its gate runs over.

The gate runs `knip --production --strict` against an empty knip baseline. So every export a phase adds must be reached from the command line in that phase, and every export a phase orphans is removed in that phase. Git stays read-only: every test that needs git runs in a scratch repository it creates (`src/adapters/testing/fixtureRepository.ts`, through the helpers of `src/cli/testing/tsconfigProject.ts`). A phase never stages, commits, pushes or tags, never runs the `git add` or `git commit` line that `split` prints in this repository, adds no dependency, and changes files with the Edit tool. It writes no `as`, `!`, `any` or silencing comment: a baseline file is decoded by the format, never trusted.

## Gate profile

`standard`

## Required commands

- `pnpm gen:json-schemas`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`
- `pnpm holdline tsconfig split`
- `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`

`pnpm gen:json-schemas`, `pnpm gen:usage-spec` and `pnpm gen:reference` are already granted in `security.agentCommands`. They regenerate `json/`, `holdline.usage.kdl` and `docs/cli/reference.md`, which the tests hold fresh, after a format or a command's help changes. phase-06 also runs the shipped `split` at holdline's root, then formats its three files as the prune step does. Those two commands are not granted today: see the open question q-grant-split.

## Required PHAX security configuration changes

This plan requires the following commands to be added to `security.agentCommands` in `phax.json` before running, for the run only (remove them with the restore after the merge):

- `pnpm holdline tsconfig split`
- `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`

Without this configuration the preflight check will fail before any agent spawns.

## Technical arbitrations

- A configuration's baseline is read through one function: its own file (`baselineFileFor(project)`). A file that names another configuration is refused `not-listed`. When the own file is missing and the root `tsconfig-baseline.json` is a legacy baseline, the configuration's slice of that legacy file is used: held when the file lists the configuration, not held otherwise. At a base, that slice is the shipped behaviour (§5.14). In the working copy for `check` (phase-02 to phase-06) and at HEAD for `prune` (phase-06), the slice is transitional, so that holdline's gate passes over its own legacy file. phase-07 replaces both with the `legacy-baseline` refusal. Loss accepted: for a few phases, `check` and `prune` read a legacy file where the spec says to refuse it. No release is cut between phases.
- Projection, not a second engine. A configuration's own file, or its legacy slice, is projected into the model that 0.2.0's comparisons already use: `{ configs: [config], entries: { config, option, reason }[] }`. A configuration that is not held projects to the empty baseline. `staleEntries`, `prunedBaseline`, `newConfigs` and the growth comparison run unchanged on the projection. The own file is written back as 0.3.0 `{ config, entries: { option, reason }[] }`, ordered by option. Loss accepted: the core keeps a `config` key on every entry internally, where the 0.3.0 file has none.
- A transitional 0.1.0 writer, `writeTsconfigBaselineV010`, comes in phase-01, so that `init`, `prune` and `raise` keep writing holdline's legacy file byte for byte while `holdline.write` writes 0.3.0. `init` stops using it in phase-02, `raise` in phase-04 and `prune` in phase-06. phase-06 then moves it to a test-only module, `src/contracts/testing/tsconfigBaselineV010.ts`, because knip --production --strict refuses an export that only tests reach, and the fixtures still need legacy files. Loss accepted: two writers for one format for five phases.
- Refusal reasons (the spec leaves them open). A configuration not held (its file missing) is refused `no-baseline`, naming the file and `holdline tsconfig init`. A file naming another configuration under `config` is refused `not-listed`, naming the file and both configurations. A legacy baseline is refused `legacy-baseline`, new in `tsconfig-answer` 0.3.0, naming `holdline tsconfig split`. An own file already present at `init` is refused `already-listed`, naming `holdline tsconfig prune`. The legacy refusal is decided on the `tsconfig-baseline.json` of the folder holdline runs in, whatever configuration `--project` names. It comes right after the refusals of `config.reader.ts` (stdin, the named configuration, the pipe guard, the version) and before every other baseline refusal.
- A 0.1.0 file is single, and read as `tsconfig.json`'s file, only when its `configs` is exactly `["tsconfig.json"]` and every entry names `tsconfig.json`. Every other 0.1.0 value is legacy, including `configs: []`. A file other than the root `tsconfig-baseline.json` that reads as a legacy value is refused `not-listed`, naming the file.
- The human lines name the file from the answer: `init` from `written.file`, and `prune` and `raise` from `baselineFileFor(answer.config)`. No shipped command writes any file but its configuration's own. `tsconfig-answer` 0.3.0 changes only by the `legacy-baseline` reason and the wording of `grownConfigs` and `grown`, which now cover the named configuration only. It gains no file key.
- A core write names its kind. `Decision.writes` items carry `kind: "baseline" | "config"`, so the composition writes a baseline through `writeBaseline` without comparing its name with a constant, which a configuration in a subfolder would defeat.
- `holdline tsconfig split` has no output contract and no `--json`. The command library declares `--json` and `--json-schema` on every command today. phase-05 adds a per-command opt-out to the library, for a command that declares no output, so that `--json` is an unknown option there (exit 64). Its refusals are declared errors that exit 2, on stderr. It checks every target before it writes anything, writes the files and then removes the legacy file, and lists `tsconfig-baseline.json` first in its `git add` and `git commit` lines, then the other files sorted.
- phase-06 changes `package.json`'s `tsconfig:prune` so that it formats the three files. `package.json` is not a protected path. The prune step's command in `phax.json`, its `protectedWrites` and `wirings.test.ts` are the maintainer's restore, after the merge.

## Arbitrated questions

### q-answer-lift — The spec settles that `tsconfig-answer` takes the stamp 0.3.0 for the legacy baseline's refusal reason. docs/formats.md and the history check then require a new module, `src/contracts/frozen/tsconfig-answer/v0.3.0.ts`. The maintainer's decided lift (q-frozen-lift: lift-one-folder) opens only `src/contracts/frozen/tsconfig-baseline/`, and keeps every other format's folder protected, `tsconfig-answer`'s included. How is that module written?

- lift-answer-folder — The pre-run lift also drops `src/contracts/frozen/tsconfig-answer/**` from the narrowed list. The released `tsconfig-answer/v0.1.0.ts` and `v0.2.0.ts` stay protected through the `*/v0.1.0.ts` and `*/v0.2.0.ts` patterns, and phase-01 writes the 0.3.0 module — abandons: The protection of a second unreleased folder. Every phase of the run can create or edit any unreleased file under `src/contracts/frozen/tsconfig-answer/`, which holds the answer shape the cut freezes forever. A phase could write a wrong or looser 0.3.0 answer shape, and only review would catch it, because the history check accepts any shape at the opened stamp.
- reuse-reason — No answer change: the legacy refusal takes an existing reason of 0.2.0's closed list (`baseline-unreadable`), and `tsconfig-answer` stays at 0.2.0 — abandons: The spec's settled point that `tsconfig-answer` takes 0.3.0 for a reason of its own. A `--json` reader can tell a legacy baseline from an unreadable one only by the message. The spec must be revised and approved again before this plan can follow it.

Recommendation: lift-answer-folder — The settled spec needs the module, and the lift that the maintainer already decided for `tsconfig-baseline` is the documented, history-checked route for a format change. The narrowed patterns keep both released answer modules protected, so only the opened version's new shape is writable. phase-01's instructions spell out that shape (the 0.2.0 shape plus one literal, and an identity upgrade), and the reviewer holds the phase to it.

Decision: lift-answer-folder — by operator (Rémy Loubradou), 2026-12-16
Why: The settled spec needs the module; the released answer modules stay protected. Advocate: The strongest case for reuse-reason: no second frozen folder is ever opened to the run and no new answer stamp is frozen at the cut, while the message alone already tells the reader to run `holdline tsconfig split`. Principles: P9, C1, E0. Reversibility: cheap. Revised: none. Phase: phase-01.

### q-grant-split — phase-06 must run the shipped `holdline tsconfig split` at holdline's root, then format the three files as the prune step does. Neither `pnpm holdline tsconfig split` nor that `pnpm exec oxfmt` command is in `security.agentCommands` or in the gate's steps. Are they granted to the run's sessions?

- grant-narrow — Grant exactly `pnpm holdline tsconfig split` and `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json` for the run, and remove both with the restore after the merge — abandons: A session that cannot run the code it writes outside the gate. `pnpm holdline` runs holdline from the source the session itself edits. Any phase's session (not only phase-06's) could change `src/cli/main.ts` and then run any code through the granted `split`. It can already run code it writes through the gate's `pnpm test`, so the reach widens little, but it widens. The oxfmt grant only formats three named files.
- hand-written — No grant: phase-06 writes the three files with the Edit tool, exactly as `split` would, and a test proves that `split`'s output over a copy of the legacy file equals them — abandons: The brief's proof on the real file: holdline's own split is not made by the shipped command. The handoff cannot show the command's real output at holdline's root, and the three files are typed by an agent, entry by entry. A test catches a dropped entry or reason only if the test itself is right.

Recommendation: grant-narrow — The brief asks for the split to run as the shipped command, with its full output in the handoff. That is the strongest evidence the migration works on the very file that motivated it. The added reach is small next to the gate's `pnpm test`, which already runs session-written code. The grant is narrow (one subcommand, one formatter call on three fixed files) and is removed at the restore.

Decision: grant-narrow — by operator (Rémy Loubradou), 2026-12-16
Why: holdline's own split is made by the shipped command, its real output in the handoff; both grants go with the restore. Advocate: The strongest case for hand-written: no session gains a new way to run code it has just edited outside the gate, and a test comparing `split`'s output with the hand-written files still proves they agree. Principles: C4, C1. Reversibility: cheap. Revised: none. Phase: phase-06.

## Decision log

- 2026-12-16 q-answer-lift decided lift-answer-folder — operator (Rémy Loubradou)
- 2026-12-16 q-grant-split decided grant-narrow — operator (Rémy Loubradou)

---

## phase-01 — tsconfig-baseline and tsconfig-answer at 0.3.0, every command unchanged {#phase-01-formats}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Above the default effort: the phase changes two formats' frozen history at once, adds a writer for a released stamp that must match 0.2.0 byte for byte, and must keep every tsconfig suite and holdline's own legacy gates unchanged.

`tsconfig-baseline` takes the stamp 0.3.0: one configuration, named under `config`, with entries keyed by `option`. Its released 0.1.0 shape stays frozen and is read, upgraded. `tsconfig-answer` takes the stamp 0.3.0 for the new refusal reason `legacy-baseline`. Every tsconfig command keeps holdline 0.2.0's behaviour byte for byte: it still reads and writes `tsconfig-baseline.json` only, and writes it at the 0.1.0 stamp through a transitional writer. This is the base the per-configuration phases build on.

### Detailed instructions

- First check that `src/contracts/frozen/tsconfig-baseline/` and `src/contracts/frozen/tsconfig-answer/` can be written (the maintainer's pre-run lift, and q-answer-lift's verdict). If either cannot, stop: say so in the handoff and do not work around it. Never edit a released module (`src/contracts/frozen/*/v0.1.0.ts`, `src/contracts/frozen/*/v0.2.0.ts`), `history.lock.json`, `release.test.ts`, `src/contracts/history*.test.ts`, `src/contracts/testing/history.ts` or `src/contracts/testing/fixtureModules.ts`.
- Before switching the definition, write a test in `src/contracts/tsconfigFormats.test.ts` that holds, as a literal, the text `holdline.write("tsconfig-baseline", …)` writes today for a value of two configurations and three entries. Run it on the unchanged code so it passes. Later in this phase, it becomes the oracle of the 0.1.0 writer.
- Create `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts` on the pattern of `src/contracts/frozen/tsconfig-answer/v0.2.0.ts`. It imports only `effect` and `import type { TsconfigBaselineV010 } from "./v0.1.0.js"`, and its header comment follows the other frozen modules. It exports `TsconfigBaselineV030 = Schema.Struct({ config: Schema.String, entries: Schema.Array(Schema.Struct({ option: Schema.String, reason: Schema.String })) })`. Document `config` as the configuration's path from the folder holdline runs in, with `/` between folders and no leading `./`. It also exports `upgrade(value: typeof TsconfigBaselineV010.Type)`. When `value.configs` is exactly `["tsconfig.json"]` and every entry's `config` is `tsconfig.json`, `upgrade` returns `{ config: "tsconfig.json", entries: value.entries.map(({ option, reason }) => ({ option, reason })) }`. Otherwise it returns `value` whole, `{ configs, entries }` (the maintainer's keep-whole decision). Export the upgraded type, the union of those two shapes, which a reader tells apart by `config` or `configs`.
- Edit `src/contracts/tsconfigBaseline.ts` on the pattern of `src/contracts/tsconfigAnswer.ts`:
    - Set the stamp to `0.3.0` and take the shape from the new module.
    - Export `tsconfigBaselineV010: FrozenDefinition<typeof TsconfigBaselineV010, …the upgraded union…>`, with stamp `0.1.0` and the new module's `upgrade`.
    - Set the `$comment` to `Written by holdline: the compiler options this configuration keeps looser than the strictest, each with its reason. Turn an option on and run \`holdline tsconfig prune\` to remove its entry; only the maintainer adds one, by hand, with its reason.`
    - Export the 0.3.0 body type (`TsconfigBaselineFile`) and the upgraded union type for the core.
    - Rewrite the header comment.

  In `src/contracts/holdline.ts`, register `kit.written({ ...tsconfigBaseline, frozen: [kit.frozen(tsconfigBaselineV010)] })`.
- Also in `src/contracts/tsconfigBaseline.ts`, export the transitional `writeTsconfigBaselineV010(value: typeof TsconfigBaselineV010.Type): string`. It writes the 0.1.0 shape with:
    - `$schema` set to the 0.1.0 stamp URL, `https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-baseline.schema.json`;
    - `$comment` set to the 0.1.0 text verbatim, `Written by holdline: the compiler options this repository keeps looser than the strictest, …` (copy it from the file before you change it);
    - the key order and serialisation of `holdline.write`. Reuse the serialiser of `src/contracts/formats.ts`, exporting it if needed, rather than copying it.

  It encodes with the frozen shape, so its output is validated. The literal captured in the first step must equal its output. Its header comment says that it exists only while a command still writes a 0.1.0 file, and that phase-06 moves it to the tests.
- Create `src/contracts/frozen/tsconfig-answer/v0.3.0.ts` by copying `v0.2.0.ts`'s shape (imports only `effect` and `import type { TsconfigAnswerV020 } from "./v0.2.0.js"`), with three changes:
    - Add `legacy-baseline` to the refusal reasons, documented as a `tsconfig-baseline.json` that holds several configurations, as holdline 0.2.0 wrote it.
    - Reword the docs of `grownConfigs` (the named configuration, when the base does not hold its baseline file) and of `grown` (the named configuration's entries only).
    - Export `upgrade` from 0.2.0, the identity: every 0.2.0 answer is a 0.3.0 one.

  In `src/contracts/tsconfigAnswer.ts`, set the stamp to `0.3.0` and take the shape from the new module. Export frozen definitions for 0.1.0 (upgrade: the v0.2.0 module's upgrade, then the v0.3.0 module's) and for 0.2.0, both reading into the current shape. Register both in `src/contracts/holdline.ts`. If the history check's message names another structure, follow the check, never edit it.
- Where TypeScript requires every refusal reason to be handled (an exhaustive switch, a record keyed by reason, in `src/cli/tsconfig.render.ts`, `src/cli/tsconfig.command.ts` or `src/core/tsconfig/answer.logic.ts`), add `legacy-baseline` with exit 2, like every other refusal. Nothing produces it yet.
- Run `pnpm gen:json-schemas` to regenerate `json/tsconfig-baseline.schema.json` and `json/tsconfig-answer.schema.json`. Never edit `json/` by hand.
- Core, with no change of behaviour. In `src/core/tsconfig/baseline.logic.ts`, `readBaseline` keeps returning the model `TsconfigBaseline { configs, entries }`. A 0.3.0 value, or an upgraded single value, `{ config, entries }`, becomes `{ configs: [config], entries: each with config }`. An upgraded legacy value `{ configs, entries }` is taken as is. The duplicate-entries refusal and the ordering are unchanged. `init.command.ts`, `prune.command.ts` and `raise.command.ts` write `writeTsconfigBaselineV010(model)` in place of `holdline.write("tsconfig-baseline", model)`, so every file they write stays byte-identical to 0.2.0's. Keep `BASELINE_FILE` and every message as they are.
- Test fixtures:
    - In `src/cli/testing/tsconfigProject.ts`, `baselineOf(configs, entries)` writes through `writeTsconfigBaselineV010`, so every existing CLI suite keeps exercising 0.2.0 files.
    - Do the same wherever a test writes `holdline.write("tsconfig-baseline", { configs, … })`: the core tests, `src/cli/testing/tsconfigRaiseProject.ts`, `src/cli/testing/tsconfigPruneProject.ts` and `src/contracts/tsconfigFormats.test.ts`, whose 0.1.0 tests become frozen-read tests.
    - In `src/contracts/oxlintFormats.test.ts` and `src/contracts/door.test.ts`, the `tsconfig-baseline` and `tsconfig-answer` descriptors take the stamp 0.3.0.
    - If the release tests under `src/release/testing/` expect a current stamp of 0.1.0 or 0.2.0 for these formats, move them to 0.3.0.

  Do not change any expectation of the existing tsconfig CLI suites: they are the regression net of this phase.
- Add the format tests named in the test strategy to `src/contracts/tsconfigFormats.test.ts`. Follow the generators and fixed seeds of `src/contracts/formats.property.test.ts` and `src/contracts/testing/fixtureFormats.ts`.
- What this phase's gate runs over: holdline's legacy three-configuration `tsconfig-baseline.json`, in the working copy, at HEAD and on `origin/main`. The `prune-tsconfig` step reads it through the new parse (upgraded whole) and writes it back at 0.1.0 through `writeTsconfigBaselineV010`. The three checks read it as before. Nothing it prints or writes may change.

### Planned files to create

- `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts`
- `src/contracts/frozen/tsconfig-answer/v0.3.0.ts`

### Planned files to edit

- `src/contracts/tsconfigBaseline.ts`
- `src/contracts/tsconfigAnswer.ts`
- `src/contracts/holdline.ts`
- `src/contracts/tsconfigFormats.test.ts`
- `src/contracts/oxlintFormats.test.ts`
- `json/tsconfig-baseline.schema.json`
- `json/tsconfig-answer.schema.json`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/init.command.ts`
- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/raise.command.ts`
- `src/cli/testing/tsconfigProject.ts`

### Optional files that may be edited

- `src/contracts/door.test.ts`
- `src/contracts/index.ts`
- `src/contracts/formats.ts`
- `src/contracts/testing/fixtureFormats.ts`
- `src/contracts/formats.property.test.ts`
- `src/contracts/jsonSchemas.test.ts`
- `src/core/tsconfig/answer.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/init.command.test.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/cli/testing/tsconfigRaiseProject.ts`
- `src/cli/testing/tsconfigPruneProject.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `src/release/testing/freezing.test.ts`
- `src/release/testing/scratchRelease.ts`
- `src/release/testing/rehearsal.test.ts`
- `src/release/testing/readiness.test.ts`

### Boundary contracts

Producer: src/contracts (the formats). Consumer: src/core/tsconfig and the `@lbdremy/holdline/schemas` readers. `holdline.parse["tsconfig-baseline"]` answers either the 0.3.0 value `{ config, entries: { option, reason }[] }` (`upgradedFrom: null`), or, for a 0.1.0 file, the upgraded union. The union is the single form `{ config: "tsconfig.json", entries }`, or the legacy form `{ configs, entries: { config, option, reason }[] }` kept whole. `writeTsconfigBaselineV010` is the only way to write the 0.1.0 shape. `holdline.parse["tsconfig-answer"]` reads 0.1.0, 0.2.0 and 0.3.0 into the 0.3.0 shape, which adds only the `legacy-baseline` reason.

### Test strategy

- a 0.3.0 tsconfig-baseline value round-trips through write and parse unchanged, with the 0.3.0 stamp URL first and the new $comment second — small · property · parse(write(v)) equals v, on a fixed seed · in-phase
- a 0.1.0 file listing only tsconfig.json is read as tsconfig.json's value with upgradedFrom 0.1.0, every option and reason kept — small · example · the expected upgraded value · in-phase · ac-legacy-single
- every other 0.1.0 file (several configurations, configs empty, an entry of another configuration) is returned whole by the upgrade — small · table · the 0.1.0 value unchanged · in-phase
- writeTsconfigBaselineV010 writes the bytes holdline 0.2.0 wrote for the same value — small · example · the text captured from holdline.write before the switch · in-phase
- a 0.1.0 and a 0.2.0 tsconfig-answer read into the 0.3.0 shape unchanged, and a legacy-baseline refusal round-trips at 0.3.0 — small · example · the expected upgraded and parsed answers · in-phase
- the existing tsconfig CLI and core suites pass with unchanged expectations over 0.1.0 fixtures — medium · example · the suites' existing expectations · in-phase

### Implementation order

1. Capture the 0.2.0-written text as a literal test, passing on the unchanged code.
2. Create the two v0.3.0 modules.
3. Switch the definitions in tsconfigBaseline.ts, tsconfigAnswer.ts and holdline.ts, and add writeTsconfigBaselineV010.
4. Run pnpm gen:json-schemas.
5. Adapt readBaseline and the three writers in the core, and any exhaustive handling of refusal reasons.
6. Switch the test fixtures to the 0.1.0 writer and add the format tests.

### Excluded scope

- Any per-configuration file, file naming or routing (phase-02, phase-04, phase-06).
- Producing the `legacy-baseline` refusal (phase-02 onwards).
- `holdline tsconfig split` (phase-05).
- Any change to a command's messages, help texts or written files.
- phax.json, package.json, `wirings.test.ts`, `history.lock.json`, any released frozen module, any `*-baseline.json`, the tsconfigs.

### Verification

The existing tsconfig suites pass with unchanged expectations. `json/tsconfig-baseline.schema.json` and `json/tsconfig-answer.schema.json` are the regenerated 0.3.0 schemas, and `src/contracts/jsonSchemas.test.ts` holds them fresh. The history check accepts both v0.3.0 modules as the opened version's. `git diff` shows no change to `tsconfig-baseline.json` after the gate's prune step.

### Expected handoff content

- The exact exports of `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts` (the shape, `upgrade` and the union type's name) and of `src/contracts/frozen/tsconfig-answer/v0.3.0.ts`.
- The exports of `src/contracts/tsconfigBaseline.ts` (`tsconfigBaselineV010`, `writeTsconfigBaselineV010`, the body and upgraded types) and of `src/contracts/tsconfigAnswer.ts`.
- How `readBaseline` in `src/core/tsconfig/baseline.logic.ts` maps each parse result.
- Where `legacy-baseline` had to be added to an exhaustive handling.
- What `baselineOf` and the other fixture helpers now write.
- Every file touched outside the planned lists, with the reason.
- If a frozen folder could not be written, say so and stop.

### Commit subject

`feat(tsconfig): define tsconfig-baseline and tsconfig-answer 0.3.0`

### Commit body

tsconfig-baseline takes the opened version's stamp, 0.3.0: one configuration named under `config`, entries keyed by `option`. Its upgrade from 0.1.0 reads a file listing only tsconfig.json as that configuration's value, and keeps any other 0.1.0 file whole. tsconfig-answer takes 0.3.0 for the refusal reason `legacy-baseline`, and reads 0.1.0 and 0.2.0 unchanged.

The commands keep holdline 0.2.0's behaviour byte for byte. The core reads both stamps into its existing model, and writes tsconfig-baseline.json at the 0.1.0 stamp through the transitional writeTsconfigBaselineV010. JSON Schemas regenerated.

---

## phase-02 — init and check in each configuration's own file {#phase-02-init-check}

**Recommended model:** claude-opus-5-5
**Recommended effort:** medium
**Assignment reason:** A stronger model: the phase designs the per-configuration read (naming, slicing a legacy file, refusals, file-parametrised ports) across core, composition and render. No code shows it yet, and phase-04, phase-05, phase-06 and phase-07 reuse it.

`holdline tsconfig init` and `check` hold each configuration in its own baseline file, named after it. `init` writes the named configuration's file at 0.3.0 and no other file. It refuses a configuration already held, and a working copy whose `tsconfig-baseline.json` is a legacy baseline. `check` refuses a configuration that is not held, or whose file names another configuration, and judges growth on that file alone. A configuration new since the base counts as growth, and a legacy base is read per configuration.

### Detailed instructions

- Create `src/core/tsconfig/configBaseline.logic.ts`, pure logic with no IO:
    - `baselineFileFor(project: string): string`. Take the project path with `./` and repeated `/` removed and `\` never accepted. Replace its final `.json` with `-baseline.json`, or append `-baseline.json` when it does not end in `.json`. So `tsconfig.json` → `tsconfig-baseline.json`, `./tsconfig.site.json` → `tsconfig.site-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`, `tsconfig` → `tsconfig-baseline.json`. Reuse the normalisation `--project` already gets, if the command line has one.
    - `LEGACY_FILE = "tsconfig-baseline.json"`.
    - A classification of a parsed `tsconfig-baseline` text, read through `holdline.parse` with the existing `baseline-unreadable` and `duplicate-entries` refusals: `own { config, entries }` (a 0.3.0 value, or an upgraded single 0.1.0 value), or `legacy { configs, entries }` (an upgraded value kept whole). `duplicate-entries` applies to two entries of one option in an own file too. Reuse or extend `readBaseline` of `baseline.logic.ts`.
    - `isLegacy(rootText: string | null): boolean`, for the root `tsconfig-baseline.json`. An unreadable root file is not legacy; whoever reads it as its own file refuses it.
    - The per-configuration read. Given the project and the texts of its own file and of the root `tsconfig-baseline.json` in one state (a commit, or the working copy), it answers `held` with the projection `{ configs: [project], entries: each with config: project }`, `not-held`, or a refusal:
      - The own file is present: it must classify as `own`. If its `config` is not the project, refuse `not-listed` with a message that names the file and both configurations, for example `tsconfig.test-baseline.json names tsconfig.json, not tsconfig.test.json: each configuration's baseline file names its own configuration`. A legacy value in a file other than the root is refused `not-listed` the same way.
      - The own file is the root file and it is legacy: answer the slice. So does a missing own file beside a legacy root: the slice is the root's entries for the project, `held` when the root lists the project and `not-held` otherwise.
      - Otherwise: `not-held`.
    - A header comment saying that reading a legacy root as a slice is the shipped behaviour at a base, and transitional elsewhere until phase-07.
- Ports:
    - In `src/core/tsconfig/check.query.ts` and `src/core/tsconfig/init.command.ts`, read the working copy's baseline by file, `baselineText: (file: string) => Effect<string | null>`, and the base by ref and file, `baselineAtBase: (ref: string, file: string) => Effect<BaselineAtBase>`.
    - In `src/cli/tsconfig.composition.ts`, give them through `readBaseline(file)` and `baselineAt(ref, file)`.
    - `raise` shares `workingFor`. If its port's type changes, make `raise.command.ts` call it with `BASELINE_FILE`, which keeps its behaviour; `prune` and `raise` move to their own files in later phases.
    - `Decision.writes` items in `src/core/tsconfig/config.reader.ts` gain `kind: "baseline" | "config"`. The composition's `writeFile` dispatches on `kind` (`writeBaseline` or `writeConfigFile`) instead of comparing with `BASELINE_FILE`. Give the writes of `prune.command.ts` and `raise.command.ts` `kind: "baseline"`. A baseline in a subfolder is written at `packages/a/tsconfig-baseline.json` through `writeBaseline`, which joins the folder holdline runs in.
- `init`, starting from the working copy, after the refusals of `config.reader.ts`:
    - The root `tsconfig-baseline.json` is legacy: refuse `legacy-baseline` and write nothing, with the message `tsconfig-baseline.json holds several configurations, as holdline 0.2.0 wrote it: split it once with \`holdline tsconfig split\`, then commit the split.`
    - The own file exists: refuse `not-listed` if it names another configuration. Otherwise refuse `already-listed`, with a message that names the file and `holdline tsconfig prune`, for example `tsconfig.test-baseline.json already holds tsconfig.test.json; \`init\` runs once per configuration. Run \`holdline tsconfig prune\` to lower it.`
    - Otherwise: add the configuration's options as today, then write the own file with `holdline.write("tsconfig-baseline", { config: project, entries })`, one `debt` entry per accepted option, ordered by option, and nothing else. The answer's `written.file` is the own file.

  Remove whatever this leaves unused (the legacy writer's call in init, `withConfig` if no one calls it), because knip --production --strict refuses unused exports.
- `check`, starting from the working copy, after the refusals of `config.reader.ts`:
    - Read the configuration through the per-configuration read. A legacy working copy is read as its slice, transitionally, until phase-07.
    - `not-held` is refused `no-baseline`: `no <file> to compare <project> with: list it once with \`holdline tsconfig init\` (<pipe>).`
    - Otherwise, judge the configuration against the projection, as today.
    - The base is read through the same function, from the root file and the own file at the ref: `held` gives the projection, and `not-held` gives the empty baseline. The `not-listed` refusal and an unreadable file are refused naming the file at the base. A base that names no commit is refused as today.
    - So a configuration the base does not hold reports `grownConfigs: [project]` and every entry `new-entry` (§5.9), and another configuration's file never enters the comparison (§5.10).
- In `src/cli/tsconfig.render.ts`, `init`'s line names `written.file`. Check's growth rows show the configuration as `new configuration` and its entries as `new`, as today's rows for a newly listed configuration do. Keep every other line.
- Update the help texts and flag descriptions of `check` and `init` in `src/cli/tsconfig.command.ts`, and the `--project` description and the group summary where they name `tsconfig-baseline.json`:
    - each configuration has its own baseline file, named after it (`tsconfig.test.json` → `tsconfig.test-baseline.json`);
    - growth is judged on that file alone;
    - a configuration whose file the base lacks is newly listed;
    - `init` refuses a `tsconfig-baseline.json` listing several configurations and names `holdline tsconfig split`.

  Leave the help of `prune` and `raise` to their phases. Then run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Test fixtures in `src/cli/testing/tsconfigProject.ts`:
    - `ownBaselineOf(config, entries)`, which writes a configuration's 0.3.0 file through `holdline.write`;
    - a way to build a split project with several configurations, each with its own file and resolved configuration, a subfolder configuration included;
    - `heldBytes` taking the list of files to snapshot.

  `baselineOf` stays the 0.1.0 writer for legacy and single files.
- Existing suites. Tests of `init` that start from a legacy file listing several configurations now expect the `legacy-baseline` refusal, or start from own files; adapt them. Tests of `check` over such a file still pass through the slice, but tests that asserted whole-file growth (whichever configuration is piped) now assert per-configuration growth; adapt them to §5.10. Change no other expectation.
- Create `src/core/tsconfig/configBaseline.logic.test.ts` and `src/cli/tsconfigPerConfig.test.ts`, end to end through the CLI over scratch git repositories, for the lines of the test strategy. For `origin/main`, use the fixture repository's way of naming a base, as `src/cli/tsconfigGrowth.test.ts` does.
- Export from `src/core/tsconfig/index.ts` only what the composition, the render or the command uses.
- What this phase's gate runs over: holdline's legacy `tsconfig-baseline.json`. The three `check --base origin/main` steps read it through the transitional slice in the working copy, and `origin/main`'s per configuration: each configuration is judged against its own slice, and nothing has grown. The `prune-tsconfig` step is phase-01's code, unchanged. `init` is not run by the gate.

### Planned files to create

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/configBaseline.logic.test.ts`
- `src/cli/tsconfigPerConfig.test.ts`

### Planned files to edit

- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/core/tsconfig/init.command.ts`
- `src/core/tsconfig/init.command.test.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/tsconfigInit.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/raise.command.ts`
- `src/core/tsconfig/refuse.query.ts`
- `src/adapters/system/baselineFile.ts`
- `src/cli/tsconfigCheck.test.ts`
- `src/cli/tsconfigGrowth.test.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `src/cli/baseReadOnly.test.ts`
- `src/cli/baseRequired.test.ts`
- `src/cli/baseWithoutGit.test.ts`
- `src/cli/main.test.ts`

### Boundary contracts

Command line → core: the composition gives `check` and `init` the working copy's baseline text by file, and the committed baseline by ref and file. The core decides which files to read (`baselineFileFor(project)` and `tsconfig-baseline.json`). It returns `Decision { answer, writes: { file, kind, text }[] }`. Core → contracts: reads through `holdline.parse["tsconfig-baseline"]`, and writes own files with `holdline.write` at 0.3.0. Answer: `tsconfig-answer` 0.3.0, where `grownConfigs` holds at most the named configuration and `grown` only its entries.

### Test strategy

- baselineFileFor derives every file of the spec's terminology, a ./-prefixed project and a path without .json — small · table · the spec §4 and §6 mapping · in-phase
- the per-configuration read answers held, not-held or a refusal for every combination of own, single 0.1.0, legacy root, missing and unreadable files — small · table · the read table of the Technical arbitrations · in-phase
- init of ./tsconfig.test.json and of packages/a/tsconfig.json each writes its own 0.3.0 file naming its configuration, and tsconfig-baseline.json is unchanged — medium · example · the written files' parsed values and tsconfig-baseline.json's bytes · in-phase · ac-init-names
- init of a configuration already held exits 2 already-listed naming holdline tsconfig prune and changes no file — medium · example · exit, refusal reason and every file's bytes · in-phase · ac-init-once
- init over a legacy tsconfig-baseline.json, with and without --json, exits 2 legacy-baseline naming holdline tsconfig split, and creates no file — medium · example · exit, refusal reason, message and every file's bytes · in-phase · ac-legacy-refused
- a tsconfig.test-baseline.json copied from tsconfig-baseline.json is refused for tsconfig.test.json, naming the file and both configurations, and nothing is written — medium · example · exit 2 and the names in the message · in-phase · ac-foreign-file
- check of a configuration with no file in a split project exits 2 naming tsconfig.e2e-baseline.json and holdline tsconfig init — medium · example · exit and the refusal message · in-phase · ac-not-held
- a configuration whose file origin/main lacks is reported as new configuration with every entry new, in human and --json output, exit 1 — medium · example · the human rows, and grownConfigs and grown of the answer · in-phase · ac-new-config
- growth in tsconfig.test-baseline.json fails only tsconfig.test.json's check, tsconfig.json's passing with nothing grown — medium · example · both exits and their lines · in-phase · ac-growth-own
- check of tsconfig.json over a 0.1.0 file listing only tsconfig.json reports its stale entry, unrefused — medium · example · the no longer needed rows and the answer · in-phase · ac-legacy-single
- check in a split project against a legacy origin/main judges the named configuration's slice of the base only — medium · example · nothing grown for an unchanged slice, new for an added entry · in-phase · ac-split

### Implementation order

1. configBaseline.logic.ts and its table tests.
2. The ports by file and the write kind in config.reader.ts.
3. init, then check and its base read.
4. The composition, the render, then the help texts, usage spec and reference.
5. The adapted suites, then src/cli/tsconfigPerConfig.test.ts.

### Excluded scope

- `prune` and `raise` on their own files, and their human lines (phase-04, phase-06).
- `check`'s refusal of a legacy working copy (phase-07).
- `holdline tsconfig split` (phase-05).
- The docs pages (phase-08), except the generated `docs/cli/reference.md`.
- holdline's own baseline files, phax.json, package.json, `wirings.test.ts`, the tsconfigs.

### Verification

`src/cli/tsconfigPerConfig.test.ts` runs init and check through the CLI in scratch git repositories, a configuration in a subfolder included. The adapted suites pass. `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated and match the help, as `src/cli/main.test.ts` checks. Over holdline's own legacy file, the three checks print `nothing grown since origin/main`.

### Expected handoff content

- The exports of `src/core/tsconfig/configBaseline.logic.ts` (`baselineFileFor`, `LEGACY_FILE`, `isLegacy`, the classification and the per-configuration read with its result type), with their signatures.
- The port signatures of `CheckInputs` and `InitInputs`, and `kind` on `Decision.writes`.
- The exact refusal reason and message for each case: not held, foreign file, legacy at init, already held.
- The fixture helpers added to `src/cli/testing/tsconfigProject.ts`.
- The existing tests whose expectations changed, and why.
- What phase-04 (raise) and phase-06 (prune) must still change.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): hold init and check in each configuration's own baseline file`

### Commit body

Each configuration's exceptions live in its own baseline file, named after it: tsconfig.test.json's in tsconfig.test-baseline.json, packages/a/tsconfig.json's in packages/a/tsconfig-baseline.json. init writes only the named configuration's file, at 0.3.0. It refuses a configuration already held, and a tsconfig-baseline.json listing several configurations, naming holdline tsconfig split.

check refuses a configuration not held, or a file naming another configuration, and judges growth on the configuration's own file. A configuration new since the base counts as growth, and a legacy base is read per configuration. Until the refusal lands, a legacy working copy is read per configuration too. Usage spec and CLI reference regenerated.

---

## phase-03 — Review the per-configuration pattern {#phase-03-review}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium
**Mode:** interactive

The run stops so that the maintainer can review how phase-02 holds a configuration in its own file, and correct the pattern before phase-04 repeats it for `raise`, phase-05 reuses it for `split`, phase-06 for `prune` and phase-07 for the refusals.

### Detailed instructions

- Review `src/core/tsconfig/configBaseline.logic.ts`: the naming rule `baselineFileFor`, the classification of a parsed file (own, single 0.1.0, legacy), the per-configuration read, and its slice of a legacy root. The slice is shipped at a base, and transitional in the working copy until phase-07.
- Review the refusals: their order, reason and message for a configuration not held (`no-baseline`), a file naming another configuration (`not-listed`), a legacy baseline (`legacy-baseline`, at `init` so far) and `already-listed`. phase-04 and phase-06 repeat them at HEAD and at the base, and phase-07 extends `legacy-baseline` to `check` and `prune`.
- Review the ports by file in `check.query.ts` and `init.command.ts`, `kind` on `Decision.writes`, and the composition in `src/cli/tsconfig.composition.ts`. phase-04 and phase-06 give `raise` and `prune` the same shape.
- Review the end-to-end test style of `src/cli/tsconfigPerConfig.test.ts` and the fixture helpers in `src/cli/testing/tsconfigProject.ts`. phase-04's raise chain, phase-05's split tests and phase-06's prune chains reuse them.

### Planned files to create

- (none)

### Planned files to edit

- (none)

### Optional files that may be edited

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/configBaseline.logic.test.ts`
- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/core/tsconfig/init.command.ts`
- `src/core/tsconfig/init.command.test.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/tsconfigPerConfig.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Test strategy

- (none)

### Implementation order

1. Read configBaseline.logic.ts, then check.query.ts and init.command.ts, then the composition, the render and the tests.

### Excluded scope

- Any new behaviour: raise, split, prune and the refusals of check and prune belong to later phases.

### Verification

The person's corrections, if any, pass the gate when the run resumes. The read table and the refusals match the plan's Technical arbitrations, or the handoff records where the maintainer changed them.

### Expected handoff content

- What the maintainer changed in the pattern (naming, read, refusals, ports, test helpers), file by file, or that nothing changed.
- Anything phase-04 to phase-07 must do differently from the plan because of it.

### Commit subject

`refactor(tsconfig): apply the review of the per-configuration pattern`

### Commit body

Applies the maintainer's corrections to the per-configuration baseline pattern of init and check, before raise, split, prune and the legacy refusals repeat it.

---

## phase-04 — raise in each configuration's own file {#phase-04-raise}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`holdline tsconfig raise` reads and writes only the named configuration's baseline file. Raises of several configurations then need no commit between them, and `baseline-modified` judges the configuration's own file alone. A legacy baseline at HEAD is refused, naming `holdline tsconfig split`. Its human lines name the file it wrote.

### Detailed instructions

- Read the handoffs of phase-02 and phase-03 first, and reuse `src/core/tsconfig/configBaseline.logic.ts`: `baselineFileFor`, `isLegacy` and the per-configuration read. Give `RaiseInputs` file-parametrised ports: `baselineAtHead(file)` for HEAD, and `baselineText(file)` for the working copy, as `check` has.
- `raise`, starting from HEAD, after the refusals of `config.reader.ts`:
    - HEAD's root `tsconfig-baseline.json` is legacy: refuse `legacy-baseline` and write nothing: `tsconfig-baseline.json at \`HEAD\` holds several configurations: split it once with \`holdline tsconfig split\` and commit the split, then raise.`
    - Read HEAD's own file through the per-configuration read. `not-held` is refused `no-baseline`: `HEAD holds no <file>: write the first one with \`holdline tsconfig init --project <project>\`.` A foreign file is refused `not-listed`.
    - Raise HEAD's projection as today.
    - Compare only the named configuration's own file in the working copy: `baseline-modified` only when it differs from both HEAD's and the raise (§5.11), with the message `<file> differs from HEAD's: commit it, or restore it (\`git restore <file>\`), then raise.`
    - Write only the own file, at 0.3.0, with `holdline.write`. A 0.1.0 `tsconfig-baseline.json` listing only `tsconfig.json` is `tsconfig.json`'s own file (§5.12), rewritten at 0.3.0 with `config: "tsconfig.json"`.

  Remove what this leaves unused (`raisedBaseline` if no one calls it, the legacy writer's call).
- In `src/cli/tsconfig.render.ts`, the raise header, `nothingRaisedLine` and `raisedClosingLines({ tool: "tsconfig", file, counts })` take the file `baselineFileFor(answer.config)`, so the `git commit … -- <file>` line names the configuration's own file. Remove the render's `BASELINE_FILE` constant. Leave prune's line to phase-06.
- Update the help text of `raise` in `src/cli/tsconfig.command.ts`: the configuration's own file, no commit needed between configurations, and the refusal of a `tsconfig-baseline.json` at HEAD listing several configurations. Then run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Existing suites. `src/cli/testing/tsconfigRaiseProject.ts` and the raise tests that start from a legacy file listing several configurations now start from own files. Add one test of the legacy refusal, and keep the single 0.1.0 file's cases. Change no expectation that is not about the file raise reads or writes.
- Create `src/cli/tsconfigRaiseChain.test.ts`, end to end through the CLI over scratch git repositories, for the lines of the test strategy.
- What this phase's gate runs over: holdline's legacy `tsconfig-baseline.json`, as in phase-02. `check` reads it through the transitional slice, and the `prune-tsconfig` step is phase-01's code, unchanged. `raise` is not run by the gate.

### Planned files to create

- `src/cli/tsconfigRaiseChain.test.ts`

### Planned files to edit

- `src/core/tsconfig/raise.command.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/testing/tsconfigRaiseProject.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/configBaseline.logic.test.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/index.ts`
- `src/cli/lines.contract.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/tsconfigRaise.test.ts`
- `src/cli/tsconfigRaiseRefusals.test.ts`
- `src/cli/main.test.ts`

### Boundary contracts

Command line → core: the composition gives `raise` HEAD's baselines by file and the working copy's by file. The core returns `Decision { answer, writes: { file, kind: "baseline", text }[] }`. Answer → human output: the render names the file `baselineFileFor(answer.config)`. Core → contracts: writes with `holdline.write` at 0.3.0.

### Test strategy

- raises of tsconfig.json then tsconfig.test.json with no commit between them both exit 0, each writing its own file only, and a hand-edited tsconfig.test-baseline.json then refuses a second raise with baseline-modified — medium · example · exits, refusal reason and each file's entries and bytes · in-phase · ac-raise-chain
- raise over a legacy tsconfig-baseline.json at HEAD, with and without --json, exits 2 legacy-baseline naming holdline tsconfig split, and writes nothing — medium · example · exit, refusal reason and every file's bytes · in-phase · ac-legacy-refused
- raise of tsconfig.test.json prints its header and git commit line naming tsconfig.test-baseline.json — small · example · the exact rendered lines · in-phase
- raise refuses a configuration not held at HEAD and a file naming another configuration with no-baseline and not-listed, writing nothing — small · table · the refusal reasons and the empty writes · in-phase
- raise of a 0.1.0 tsconfig.json-only baseline rewrites it at 0.3.0 with config tsconfig.json, every other entry and reason kept — medium · example · the written file's stamp, config and entries · in-phase · ac-legacy-single

### Implementation order

1. The ports by file for raise.
2. raise's decision and its core tests.
3. The composition.
4. The render's raise lines.
5. The help text, usage spec and reference.
6. The adapted suites, then src/cli/tsconfigRaiseChain.test.ts.

### Excluded scope

- `prune` (phase-06) and `holdline tsconfig split` (phase-05).
- `check`'s refusal of a legacy working copy (phase-07).
- The docs pages (phase-08), except the generated `docs/cli/reference.md`.
- package.json, phax.json, `wirings.test.ts`, holdline's own baseline, the tsconfigs.

### Verification

`src/cli/tsconfigRaiseChain.test.ts` runs the raise chain, the hand-edit refusal and the legacy refusal through the CLI in scratch git repositories. The adapted raise suites pass. `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated.

### Expected handoff content

- The final signature of `RaiseInputs`.
- The refusal messages of raise (legacy at HEAD, not held, foreign, baseline-modified).
- How the render derives the file for raise, so phase-06 does the same for prune.
- The raise tests whose expectations changed, and why.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): raise each configuration's own baseline file`

### Commit body

raise reads HEAD's baseline file of the named configuration and writes only that file, at 0.3.0. Raises of several configurations no longer need a commit between them: baseline-modified judges the configuration's own file alone. A tsconfig-baseline.json at HEAD listing several configurations is refused, naming holdline tsconfig split. The raise lines and their git commit line name the configuration's file. Usage spec and CLI reference regenerated.

---

## phase-05 — holdline tsconfig split {#phase-05-split}

**Recommended model:** claude-opus-5-5
**Recommended effort:** medium
**Assignment reason:** A stronger model: beyond the use case, the phase changes the shared command library so that a command without an output contract has no --json, which no command does yet. It is also the first tsconfig command that removes a file.

`holdline tsconfig split` rewrites a legacy `tsconfig-baseline.json` in the working copy into one 0.3.0 baseline file per listed configuration, keeping every entry and reason. It removes `tsconfig-baseline.json` when the legacy file does not list `tsconfig.json`, and refuses rather than overwrite. It prints the `check` and `prune` pipes per configuration, the files that replace `tsconfig-baseline.json` in the wiring, and the `git add` and `git commit` lines that land the split. It has no `--json`.

### Detailed instructions

- Create `src/core/tsconfig/split.command.ts`, a use case over ports for the working copy: `baselineText(file)` and an existence test by file (`baselineExists` of `src/adapters/system/baselineFile.ts`, or one you add there). It decides:
    - It reads `tsconfig-baseline.json` through the classification of `src/core/tsconfig/configBaseline.logic.ts`, so through `holdline.parse`, with no second decoder.
    - A missing file is refused: `no tsconfig-baseline.json to split: there is nothing to split`.
    - An unreadable file, or duplicate entries, is refused with that refusal's message.
    - An own file (0.3.0, or 0.1.0 listing only `tsconfig.json`) is refused: `tsconfig-baseline.json holds only tsconfig.json: there is nothing to split`.
    - Legacy: for each listed configuration, in written order, the target is `baselineFileFor(config)`. When any target other than `tsconfig-baseline.json` already exists, refuse, naming it: `<file> already exists: split writes it from tsconfig-baseline.json; remove it, then split`.
    - Otherwise, the writes: each target at 0.3.0 with `holdline.write("tsconfig-baseline", { config, entries })`, holding that configuration's entries as `{ option, reason }` ordered by option, and `entries: []` for a configuration with none. Then the removal of `tsconfig-baseline.json` when `configs` does not include `tsconfig.json`.
    - It returns the source stamp, one row per configuration (config, file, entry count), the writes, the removal, and the commit's file list: `tsconfig-baseline.json` first, whether removed or rewritten, then the other files sorted.
    - Every refusal writes and removes nothing (§5.17).
- Adapter: add `removeBaseline(file)` to `src/adapters/system/baselineFile.ts`, joining the folder holdline runs in as `writeBaseline` does. A failure is a defect, as for writes.
- The command library declares `--json` and `--json-schema` on every command (`src/commands/commander/commanderAdapter.ts`), and the runner reads them before Commander. Add an opt-out to the library, for a command that declares no output contract: neither flag is declared or read for it, so `--json` is an unknown option, exit 64, `error: unknown option '--json'` on stderr, then the usage hint, and nothing on stdout. Read `src/commands/contract/command.ts`, `src/commands/contract/define.ts`, `src/commands/commander/run.ts` and `src/commands/commander/json.ts` first, and keep the change as small as the library's design allows. Add a test beside the library's tests (for example in `src/commands/commander/json.test.ts`) for a command that opts out. If the library cannot express this without a protected-path change, stop and say why.
- Command: add `split` to the group in `src/cli/tsconfig.command.ts`. It takes no stdin, no `--project` and no `--base`, and declares no output contract, opting out of `--json`. Its refusals are declared errors that exit 2, their text on stderr as `✗ <message>`; follow the command library's `exits`, `errors` and `texts`. Write the help: what it reads, writes and removes, the refusals, exit codes 0, 2 and 64, and the example `holdline tsconfig split`. Wire its ports in `src/cli/tsconfig.composition.ts`, run its writes and then its removal, and export the use case from `src/core/tsconfig/index.ts`.
- Lines, in `src/cli/tsconfig.render.ts`, on stdout, following the spec's §6 `holdline tsconfig split` example:
    - `✓ split tsconfig-baseline.json (0.1.0) into N files, every entry and reason kept`;
    - one row per configuration, sorted by configuration, aligned with `columns` of `src/cli/lines.contract.ts`: `<config>  <file>  N entries`, with `1 entry` through `counted`;
    - `→ check and prune each configuration as before:`, then per configuration `tsc --showConfig -p <config> | holdline tsconfig check [--project <config>] --base origin/main` and `… prune [--project <config>] --base HEAD`, with `--project` left out for `tsconfig.json`;
    - `→ wherever your wiring names tsconfig-baseline.json (to protect, format or add), name:` and the commit's files on one line;
    - `→ format them as the project does, then commit the split alone:`, then `git add -- <files>` and `git commit -m 'chore(tsconfig): split tsconfig-baseline.json into N files' -- <files>`. Quote the commit line as `raisedClosingLines` quotes raise's.
- Run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Create `src/core/tsconfig/split.command.test.ts` (decisions over fake ports) and `src/cli/tsconfigSplit.test.ts`, end to end through the CLI in scratch git repositories, for the lines of the test strategy.
    - For holdline's layout: a legacy `tsconfig-baseline.json` with three configurations, `tsconfig.json` and `tsconfig.test.json` each holding `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck` as `debt`, `tsconfig.site.json` none. Commit it at HEAD and as `origin/main`, with the fixture's way of naming a base.
    - For the wiring criterion, run the printed `git add` and `git commit` lines in the scratch repository, as printed (through a shell with the scratch repository as working directory), then assert the commit holds exactly the three files.
    - Never run them in this repository.
- What this phase's gate runs over: holdline's legacy `tsconfig-baseline.json`, as in phase-04. `split` is not run at holdline's root in this phase.

### Planned files to create

- `src/core/tsconfig/split.command.ts`
- `src/core/tsconfig/split.command.test.ts`
- `src/cli/tsconfigSplit.test.ts`

### Planned files to edit

- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.render.ts`
- `src/adapters/system/baselineFile.ts`
- `src/commands/commander/commanderAdapter.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/commands/contract/command.ts`
- `src/commands/contract/define.ts`
- `src/commands/contract/shapes.ts`
- `src/commands/contract/usage.ts`
- `src/commands/commander/run.ts`
- `src/commands/commander/json.ts`
- `src/commands/commander/json.test.ts`
- `src/commands/commander/usage.test.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/lines.contract.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/main.test.ts`
- `src/cli/usage.command.test.ts`

### Boundary contracts

Command line → core: the composition gives `split` the working copy's baseline text by file and an existence test by file. The core returns the files to write, the file to remove, the rows and the commit's file list, or a refusal. Core → contracts: reads through `holdline.parse["tsconfig-baseline"]` (the legacy value kept whole), and writes with `holdline.write` at 0.3.0. Command library: a command that declares no output contract opts out of `--json` and `--json-schema`; every other command is unchanged. Adapter: `removeBaseline(file)` is the only new filesystem effect.

### Test strategy

- split of holdline's three-configuration layout writes three 0.3.0 files naming their configurations, three debt entries each for tsconfig.json and tsconfig.test.json and entries [] for tsconfig.site.json, and each check --base origin/main then exits 0 with nothing grown — medium · example · the files' parsed values and the three checks' exits and lines · in-phase · ac-split
- split prints each configuration's check and prune pipes, the three files as the replacement, and git add and git commit lines that, run as printed, make a commit of exactly those three files — medium · example · the printed lines and the files of the commit they make · in-phase · ac-split-wiring
- split --json exits 64 naming --json on stderr, prints nothing on stdout, and leaves every file byte for byte — medium · example · exit, streams and every file's bytes · in-phase · ac-split-no-json
- split of a legacy file listing only tsconfig.test.json and tsconfig.site.json writes their two files, removes tsconfig-baseline.json and lists it in the git commit line — medium · example · the files present after the run and the printed commit line · in-phase · ac-split-removes
- split beside an existing tsconfig.test-baseline.json, and split in a split project, each exit 2 naming the file or saying there is nothing to split, every file byte for byte as before — medium · example · exits, messages and every file's bytes · in-phase · ac-split-refuses
- a split keeps exactly the legacy file's entries and reasons, partitioned by configuration, for any legacy value — small · property · the union of the written entries, each tagged with its file's config, equals the legacy entries, on a fixed seed · in-phase
- split refuses a missing, unreadable or duplicate-entry tsconfig-baseline.json and writes nothing — small · table · the refusal message and the empty writes · in-phase
- a command that declares no output contract rejects --json as an unknown option, while every other command keeps --json — small · example · exit 64 and the library's unknown-option text · in-phase

### Implementation order

1. split.command.ts and its core tests over fake ports.
2. removeBaseline in the adapter.
3. The command library's opt-out and its test.
4. The command, its lines, the composition and the export.
5. The usage spec and reference.
6. src/cli/tsconfigSplit.test.ts.

### Excluded scope

- Splitting holdline's own `tsconfig-baseline.json` (phase-06).
- A `--json` answer or answer format for split, and any change to `tsconfig-answer`.
- Formatting the written files, and editing any wiring.
- The docs pages (phase-08), except the generated `docs/cli/reference.md`.

### Verification

`src/cli/tsconfigSplit.test.ts` runs split and the three follow-up checks against a legacy `origin/main` in a scratch repository, runs the printed git lines there, and covers the removal, both refusal cases and `--json`. The property test holds on a fixed seed. `holdline.usage.kdl` and `docs/cli/reference.md` list `holdline tsconfig split`, with no `--json` under it.

### Expected handoff content

- The signature of the split use case and its ports, and `removeBaseline`'s signature.
- The command library's opt-out: its name, where it is declared, and what it changes.
- The command's exit codes, its exact lines and its refusal texts.
- How phase-06 runs it at holdline's root: `pnpm holdline tsconfig split`, and what it should print there.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): add holdline tsconfig split`

### Commit body

holdline tsconfig split rewrites a 0.2.0 tsconfig-baseline.json that lists several configurations into one 0.3.0 file per configuration, keeping every entry and reason, with entries [] for a configuration with none. It removes tsconfig-baseline.json when the legacy file does not list tsconfig.json. It prints the check and prune pipes per configuration, the files that replace tsconfig-baseline.json in the wiring, and the git add and git commit lines that land the split.

It refuses, writing and removing nothing, when there is nothing to split or a file it would write already exists. It has no --json: the command library gains an opt-out for a command without an output contract. Usage spec and CLI reference regenerated.

---

## phase-06 — prune in each configuration's own file, and holdline's own split {#phase-06-prune-and-own-split}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Above the default effort: beyond repeating the per-configuration pattern, the phase must get holdline's own gate across a legacy HEAD with a split working copy, run the shipped split at the root, and prove order independence over git.

`holdline tsconfig prune` reads and writes only the named configuration's baseline file. Chained prunes of several configurations from the same base then keep every drop, in any order. Prune still starts from the commit and never reads the working copy, and a legacy base is read per configuration. Its line names the file it wrote. Then holdline's own baseline is split with the shipped `split`, and its prune script formats the three files.

### Detailed instructions

- Read the handoffs of phase-02 to phase-05 first, and reuse `src/core/tsconfig/configBaseline.logic.ts`. Give `PruneInputs` file-parametrised ports: `baselineAtBase(file)` and `baselineAtHead(file)`, or one `baselineAt(ref, file)`.
- `prune`, after the refusals of `config.reader.ts`. The working copy is never read (§5.6).
    - The base: read the configuration at the base through the per-configuration read (own file, else its slice of a legacy root, §5.14). A base that names no commit is refused `base-unresolved`. `not-held` is refused `no-baseline`, naming the file at the base: `no <file> committed at \`<base>\` to prune from: write it once with \`holdline tsconfig init\` (<pipe>) and commit it.` A foreign file is refused `not-listed`.
    - HEAD, the ceiling: read the configuration at HEAD the same way. Reading a legacy root at HEAD as its slice is transitional: it exists so that this phase's gate prunes holdline's legacy HEAD into the split files, and phase-07 replaces it with the `legacy-baseline` refusal. Say so in a comment. `not-held` is refused `no-baseline`, naming the file at HEAD.
    - Then `prunedBaseline(baseProjection, headProjection, { config, stale })` as today. Write only the own file, at 0.3.0, with `holdline.write`: `{ config: project, entries }` with the base's reasons, ordered by option. A 0.1.0 `tsconfig-baseline.json` listing only `tsconfig.json` is rewritten at 0.3.0 (§5.12).
- In `src/cli/tsconfig.render.ts`, prune's line names `baselineFileFor(answer.config)`: `✓ pruned <file> from <base>: <config>, N dropped`.
- Move `writeTsconfigBaselineV010` out of `src/contracts/tsconfigBaseline.ts`, which no production code calls any more, into the test-only `src/contracts/testing/tsconfigBaselineV010.ts`, because knip --production --strict refuses an export only tests reach. Update the imports of `src/cli/testing/tsconfigProject.ts` and of every test that uses it. Remove every other export this phase leaves unused (the core's `BASELINE_FILE` if nothing reads it).
- Update the help text and flags of `prune` in `src/cli/tsconfig.command.ts`: the configuration's own file, chained prunes keeping every drop, and a legacy base read per configuration. Then run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Existing suites. `src/cli/testing/tsconfigPruneProject.ts` and the prune tests that start from a legacy file listing several configurations now start from own files. Keep the single 0.1.0 cases. Change no expectation that is not about the file prune reads or writes.
- Create `src/cli/tsconfigChain.test.ts`, end to end through the CLI over scratch git repositories, for the lines of the test strategy.
    - The incident's repository is a split project whose `tsconfig-baseline.json` and `tsconfig.test-baseline.json` at HEAD each hold `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck` as `debt`, and whose `tsconfig.site-baseline.json` holds none.
    - `tsconfig.test.json` extends `tsconfig.json`, which now sets `erasableSyntaxOnly: true`; the pipes carry the matching resolved configurations.
    - Add a configuration in a subfolder, `packages/a/tsconfig.json`, to at least one chain.
    - For the order criterion, run the chain in each of the six orders, each from a fresh checkout of HEAD. Reset the working files through the fixture, never through this repository's git. Compare the three files' bytes across orders.
- Only once the code and tests above pass: split holdline's own baseline.
    - Run `pnpm holdline tsconfig split` at the repository root, and copy its full stdout, stderr and exit code into the handoff. It rewrites `tsconfig-baseline.json` at 0.3.0 for `tsconfig.json` and writes `tsconfig.site-baseline.json` and `tsconfig.test-baseline.json`. It removes nothing, because the legacy file lists `tsconfig.json`.
    - Then run `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`.
    - Check that each file holds what the legacy file held for its configuration, every reason `debt`.
    - Never run the printed `git add` or `git commit` lines: phax commits the phase.
    - If `split` refuses, or an entry or reason differs, stop and say so. Do not write the files by hand.
- In `package.json`, change only the end of `tsconfig:prune`, from `oxfmt tsconfig-baseline.json` to `oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`. Read `wirings.test.ts` first. If it pins the old text, leave `package.json` as it is and say so in the handoff. Never edit `wirings.test.ts`, `phax.json`, `tsconfig.json`, `tsconfig.test.json` or `tsconfig.site.json`.
- What this phase's gate runs over. HEAD (phase-05's commit) and `origin/main` still hold the legacy file, and the working copy holds the split.
    - The `prune-tsconfig` step runs this phase's prune. It reads each configuration at HEAD as its legacy slice and writes its own file, which must equal `split`'s. Then it formats `tsconfig-baseline.json` only.
    - The three checks read the split working copy and `origin/main`'s legacy file per configuration: nothing grown.
    - The step does not format `tsconfig.site-baseline.json` and `tsconfig.test-baseline.json`. Check that `holdline.write`'s output for them is what oxfmt leaves: run `pnpm exec oxfmt …` on all three and see that nothing changes. If it does change, say so in the handoff: the maintainer must add both files to the step's oxfmt command before the gate can pass.

### Planned files to create

- `src/cli/tsconfigChain.test.ts`
- `src/contracts/testing/tsconfigBaselineV010.ts`
- `tsconfig.site-baseline.json`
- `tsconfig.test-baseline.json`

### Planned files to edit

- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/contracts/tsconfigBaseline.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/testing/tsconfigPruneProject.ts`
- `src/contracts/tsconfigFormats.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`
- `tsconfig-baseline.json`
- `package.json`

### Optional files that may be edited

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/configBaseline.logic.test.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/index.ts`
- `src/core/tsconfig/init.command.test.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/cli/testing/tsconfigRaiseProject.ts`
- `src/cli/tsconfigPrune.test.ts`
- `src/cli/tsconfigPruneRefusals.test.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `src/cli/main.test.ts`
- `src/release/testing/scratchRelease.ts`

### Boundary contracts

Command line → core: the composition gives `prune` the committed baselines by ref and file, never the working copy's. The core returns `Decision { answer, writes: [{ file: baselineFileFor(project), kind: "baseline", text }] }`. Answer → human output: the render names the file `baselineFileFor(answer.config)`. Repository wiring: `package.json`'s `tsconfig:prune` formats the three files; `phax.json`'s step is the maintainer's to restore.

### Test strategy

- the incident's chain of three prunes exits 0 each and names its own file, drops erasableSyntaxOnly from both files, keeps the two debt entries, leaves tsconfig.site-baseline.json unchanged, and a check of each then reports nothing no longer needed — medium · example · the files' parsed values, the printed lines and the checks' output · in-phase · ac-incident-chain
- the three written files are byte-identical across the six orders of the chain — medium · metamorphic · the bytes of the first order's files · in-phase · ac-chain-order
- prune of tsconfig.test.json erases an uncommitted entry and an uncommitted reason, and leaves tsconfig-baseline.json byte for byte — medium · example · HEAD's entries and reasons, and the untouched file's bytes · in-phase · ac-prune-from-commit
- prune from a legacy origin/main reads tsconfig.test.json's slice there, dropping isolatedDeclarations, with tsconfig-baseline.json unchanged — medium · example · the written file's entries and the untouched file's bytes · in-phase · ac-prune-legacy-base
- check then prune of a 0.1.0 tsconfig.json-only baseline report and drop its stale skipLibCheck, writing it at 0.3.0 with config tsconfig.json, every other entry and reason kept — medium · example · the check's rows and the written file's stamp, config and entries · in-phase · ac-legacy-single
- prune refuses a configuration not held at the base or at HEAD and a file naming another configuration with no-baseline and not-listed, writing nothing — small · table · the refusal reasons and the empty writes · in-phase
- holdline's own split leaves tsconfig-baseline.json, tsconfig.test-baseline.json and tsconfig.site-baseline.json at 0.3.0 with no legacy baseline, and its prunes and checks against origin/main pass with nothing grown — medium · smoke · the files at the root, and the exits and lines of the prune-tsconfig step and the three checks · in-phase · ac-own-split

### Implementation order

1. The ports by file for prune.
2. prune's decision and its core tests.
3. The composition and the render's prune line.
4. The move of writeTsconfigBaselineV010 to the tests, and any other export left unused.
5. The help text, usage spec and reference.
6. The adapted suites, then src/cli/tsconfigChain.test.ts.
7. holdline's own split with the shipped command, oxfmt, then package.json's tsconfig:prune.

### Excluded scope

- The refusal of a legacy baseline by `check` and `prune` (phase-07).
- phax.json's `prune-tsconfig` step, `wirings.test.ts` and every other protected path.
- `tsconfig.json`, `tsconfig.test.json` and `tsconfig.site.json`.
- The docs pages (phase-08), except the generated `docs/cli/reference.md`.

### Verification

`src/cli/tsconfigChain.test.ts` runs the incident's chain, its six orders, the uncommitted-entry prune and the legacy-base prune through the CLI in scratch git repositories, a subfolder configuration included. At the root, the three files hold the legacy file's entries per configuration, every reason `debt`, at the 0.3.0 stamp, and no legacy baseline is left. The `prune-tsconfig` step leaves them as `split` and oxfmt wrote them. Each check against `origin/main` prints `nothing grown since origin/main`.

### Expected handoff content

- The full output and exit code of `pnpm holdline tsconfig split` at holdline's root, verbatim.
- Whether `holdline.write`'s output was already oxfmt's for `tsconfig.site-baseline.json` and `tsconfig.test-baseline.json`.
- Whether `package.json`'s `tsconfig:prune` was changed, or why not.
- The final signature of `PruneInputs`, and where the transitional slice of a legacy HEAD sits, so phase-07 replaces it.
- Where `writeTsconfigBaselineV010` now lives.
- The scenarios of `src/cli/tsconfigChain.test.ts`.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): prune each configuration's own baseline file and split holdline's`

### Commit body

prune reads the named configuration's baseline file at the base, capped by HEAD's, and writes only that file, at 0.3.0. Chained prunes from the same base keep every drop, in any order. prune never reads the working copy, and a legacy base is read per configuration. Its line names the configuration's file.

holdline's own tsconfig-baseline.json is split with holdline tsconfig split into tsconfig-baseline.json, tsconfig.test-baseline.json and tsconfig.site-baseline.json, and tsconfig:prune formats the three. The 0.1.0 writer moves to the tests, where only fixtures still write legacy files. Usage spec and CLI reference regenerated.

---

## phase-07 — Refuse a legacy baseline in check and prune {#phase-07-legacy-refusal}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

Every tsconfig command now refuses a legacy baseline in the state it starts from, naming `holdline tsconfig split`, and writes nothing. `check` refuses one in the working copy, and `prune` refuses one at HEAD, even after a split that is not committed yet. A legacy baseline is read per configuration only at a base.

### Detailed instructions

- Read the handoffs of phase-02, phase-04 and phase-06 first.
- `check`, after the refusals of `config.reader.ts`: when the working copy's root `tsconfig-baseline.json` is legacy, refuse `legacy-baseline` and write nothing: `tsconfig-baseline.json holds several configurations, as holdline 0.2.0 wrote it: split it once with \`holdline tsconfig split\`, then commit the split.` Use the same text and refusal as `init`, sharing one function. Remove the transitional slicing of the working copy.
- `prune`, after the refusals of `config.reader.ts`: when HEAD's root `tsconfig-baseline.json` is legacy, refuse `legacy-baseline`, whatever the working copy holds, and write nothing: `tsconfig-baseline.json at \`HEAD\` holds several configurations: split it once with \`holdline tsconfig split\` and commit the split, then prune.` Share it with `raise`'s refusal. Remove the transitional slicing of HEAD.
- In `src/core/tsconfig/configBaseline.logic.ts`, the slice of a legacy root is now reached only from a base. Make that visible in its name or its parameters, update its header comment, and remove what is left unused.
- Update the help texts of `check` and `prune` to say that a `tsconfig-baseline.json` listing several configurations is refused, naming `holdline tsconfig split`. Then run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Existing suites. Tests of `check` and `prune` that still start from a legacy file listing several configurations in the working copy or at HEAD now expect the refusal, or start from own files. Keep every single 0.1.0 case and every legacy-base case.
- Create `src/cli/tsconfigLegacy.test.ts`, end to end through the CLI over scratch git repositories:
    - For the refusal criterion, build holdline's own layout before the split: a legacy `tsconfig-baseline.json` listing three configurations, in the working copy and committed at HEAD. Run `check`, `prune --base HEAD` and `raise` for `tsconfig.test.json` and `init` for a new `tsconfig.e2e.json`, each with its configuration piped, then each again with `--json`. Assert every exit, message and answer, and the bytes of every file, with no `*-baseline.json` created.
    - For the HEAD criterion, run the shipped `split` in the working copy without committing, then `prune --project tsconfig.test.json --base HEAD`.
- What this phase's gate runs over: HEAD (phase-06's commit) and the working copy hold holdline's split files, so neither refusal is met. `origin/main` still holds the legacy file, read per configuration by the three checks and, for `--base HEAD`, never read by prune. Every step passes with nothing grown.

### Planned files to create

- `src/cli/tsconfigLegacy.test.ts`

### Planned files to edit

- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/configBaseline.logic.test.ts`
- `src/cli/tsconfig.command.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/init.command.ts`
- `src/core/tsconfig/raise.command.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/testing/tsconfigPruneProject.ts`
- `src/cli/tsconfigCheck.test.ts`
- `src/cli/tsconfigGrowth.test.ts`
- `src/cli/tsconfigPrune.test.ts`
- `src/cli/tsconfigPruneRefusals.test.ts`
- `src/cli/tsconfigPerConfig.test.ts`
- `src/cli/tsconfigChain.test.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `src/cli/baseReadOnly.test.ts`
- `src/cli/baseRequired.test.ts`
- `src/cli/main.test.ts`

### Boundary contracts

Core → answer: `check` and `prune` refuse with `tsconfig-answer` 0.3.0's `legacy-baseline`, as `init` and `raise` already do. The human refusal goes on stderr, and the `--json` answer carries the reason and message. The per-configuration read takes a legacy root only from a base.

### Test strategy

- over holdline's pre-split layout, check, prune --base HEAD and raise for tsconfig.test.json and init for a new tsconfig.e2e.json each exit 2 naming holdline tsconfig split, with and without --json, the answers refused legacy-baseline, every file byte for byte and no baseline file created — medium · example · exits, messages, answers and every file's bytes · in-phase · ac-legacy-refused
- prune of tsconfig.test.json after an uncommitted split exits 2 naming holdline tsconfig split and the commit of the split, and leaves tsconfig.test-baseline.json byte for byte as split wrote it — medium · example · exit, message and the file's bytes · in-phase · ac-legacy-head
- a 0.1.0 tsconfig-baseline.json listing only tsconfig.json is refused by no command — medium · example · check and prune exit 0 or 1, never 2 · in-phase · ac-legacy-single
- the legacy refusal comes after the stdin and configuration refusals and before every other baseline refusal, for each command — small · table · the refusal reason per input combination · in-phase
- holdline's own checks and prunes pass over its split files against the legacy origin/main — medium · smoke · the exits and nothing grown since origin/main · in-phase · ac-own-split

### Implementation order

1. The shared legacy refusals, then check's and prune's use of them.
2. The read limited to a base, and what that leaves unused.
3. The help texts, usage spec and reference.
4. The adapted suites, then src/cli/tsconfigLegacy.test.ts.

### Excluded scope

- Any change to `split`, `init` or `raise` beyond sharing the refusal text.
- Dropping the per-configuration read of a legacy base, which a later cycle does together with removing `split`.
- The docs pages (phase-08), except the generated `docs/cli/reference.md`.

### Verification

`src/cli/tsconfigLegacy.test.ts` shows all four commands refusing holdline's pre-split layout and the uncommitted-split prune, with every file left byte for byte. No code path reads a legacy file but the base read and `split`. Over holdline's split files, every check prints `nothing grown since origin/main` and every prune exits 0.

### Expected handoff content

- The shared refusal functions and their exact texts.
- The per-configuration read's final signature, with a legacy root read only from a base.
- The tests whose expectations changed, and why.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): refuse a legacy baseline in check and prune`

### Commit body

check refuses a tsconfig-baseline.json in the working copy that lists several configurations, and prune refuses one at HEAD, even after an uncommitted split. Both exit 2 with the reason legacy-baseline, name holdline tsconfig split and write nothing, as init and raise already do. A legacy baseline is now read per configuration only at a base, so check --base proves that a split added nothing. Usage spec and CLI reference regenerated.

---

## phase-08 — Docs: one baseline file per configuration {#phase-08-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The docs say that each TypeScript configuration has its own baseline file, named after it, so that prunes and raises of several configurations chain with no commit between them. They show the phax step listing each file, and how a project upgrading from 0.2.0 is refused until it runs `holdline tsconfig split` once. The 0.3.0 release notes state the break and the wiring to change.

### Detailed instructions

- Read every handoff first. Every command line, file name and printed line the pages show must match what the code prints: read them from `src/cli/tsconfig.render.ts`, `src/core/tsconfig/` and the tests, never from the spec's indicative examples.
- `docs/tsconfig.md` (spec §11). Its reader is a maintainer, or the agent in their project, who holds several configurations and wires check, prune and raise by hand or in a phax run.
    - Replace the one-file wording: each configuration's exceptions are in its own file, named after it (`tsconfig.json` → `tsconfig-baseline.json`, `tsconfig.test.json` → `tsconfig.test-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`). Every command reads and writes only the file of the configuration that `--project` names.
    - Show the 0.3.0 file: `config`, and entries by `option`.
    - Remove the advice to commit each raise before the next.
    - Show the example: after `tsconfig.json`, which `tsconfig.test.json` extends, turns `erasableSyntaxOnly` on, one prune per configuration prints `✓ pruned tsconfig-baseline.json …` and `✓ pruned tsconfig.test-baseline.json …`, then `git status` shows both files modified.
    - Show the phax before-gate step: one pipe per configuration, `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`, and `protectedWrites` listing the three files.
    - Say that a root `*-baseline.json` protected glob covers root configurations, and that a configuration in a subfolder needs its own protected path.
    - Describe the refusals: a configuration not held, a file naming another configuration, an `init` of a configuration already held, and a legacy baseline.
    - Add a section for a project upgrading from 0.2.0: its check is refused, it runs `holdline tsconfig split` once (show its output), changes the wiring the command prints, formats the files and commits the split with the printed line, before any prune. Also cover `split`'s refusals and its lack of `--json`.
- `docs/against-the-base.md`: replace the whole-file sentence. TypeScript growth is judged on the named configuration's own file only. A configuration whose file the base lacks is newly listed growth. A base holding a legacy file is read per configuration, so `check --base` proves a split added nothing. `raise` needs no commit between configurations.
- `docs/formats.md`: `tsconfig-baseline` is at 0.3.0, one configuration per file, named under `config`. A 0.1.0 file listing only `tsconfig.json` is read as that configuration's file. Any other 0.1.0 file is returned whole by the upgrade, the union that `@lbdremy/holdline/schemas` readers narrow on `config` or `configs`: the commands refuse it, and `split` rewrites it. `tsconfig-answer` is at 0.3.0, with the `legacy-baseline` reason. Its `grownConfigs` and `grown` cover the named configuration only. Update every table or example that names these stamps or `configs`.
- `docs/index.mdx` and `README.md`: wherever they name `tsconfig-baseline.json` as the one file of every configuration, or show `configs`, name the configuration's own file instead. Do the same in `docs/get-started.md` if it names it. Leave a page that does not name it untouched.
- `docs/releases/0.3.0.md`: the user-visible change. One baseline file per TypeScript configuration, so chained prunes and raises keep every change; the 0.3.0 `tsconfig-baseline` shape; and the `legacy-baseline` refusal of a 0.2.0 baseline listing several configurations, until it is split. Say that `holdline tsconfig split` splits it once and prints the wiring to change: one protected write and one formatter argument per file. Leave out the list of formats that changed stamp, which the cut appends (docs/release.md).
- Write in the docs' existing voice: short sentences, the reader's task first. Run no generator: `docs/cli/reference.md` is already regenerated.
- What this phase's gate runs over: holdline's split files, as in phase-07. No code changes.

### Planned files to create

- (none)

### Planned files to edit

- `docs/tsconfig.md`
- `docs/against-the-base.md`
- `docs/formats.md`
- `docs/index.mdx`
- `docs/releases/0.3.0.md`
- `README.md`

### Optional files that may be edited

- `docs/get-started.md`

### Test strategy

- (none)

### Implementation order

1. docs/tsconfig.md.
2. docs/against-the-base.md and docs/formats.md.
3. docs/index.mdx, README.md and docs/get-started.md where they name the file.
4. docs/releases/0.3.0.md.

### Excluded scope

- Any code change.
- phax.json, `wirings.test.ts` and every other protected path: the maintainer's restore, after the merge.

### Verification

Every line the pages show matches the code's output, read from the render and the tests. No page still says to commit each raise before the next, that TypeScript growth is judged on the whole file, or that one `tsconfig-baseline.json` holds every configuration.

### Expected handoff content

- The pages changed and the sections added.
- Any deviation from the planned file lists, with the reason.
- The maintainer's restore after the merge, in one commit on main:
  1. In phax.json's `protectedPaths`, put `"*-baseline.json"` back in place of `"oxlint-baseline.json"` and `"knip-baseline.json"`, and `"src/contracts/frozen/**"` back in place of the narrowed patterns.
  2. In the `prune-tsconfig` step, keep the three prune pipes and set the last command and its keys to: `"pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json"`, `"protectedWrites": ["tsconfig-baseline.json", "tsconfig.site-baseline.json", "tsconfig.test-baseline.json"]`, `"runsFrom": ["tsconfig.site.json"]`. The `runsFrom` is as it stood before the lift; `tsconfig.json` and `tsconfig.test.json` stay with the paused run's own lift.
  3. Remove `pnpm holdline tsconfig split` and `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json` from `security.agentCommands`, if they were granted.
  4. In `wirings.test.ts`, expect `expect(writesOf("prune-tsconfig")).toStrictEqual(["tsconfig-baseline.json", "tsconfig.site-baseline.json", "tsconfig.test-baseline.json"]);`. The gate's five holdline commands are unchanged.
  5. If phase-06 left `package.json`'s `tsconfig:prune` unchanged, end it with `oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`.
  6. Run `pnpm check:full`, `pnpm tsconfig:check` and `pnpm tsconfig:prune`.

### Commit subject

`docs(tsconfig): one baseline file per configuration`

### Commit body

docs/tsconfig.md says that each configuration's exceptions live in its own file, named after it, so that chained prunes and raises keep every change. It shows the incident's chain, the phax step with one protected write per file, the refusals, and the upgrade from 0.2.0 with holdline tsconfig split. docs/against-the-base.md judges TypeScript growth per configuration. docs/formats.md describes tsconfig-baseline and tsconfig-answer 0.3.0. The 0.3.0 release notes state the refusal of a 0.2.0 baseline listing several configurations, and the wiring split prints.
