---
status: Abandoned
source-spec: docs/specs/2612151402-tsconfig-baseline-per-config.md
completes-spec: true
---
# TSConfig baseline per config

Gives each TypeScript configuration holdline holds its own baseline file, named after it (`tsconfig.json` → `tsconfig-baseline.json`, `tsconfig.test.json` → `tsconfig.test-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`). With one file per configuration, `init`, `check`, `prune` and `raise` each read and write only their own configuration's file, so chained prunes and raises keep every change. The `tsconfig-baseline` format takes the stamp 0.3.0 (`{ config, entries: [{ option, reason }] }`), following docs/formats.md 'Changing a format'. Its released 0.1.0 shape stays frozen and is still read. A 0.1.0 file listing only `tsconfig.json` is read as that configuration's file. A 0.1.0 file listing anything else is a legacy baseline: for this cycle it is read and written exactly as holdline 0.2.0 does, and each command prints a `!` line naming `holdline tsconfig split`. `holdline tsconfig split` rewrites a legacy baseline into one file per configuration. `tsconfig-answer` keeps its 0.2.0 shape and stamp.

Phase order keeps the `standard` gate green at every phase. The gate runs holdline from source over holdline's own legacy three-configuration `tsconfig-baseline.json`: the `prune-tsconfig` before-gate step and three `tsconfig check --base origin/main` pipes. So the legacy path cannot come after the format change. It ships in the same phase as the format (phase-01), which changes no behaviour: every command still reads and writes `tsconfig-baseline.json` as 0.2.0 does. phase-01 also records 0.2.0's answers and written file over a legacy repository as golden expectations, before it changes any code. The brief's order is adapted accordingly:

- phase-02: per-configuration files for `init` and `check`.
- phase-03: an interactive review of that pattern before it is repeated.
- phase-04: per-configuration files for `prune` and `raise`, with the human lines that name the file.
- phase-05: the legacy `!` warning.
- phase-06: `holdline tsconfig split`.
- phase-07: the docs.

The gate runs `knip --production --strict` against an empty knip baseline, so every export a phase adds must be reached from the command line in that same phase.

Protected paths. No phase edits phax.json, package.json's tsconfig scripts, `wirings.test.ts`, `guardrails.test.ts`, `history.lock.json` and its check, any `*-baseline.json`, the tsconfigs, or any released module under `src/contracts/frozen/`. phase-01 must create one unreleased module, `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts`, which docs/formats.md requires for a format change and which the history check names. It falls under the `src/contracts/frozen/**` glob, so the maintainer narrows that glob before the run (open question q-frozen-lift). Any other protected path a phase finds it must edit stops the phase: it says why in its handoff and does not edit the path. holdline's own baseline stays legacy through the run (q-own-wiring: maintainer-after). Every phase must leave `pnpm check:full`, `pnpm tsconfig:check` and `pnpm tsconfig:prune` green over it.

Git stays read-only. Every test that needs git runs in a scratch repository that it creates (`src/adapters/testing/fixtureRepository.ts`, through the helpers of `src/cli/testing/tsconfigProject.ts`), never in this repository. No dependency is added; property tests use the `fast-check` the project already has, on a fixed seed. A phase never stages, commits, pushes or tags, and it changes files with the Edit tool. It writes no `as`, `!`, `any` or silencing comment: a baseline file is decoded by the format, never trusted.

## Gate profile

`standard`

## Required commands

- `pnpm gen:json-schemas`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`

All three are already granted in `security.agentCommands` of phax.json. `pnpm gen:json-schemas` regenerates `json/` after the format changes (phase-01). `pnpm gen:usage-spec` and `pnpm gen:reference` regenerate `holdline.usage.kdl` and `docs/cli/reference.md`, which src/cli/main.test.ts holds fresh, after a command's help changes or a command is added (phase-02, phase-04, phase-06). No change to the phax security configuration is needed.

## Technical arbitrations

- Projection, not a second engine: each configuration's own file (0.3.0, or a 0.1.0 file listing only `tsconfig.json`) is projected into the model the 0.2.0 logic already uses, `{ configs: [config], entries: [{ config, option, reason }] }`. A legacy baseline at a base is projected the same way: its entries for the named configuration, `configs` holding the configuration when the file lists it and empty otherwise. A missing file projects to the empty baseline. `check`, `prune` and `raise` then run their existing comparisons on that projection, and the own path writes the projection back as a 0.3.0 file. Loss accepted: the core keeps a `config` key on every entry internally, where the 0.3.0 file has none.
- The legacy path writes the 0.1.0 shape at the 0.1.0 stamp URL, with the 0.1.0 `$comment` verbatim and the same serialisation as 0.2.0's `holdline.write`. This goes through one function exported by src/contracts/tsconfigBaseline.ts, `writeTsconfigBaselineV010`, because `holdline.write` only writes the current stamp. It is removed with the legacy reading in a later cycle. Loss accepted: two writers for one format for one cycle.
- Which path a command takes is decided from the state it starts from: the working copy for `init` and `check`, HEAD for `prune` and `raise`. Spec §5.13 says so. If `tsconfig-baseline.json` there is a legacy baseline, the command takes the legacy path (0.2.0 exactly), unless the named configuration's own file is another file that also exists there (see q-both-files). Otherwise it takes the own path, over the named configuration's file. A `tsconfig-baseline.json` that cannot be read is not a legacy baseline for any configuration but `tsconfig.json`. That configuration's commands refuse it as today (`baseline-unreadable`), and the other configurations ignore it.
- A 0.1.0 file is single, and read as `tsconfig.json`'s file, only when its `configs` is exactly `["tsconfig.json"]` and every entry names `tsconfig.json`. Every other 0.1.0 file is legacy, including `configs: []`.
- Refusal reasons stay inside `tsconfig-answer` 0.2.0's closed list. A configuration not held (its file missing from the working copy for `check`, or at HEAD or the base for `prune` and `raise`) is refused `no-baseline`, with a message that names the file. A file naming another configuration under `config` (§5.4), wherever it is read (working copy, base or HEAD), is refused `not-listed`, with a message that names the file and both configurations; this check runs before `already-listed` in `init`. An own file already present at `init` is refused `already-listed`.
- Every message and help text that names `tsconfig-baseline.json` today names the configuration's file instead (derived by `baselineFileFor(project)`), except on the legacy path, which keeps 0.2.0's text.
- A core write names its kind: `Decision.writes` items carry `kind: "baseline" | "config"`. The composition then writes a baseline through `writeBaseline` without comparing the name with a constant, which a configuration in a subfolder would defeat.
- `holdline tsconfig split` declares no output contract and no `--json` answer (a spec non-goal). Its lines go on stdout through its render. Its refusals are declared errors that exit 2, and under `--json` the runner writes its own error line.
- The golden expectations of the legacy path are recorded from the code as it stands at the start of phase-01, which is holdline 0.2.0's behaviour. They are written in `src/cli/tsconfigLegacy.test.ts` before phase-01 changes any code, and every later phase keeps them passing. phase-05 adds only the `!` line to them.

## Open questions

### q-frozen-lift — phase-01 must create `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts`, the 0.3.0 shape and its upgrade from 0.1.0. docs/formats.md requires this module and the history check names it. But `src/contracts/frozen/**` is a protected path, and the brief lifts none. How is the module written?

- lift-one-folder — Before the run, the maintainer replaces `src/contracts/frozen/**` in phax.json `protectedPaths` by `src/contracts/frozen/*/v0.1.0.ts`, `src/contracts/frozen/*/v0.2.0.ts` and the folders of the six other formats (`check-answer`, `knip-answer`, `knip-baseline`, `knip-report`, `oxlint-baseline`, `tsconfig-answer`, each `/**`), then restores the glob after the merge, as the baseline-raise run's q-lift did — abandons: The brief's 'no protected path is lifted': every phase of the run can then create or edit any unreleased file under `src/contracts/frozen/tsconfig-baseline/`, which is the shape and upgrade that the cut locks forever. A phase could write a wrong or looser 0.3.0 shape, and only review would catch it, because the history check accepts any shape at the opened stamp. It also costs two maintainer commits on phax.json.
- maintainer-first — No lift. Before the run, the maintainer writes and lands on `main`, by hand, the whole of phase-01 (the module, the definition at 0.3.0, the core's reading of both stamps, the 0.1.0 writer and the test fixtures), and the run starts at the per-configuration phase — abandons: A gated, reviewed phase for the format change: the maintainer hand-writes a cross-cutting change (contracts, core and some ten test files). The module cannot land alone, because `knip --production --strict` refuses an unused file and no baseline entry is accepted. The run's phase-01 is dropped from the plan.

Recommendation: lift-one-folder — The module is the documented, history-checked route for a format change, and the earlier baseline-raise run used the same narrowed lift. The brief's 'no lift' is about holdline's own wiring (q-own-wiring), which stays untouched. The narrowed glob keeps every released module (`v0.1.0.ts`, `v0.2.0.ts`) and every other format's folder protected, so only the one unreleased format this spec changes is writable. Its shape is spelled out in phase-01's instructions, which a reviewer holds it to.

### q-upgraded-legacy — The 0.3.0 module must export an `upgrade` from 0.1.0, but no single 0.3.0 value holds a 0.1.0 file that lists several configurations. What does that upgrade return? This is the value `@lbdremy/holdline/schemas` readers see, and the legacy path and `split` read it.

- keep-whole — The upgrade reads a 0.1.0 file listing only `tsconfig.json` into `{ config: "tsconfig.json", entries: [{ option, reason }] }`, and returns any other 0.1.0 value whole, as `{ configs, entries }`. The upgraded type is the union of the two, told apart by `config` or `configs` — abandons: An upgraded value always in the current shape: a schemas reader must narrow a union to tell one configuration's file from a several-configuration file, and that union is frozen with v0.3.0 at the cut.
- unknown-config — The upgrade returns `{ config: unknownFact, entries: unknownFact }` for any 0.1.0 file that does not list only `tsconfig.json`, and the legacy path and `split` decode the 0.1.0 shape themselves from its frozen module — abandons: One read path through the format: the core keeps a second parser of the 0.1.0 shape beside `holdline.parse`, and a schemas reader learns nothing of the file's configurations or entries.

Recommendation: keep-whole — The legacy file's facts are all known, so nothing is unknown, and docs/formats.md keeps `unknownFact` for facts an older shape did not carry. Keeping the value whole lets the legacy path, the per-configuration base read (§5.15) and `split` all read through `holdline.parse`, with no second decoder. A reader that ignores the legacy case still sees `upgradedFrom: "0.1.0"`.

### q-both-files — In the state a command starts from, `tsconfig-baseline.json` is a legacy baseline and the named configuration's own file (other than `tsconfig-baseline.json`) also exists. Example: a legacy file listing `tsconfig.test.json` beside `tsconfig.test-baseline.json`. Does the command refuse, or does the own file win?

- refuse — Refuse with exit 2 and `duplicate-entries`, with a message that names both files and says to finish the split (remove one), and write nothing — abandons: A project half-way through a migration by hand keeps working: every command on that configuration exits 2 until one file is removed, including in CI.
- own-wins — Take the own path over the configuration's own file and ignore the legacy file for that configuration, the `!` line still printed — abandons: One place that decides a configuration's exceptions: the legacy file still holds entries for that configuration, which other configurations' legacy prunes keep rewriting. The two files diverge silently, and `split` later refuses over the existing file.

Recommendation: refuse — Choosing one of two files that both claim a configuration is the kind of silent pick holdline exists to stop. The state is rare: `split` refuses to create it (§5.18), so it arises only by hand. The remedy is one file removal, which the message names.

### q-human-file — `tsconfig-answer` cannot change, and the command library renders from the encoded answer alone. So the render cannot tell a legacy run from a per-configuration one. How do `prune`'s and `raise`'s human lines name the file they wrote (`tsconfig-baseline.json` on the legacy path, the configuration's own file otherwise), and how is the `!` line printed?

- run-says — The run says, through the command library's `say` (stdout, before the verdict), the `!` line and the whole human block of `prune` and `raise`, built from the decision, which knows the file: the header, the rows, and raise's closing `git commit … -- <file>` line. The render keeps check's and init's lines; init's file is in its answer's `written.file` — abandons: One pure render per answer, and a quiet `--json`: under `--json`, said lines become `note` lines on stderr, which `prune --json` and `raise --json` callers never got before. And the prune and raise blocks are tested through the run, not through the pure render.
- rule-only — The render names the file from the answer's `config` by the naming rule, and the run says only the `!` line — abandons: Truthful human lines on the legacy path for this cycle: a legacy prune or raise of `tsconfig.test.json` prints `tsconfig.test-baseline.json` while it writes `tsconfig-baseline.json`. holdline's own `prune-tsconfig` step would print that at every gate until the maintainer splits.

Recommendation: run-says — A line that names a file the command did not write is the kind of false report a guardrail cannot afford, and holdline's own gate would show it for the whole cycle. The `--json` answer stays byte-identical, and stderr notes are additive. The cost is a little rendering in the run for two commands.

---

## phase-01 — tsconfig-baseline 0.3.0, read at both stamps {#phase-01-format}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Above the default effort: the phase changes a format's frozen history, adds a writer for a released stamp that must match 0.2.0 byte for byte, and must keep every tsconfig suite and holdline's own legacy gates green.

The `tsconfig-baseline` format takes the stamp 0.3.0: one configuration, named under `config`, with entries keyed by `option`. The released 0.1.0 shape stays frozen and is read, upgraded. Every tsconfig command keeps holdline 0.2.0's behaviour byte for byte: it still reads and writes `tsconfig-baseline.json` only, and writes it at the 0.1.0 stamp. This is the base the per-configuration phases build on, and it keeps holdline's own legacy gates green.

### Detailed instructions

- Before changing any code, create `src/cli/tsconfigLegacy.test.ts`: the golden expectations of the legacy path, recorded from the code as it stands, which is holdline 0.2.0. In a scratch repository (helpers of `src/cli/testing/tsconfigProject.ts` and `src/adapters/testing/fixtureRepository.ts`), commit a project shaped like holdline's own: `tsconfig.json`, a `tsconfig.test.json` that extends it, a `tsconfig.site.json`, and a `tsconfig-baseline.json` written by the current `holdline.write` listing the three configurations. `tsconfig.json` and `tsconfig.test.json` each hold `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck` with reason `debt`; `tsconfig.site.json` holds none. Make the options of `tsconfig.json` such that one entry is stale. Run, without and with `--json`, `check --base HEAD` for each configuration, then the prune chain (`prune --base HEAD` for `tsconfig.json`, then `--project tsconfig.test.json`, then `--project tsconfig.site.json`). For each call, record its exit, stdout, stderr and `--json` answer, and the bytes of `tsconfig-baseline.json` after each prune, as literal expectations in the test. Run the test so it passes on the unchanged code. Every later step of this phase keeps it passing unchanged.
- Create `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts` on the pattern of `src/contracts/frozen/tsconfig-answer/v0.2.0.ts`: import only `effect` and `import type { TsconfigBaselineV010 } from "./v0.1.0.js"`. Export `TsconfigBaselineV030 = Schema.Struct({ config: Schema.String, entries: Schema.Array(Schema.Struct({ option: Schema.String, reason: Schema.String })) })`, documenting `config` as the configuration's path from the folder holdline runs in, with `/` and no leading `./`. Export `upgrade(value: typeof TsconfigBaselineV010.Type)`. When `value.configs` is exactly `["tsconfig.json"]` and every entry's `config` is `tsconfig.json`, it returns `{ config: "tsconfig.json", entries: value.entries.map(({ option, reason }) => ({ option, reason })) }`. Otherwise it returns `value` whole (`{ configs, entries }`). Export the upgraded type as the union of the two (this is q-upgraded-legacy's recommended `keep-whole`). Write the file's header comment in the style of the other frozen modules.
- Edit `src/contracts/tsconfigBaseline.ts` on the pattern of `src/contracts/tsconfigAnswer.ts`. Set the stamp to `0.3.0`, take the shape from the new module, and export `tsconfigBaselineV010: FrozenDefinition<typeof TsconfigBaselineV010, …upgraded union…>` with stamp `0.1.0` and the new module's `upgrade`. Set the `$comment` to `Written by holdline: the compiler options this configuration keeps looser than the strictest, each with its reason. Turn an option on and run \`holdline tsconfig prune\` to remove its entry; only the maintainer adds one, by hand, with its reason.` Export the body type (`TsconfigBaselineFile`, the 0.3.0 value) and the upgraded union type for the core. Edit `src/contracts/holdline.ts` to register `kit.written({ ...tsconfigBaseline, frozen: [kit.frozen(tsconfigBaselineV010)] })`, as `tsconfig-answer` is registered.
- In `src/contracts/tsconfigBaseline.ts`, also export `writeTsconfigBaselineV010(value: typeof TsconfigBaselineV010.Type): string`. It writes the 0.1.0 shape with `$schema` set to `https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-baseline.schema.json`, `$comment` set to the 0.1.0 text verbatim (`Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run \`holdline tsconfig prune\` to remove its entry; only the maintainer adds one, by hand, with its reason.`), and the key order and serialisation that `holdline.write` uses. Read `src/contracts/formats.ts` and reuse its serialiser if one is exported; otherwise reproduce it exactly. Encode with the frozen shape, so the output is validated. Its bytes must equal what the 0.2.0 `holdline.write("tsconfig-baseline", value)` wrote: capture one such text as a literal in a test before switching the definition.
- Run `pnpm gen:json-schemas` to regenerate `json/tsconfig-baseline.schema.json`. Never edit `json/` by hand.
- Core, with no behaviour change. In `src/core/tsconfig/baseline.logic.ts`, `readBaseline` keeps returning the existing model `TsconfigBaseline { configs, entries }`. Map a parse result to that model this way:
    - a 0.3.0 value, or an upgraded single value, `{ config, entries }`, becomes `{ configs: [config], entries: entries with config }`;
    - an upgraded legacy value `{ configs, entries }` is taken as is.
    The duplicate-entries refusal and the ordering are unchanged. `init.command.ts`, `prune.command.ts` and `raise.command.ts` write `writeTsconfigBaselineV010(model)` in place of `holdline.write("tsconfig-baseline", …)`, so every written file stays byte-identical to 0.2.0's. Keep `BASELINE_FILE` and every message as they are.
- Test fixtures: in `src/cli/testing/tsconfigProject.ts`, `baselineOf(configs, entries)` writes through `writeTsconfigBaselineV010`, so every existing CLI suite keeps exercising 0.2.0 files. Do the same everywhere else a test writes `holdline.write("tsconfig-baseline", { configs, … })`: core tests, `src/cli/testing/tsconfigRaiseProject.ts`, and `src/contracts/tsconfigFormats.test.ts`, whose 0.1.0 tests become frozen-read tests. In `src/contracts/oxlintFormats.test.ts`, the descriptor of `tsconfig-baseline` now has stamp `0.3.0`. Do not change any expectation of the existing CLI suites: they are the legacy regression net.
- In `src/contracts/tsconfigFormats.test.ts`, add the 0.3.0 tests named in the test strategy. Follow the patterns of the existing format tests (`src/contracts/formats.property.test.ts`, `src/contracts/testing/fixtureFormats.ts`) for generators and seeds.
- If the release rehearsal tests (`src/release/testing/`) or the door tests (`src/contracts/door.test.ts`) expect `tsconfig-baseline` at 0.1.0, update them to the 0.3.0 stamp, as the baseline-raise run did for the answers. Never edit `release.test.ts`, `history.lock.json`, `src/contracts/history*.test.ts` or `src/contracts/testing/history.ts`, which are protected. If the history check refuses the new module, read its message and fix the module, not the check.
- Never edit `src/contracts/frozen/tsconfig-baseline/v0.1.0.ts` or any other released module.

### Planned files to create

- `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts`
- `src/cli/tsconfigLegacy.test.ts`

### Planned files to edit

- `src/contracts/tsconfigBaseline.ts`
- `src/contracts/holdline.ts`
- `src/contracts/tsconfigFormats.test.ts`
- `src/contracts/oxlintFormats.test.ts`
- `json/tsconfig-baseline.schema.json`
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
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/init.command.test.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/cli/testing/tsconfigRaiseProject.ts`
- `src/cli/testing/tsconfigPruneProject.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `src/release/testing/freezing.test.ts`
- `src/release/testing/scratchRelease.ts`

### Boundary contracts

Producer: src/contracts (the format). Consumer: src/core/tsconfig. `holdline.parse["tsconfig-baseline"]` answers either the current 0.3.0 value `{ config, entries: { option, reason }[] }` (`upgradedFrom: null`), or, for a 0.1.0 file, the upgraded union: the single form `{ config: "tsconfig.json", entries }`, or the legacy form `{ configs, entries: { config, option, reason }[] }` kept whole. `writeTsconfigBaselineV010` is the only way the core writes the 0.1.0 shape. Consumer: `@lbdremy/holdline/schemas` readers see the new stamp and the union.

### Test strategy

- a 0.3.0 value round-trips through write and parse unchanged, with the 0.3.0 stamp URL and the new $comment second — small · property · parse(write(v)) equals v on a fixed seed · in-phase
- a 0.1.0 file listing only tsconfig.json is read as tsconfig.json's value with upgradedFrom 0.1.0, every option and reason kept — small · example · the expected upgraded value · in-phase · ac-legacy-single
- every other 0.1.0 file (several configurations, configs empty, an entry of another configuration) is returned whole by the upgrade — small · table · the 0.1.0 value unchanged · in-phase
- writeTsconfigBaselineV010 writes the bytes holdline 0.2.0 wrote for the same value — small · example · the text captured from holdline.write before the switch · in-phase
- check and the prune chain over a three-configuration legacy repository answer, print and write exactly as holdline 0.2.0 does — medium · example · the golden exits, outputs, answers and file bytes recorded from the unchanged code · in-phase · ac-legacy-cycle
- the existing tsconfig CLI and core suites pass with unchanged expectations over 0.1.0 fixtures — medium · example · the suites' existing expectations · in-phase

### Implementation order

1. Write and pass src/cli/tsconfigLegacy.test.ts on the unchanged code, and capture one 0.2.0-written text as a literal.
2. Create the v0.3.0 module (shape, upgrade, union type).
3. Switch the definition in tsconfigBaseline.ts and holdline.ts, and add writeTsconfigBaselineV010.
4. Run pnpm gen:json-schemas.
5. Adapt baseline.logic.ts's reading and the three writers in the core.
6. Switch the test fixtures to the 0.1.0 writer and add the format tests.

### Excluded scope

- Any per-configuration file, file naming or routing (phase-02, phase-04).
- The `!` warning (phase-05) and `holdline tsconfig split` (phase-06).
- Any change to `tsconfig-answer`, to messages, or to help texts.
- phax.json, package.json, `wirings.test.ts`, `history.lock.json`, any released frozen module, any `*-baseline.json`.

### Verification

src/cli/tsconfigLegacy.test.ts passes with the expectations recorded before any code changed. The existing tsconfig suites pass with unchanged expectations. `json/tsconfig-baseline.schema.json` is the regenerated 0.3.0 schema, and src/contracts/jsonSchemas.test.ts holds it fresh. The history check accepts `v0.3.0.ts` as the opened version's module.

### Expected handoff content

- The exact exports of `src/contracts/frozen/tsconfig-baseline/v0.3.0.ts` (shape, `upgrade`, union type name) and of `src/contracts/tsconfigBaseline.ts` (`tsconfigBaselineV010`, `writeTsconfigBaselineV010`, the body and upgraded types).
- How `readBaseline` in `src/core/tsconfig/baseline.logic.ts` maps each parse result.
- The fixture helpers in `src/cli/testing/tsconfigProject.ts` and what each writes.
- The scenario of `src/cli/tsconfigLegacy.test.ts`, confirming its expectations were recorded before any code changed.
- Every file touched outside the planned lists, with the reason.
- If the protected-path lift for `v0.3.0.ts` was not in place, say so and stop, without working around it.

### Commit subject

`feat(tsconfig): define tsconfig-baseline 0.3.0 and read both stamps`

### Commit body

tsconfig-baseline takes the opened version's stamp, 0.3.0: one configuration named under `config`, entries keyed by `option`. The new module src/contracts/frozen/tsconfig-baseline/v0.3.0.ts exports the shape and the upgrade from 0.1.0. A file listing only tsconfig.json becomes that configuration's value, and any other 0.1.0 file is kept whole.

The commands keep holdline 0.2.0's behaviour byte for byte. The core reads both stamps into its existing model and writes through writeTsconfigBaselineV010, at the 0.1.0 stamp. Golden expectations recorded from the unchanged code in src/cli/tsconfigLegacy.test.ts hold that. JSON Schemas regenerated.

---

## phase-02 — init and check in each configuration's own file {#phase-02-init-check}

**Recommended model:** claude-opus-5-5
**Recommended effort:** medium
**Assignment reason:** A stronger model: the phase designs the per-configuration routing (own or legacy path, projections, refusals) across core, composition and adapters, which no code shows yet, and that phase-04 and phase-06 then reuse.

`holdline tsconfig init` and `check` hold each configuration in its own baseline file, named after it. `init` writes the named configuration's file at 0.3.0 and no other file, and refuses a configuration already held. `check` refuses a configuration that is not held or whose file names another configuration, and judges growth on that file alone. A configuration new since the base counts as growth. A base whose `tsconfig-baseline.json` is a legacy baseline is read per configuration. Over a legacy baseline in the working copy, both commands behave exactly as holdline 0.2.0.

### Detailed instructions

- Create `src/core/tsconfig/configBaseline.logic.ts`, the per-configuration file model, pure logic with no IO.
    - `baselineFileFor(project: string): string`: the normalised project path with its final `.json` replaced by `-baseline.json`, or with `-baseline.json` appended when it does not end in `.json`. So `tsconfig.json` → `tsconfig-baseline.json`, `tsconfig.test.json` → `tsconfig.test-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`, and `tsconfig` → `tsconfig-baseline.json`.
    - `LEGACY_FILE = "tsconfig-baseline.json"`.
    - A classification of a parsed `tsconfig-baseline` text: `own { config, entries }` for a 0.3.0 value or an upgraded single 0.1.0 value, or `legacy { configs, entries }` for an upgraded legacy value. Read both through `holdline.parse`, keeping the existing `baseline-unreadable` and `duplicate-entries` refusals; reuse `readBaseline` of baseline.logic.ts or extend it.
    - The projection that turns an own file into the existing `TsconfigBaseline` model `{ configs: [config], entries with config }`, and the one that turns a legacy file into the named configuration's slice: its entries for the configuration, and `configs` holding it when listed, empty otherwise.
    - A routing function that takes the texts of `tsconfig-baseline.json` and of the named configuration's own file in the starting state, and the project. It answers one of: `{ path: "legacy", baseline }` (the whole legacy model, for the 0.2.0 logic); `{ path: "own", file, baseline | null }` (the projection, or `null` when the own file is missing); or a refusal.
    - The routing rules follow the Technical arbitrations. A legacy `tsconfig-baseline.json` gives the legacy path, unless the own file is another file that also exists: then the routing refuses `duplicate-entries` with a message that names both files and says to finish the split by removing one (q-both-files, recommended `refuse`). A `tsconfig-baseline.json` that cannot be read is ignored when it is not the named configuration's own file. An own file whose `config` is not the project is refused `not-listed`, with a message that names the file and both configurations (§5.4).
- Ports: in `src/core/tsconfig/check.query.ts` and `init.command.ts`, the working copy's baseline text is read by file, `baselineText: (file: string) => Effect<string | null>`, and the base by ref and file, `baselineAtBase: (ref: string, file: string) => Effect<BaselineAtBase>`. Update `src/cli/tsconfig.composition.ts` to give them through `readBaseline(file)` and `baselineAt(ref, file)`. `raise` shares `workingFor` in the composition. If its port's type changes, make raise.command.ts call it with `BASELINE_FILE`, which keeps its behaviour; prune and raise move to their own files in phase-04.
- `init`, starting from the working copy. On the legacy path, keep exactly the current logic: it lists the configuration in the legacy file and writes it with `writeTsconfigBaselineV010`. On the own path:
    - When the own file exists, refuse in this order: `not-listed` for a file naming another configuration, then `already-listed`. The `already-listed` message names the file and `holdline tsconfig prune`, for example `tsconfig.test-baseline.json already holds tsconfig.test.json; \`init\` runs once per configuration. Run \`holdline tsconfig prune\` to lower it.`
    - Otherwise, write the configuration's options as today, then the own file `holdline.write("tsconfig-baseline", { config: project, entries: accepted options with reason debt, ordered by option })`. Nothing else is written.
    - The answer's `written.file` is the own file.
- `Decision.writes` items in `src/core/tsconfig/config.reader.ts` gain `kind: "baseline" | "config"`. The composition's `writeFile` dispatches on `kind` (`writeBaseline` or `writeConfigFile`) instead of comparing with `BASELINE_FILE`. Update the writes in prune.command.ts and raise.command.ts with `kind: "baseline"` too. A baseline in a subfolder is written at `packages/a/tsconfig-baseline.json`, through `path.join(cwd, file)` as `writeBaseline` already does.
- `check`, starting from the working copy. On the legacy path, keep exactly the current logic: whole-file growth, and messages naming `tsconfig-baseline.json`. On the own path:
    - When the own file is missing, refuse `no-baseline`: `no <file> to compare <project> with: list it once with \`holdline tsconfig init\` (<pipe>).`
    - Otherwise, judge the configuration against the own file's projection, as today.
    - Growth is judged against the base's projection for this configuration only:
      - the base's own file, when it exists there, refused `not-listed` when it names another configuration;
      - else the base's `tsconfig-baseline.json` when it is a legacy baseline, projected to the configuration's slice (§5.15);
      - else the empty baseline.
    - So a configuration that the base does not hold reports `grownConfigs: [project]` and every entry `new-entry` (§5.9). Another configuration's file never enters the comparison (§5.10).
    - A base that names no commit is refused as today.
- Update the help texts and flag descriptions of `check` and `init` in `src/cli/tsconfig.command.ts`, and the `--project` description and group summary where they name `tsconfig-baseline.json`. Say each configuration's own baseline file, named after it (`tsconfig.test.json` → `tsconfig.test-baseline.json`), and that a 0.2.0 baseline listing several configurations is still read for this cycle. Leave the help of `prune` and `raise` to phase-04. Then run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Test fixtures: add to `src/cli/testing/tsconfigProject.ts` a helper that writes a configuration's own 0.3.0 file (`ownBaselineOf(config, entries)` through `holdline.write`) and a way to build a split project with several configurations. Keep `baselineOf` as the 0.1.0 writer.
- Export from `src/core/tsconfig/index.ts` only what the composition or the command line uses, because knip --production --strict refuses unused exports.
- Keep `src/cli/tsconfigLegacy.test.ts` and every existing suite passing with unchanged expectations.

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
- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/testing/tsconfigProject.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/raise.command.ts`
- `src/adapters/system/baselineFile.ts`
- `src/cli/tsconfigCheck.test.ts`
- `src/cli/tsconfigInit.test.ts`
- `src/cli/tsconfigGrowth.test.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/main.test.ts`

### Boundary contracts

Command line → core: the composition gives `check` and `init` the working copy's baseline text by file and the committed baseline by ref and file. The core decides which files to read (`baselineFileFor(project)` and `tsconfig-baseline.json`) and returns `Decision { answer, writes: { file, kind, text }[] }`. Core → contracts: reads through `holdline.parse["tsconfig-baseline"]`, writes the own path with `holdline.write` (0.3.0) and the legacy path with `writeTsconfigBaselineV010`. The `tsconfig-answer` shape is unchanged. `grownConfigs` holds at most the named configuration, and `grown` holds only its entries.

### Test strategy

- baselineFileFor derives every file of the spec's terminology, a ./-prefixed project and a path without .json — small · table · the spec §4 and §6 mapping · in-phase
- the routing picks the legacy path, the own path, or a refusal for every combination of legacy, single, 0.3.0, missing and unreadable files — small · table · the routing table of the Technical arbitrations · in-phase
- init of ./tsconfig.test.json and of packages/a/tsconfig.json each writes its own 0.3.0 file naming its configuration, and tsconfig-baseline.json is unchanged — medium · example · the written files' parsed values and tsconfig-baseline.json's bytes · in-phase · ac-init-names
- init of a configuration already held exits 2 already-listed naming holdline tsconfig prune and changes no file — medium · example · exit, refusal reason and every file's bytes · in-phase · ac-init-once
- a tsconfig.test-baseline.json copied from tsconfig-baseline.json is refused for tsconfig.test.json, naming the file and both configurations, and nothing is written — medium · example · exit 2 and the message's names · in-phase · ac-foreign-file
- check of a configuration with no own file in a split project exits 2 naming tsconfig.e2e-baseline.json and holdline tsconfig init — medium · example · exit and the refusal message · in-phase · ac-not-held
- a configuration whose own file the base lacks is reported as new configuration with every entry new, in human and --json output, exit 1 — medium · example · the human rows and grownConfigs and grown of the answer · in-phase · ac-new-config
- growth in tsconfig.test-baseline.json fails only tsconfig.test.json's check, tsconfig.json's passing with nothing grown — medium · example · both exits and their lines · in-phase · ac-growth-own
- check of tsconfig.json over a 0.1.0 file listing only tsconfig.json reports its stale entry with no legacy treatment — medium · example · the no longer needed rows and the answer · in-phase · ac-legacy-single
- check in a split project against a legacy base judges the named configuration's slice of the base only — medium · example · nothing grown for an unchanged slice, new for an added entry · in-phase
- a legacy tsconfig-baseline.json listing a configuration beside that configuration's own file is refused duplicate-entries naming both files — small · example · the refusal reason and message · in-phase
- init and check over a legacy working copy keep the golden 0.2.0 expectations — medium · example · src/cli/tsconfigLegacy.test.ts and the existing suites unchanged · in-phase · ac-legacy-cycle

### Implementation order

1. configBaseline.logic.ts and its table tests.
2. The file-parametrised ports and the write kind in config.reader.ts.
3. init's own path, then check's own path and its base projection.
4. The composition, then the help texts, then the usage spec and reference.
5. The end-to-end tests in src/cli/tsconfigPerConfig.test.ts.

### Excluded scope

- `prune` and `raise` on the own path, and their human lines (phase-04).
- The `!` warning line (phase-05).
- `holdline tsconfig split` (phase-06).
- The docs pages (phase-07), except the generated `docs/cli/reference.md`.
- holdline's own `tsconfig-baseline.json`, phax.json, package.json, `wirings.test.ts`.

### Verification

The end-to-end tests in src/cli/tsconfigPerConfig.test.ts run the CLI in scratch git repositories, a configuration in a subfolder included. src/cli/tsconfigLegacy.test.ts and every existing tsconfig suite pass with unchanged expectations. `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated and match the help, as src/cli/main.test.ts checks.

### Expected handoff content

- The exports of `src/core/tsconfig/configBaseline.logic.ts` (`baselineFileFor`, `LEGACY_FILE`, the classification, the projections, the routing function and its result type), with signatures.
- The new port signatures of `CheckInputs` and `InitInputs`, and the `kind` on `Decision.writes`.
- The refusal reason and message chosen for each case: missing own file, foreign file, legacy beside own.
- The fixture helpers added to `src/cli/testing/tsconfigProject.ts`.
- What phase-04 must still change in `prune.command.ts` and `raise.command.ts`.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): hold init and check in each configuration's own baseline file`

### Commit body

Each configuration's exceptions live in its own baseline file, named after it: tsconfig.test.json's in tsconfig.test-baseline.json, packages/a/tsconfig.json's in packages/a/tsconfig-baseline.json. init writes only the named configuration's file, at 0.3.0, and refuses a configuration already held. check refuses a configuration not held, or a file naming another configuration, and judges growth on the configuration's own file. A configuration new since the base counts as growth. A legacy base is read per configuration.

Over a legacy tsconfig-baseline.json listing several configurations, both commands behave exactly as holdline 0.2.0. Usage spec and CLI reference regenerated.

---

## phase-03 — Review the per-configuration pattern {#phase-03-review}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium
**Mode:** interactive

The run stops so that the maintainer can review how phase-02 holds a configuration in its own file, and correct the pattern before phase-04 repeats it for `prune` and `raise` and phase-06 reuses it for `split`.

### Detailed instructions

- Review `src/core/tsconfig/configBaseline.logic.ts`: the naming rule `baselineFileFor`, the classification of a parsed file (own, single 0.1.0, legacy), the projection into the 0.2.0 model, and the routing between the legacy path and the own path.
- Review the refusals: their order, reason and message for a missing own file (`no-baseline`), a file naming another configuration (`not-listed`), a legacy file beside an own file (`duplicate-entries`), and `already-listed`. phase-04 repeats them for HEAD and the base in `prune` and `raise`.
- Review the ports by file in `check.query.ts` and `init.command.ts`, the `kind` on `Decision.writes`, and the composition in `src/cli/tsconfig.composition.ts`. phase-04 gives `prune` and `raise` the same shape.
- Review the end-to-end test style of `src/cli/tsconfigPerConfig.test.ts` and the fixture helpers in `src/cli/testing/tsconfigProject.ts`. phase-04's chain tests and phase-06's split tests reuse them.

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
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/tsconfigPerConfig.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Test strategy

- (none)

### Implementation order

1. Read configBaseline.logic.ts, then check.query.ts and init.command.ts, then the composition and the tests.

### Excluded scope

- Any new behaviour: prune, raise, the warning and split belong to later phases.

### Verification

The person's corrections, if any, pass the gate when the run resumes. The routing table and the refusals match the plan's Technical arbitrations, or the handoff records where the maintainer changed them.

### Expected handoff content

- What the maintainer changed in the pattern (naming, routing, refusals, ports, test helpers), file by file, or that nothing changed.
- Anything phase-04 and phase-06 must do differently from the plan because of it.

### Commit subject

`refactor(tsconfig): apply the review of the per-configuration pattern`

### Commit body

Applies the maintainer's corrections to the per-configuration baseline pattern of init and check, before prune, raise and split repeat it.

---

## phase-04 — prune and raise in each configuration's own file {#phase-04-prune-raise}

**Recommended model:** claude-opus-5-5
**Recommended effort:** medium
**Assignment reason:** A stronger model: beyond repeating phase-02's routing, the phase moves prune's and raise's human lines into the run, a mechanism no command uses yet, and must keep their stdout byte-identical while proving order-independence over git.

`holdline tsconfig prune` and `raise` read and write only the named configuration's own baseline file. Chained prunes of several configurations from the same base then keep every drop in any order, and raises of several configurations need no commit between them. Prune still starts from the commit and never reads the working copy. A legacy base is read per configuration. Over a legacy baseline at HEAD, both behave exactly as holdline 0.2.0. Their human lines name the file they actually wrote.

### Detailed instructions

- Read phase-02's and phase-03's handoffs first, and reuse `src/core/tsconfig/configBaseline.logic.ts`: `baselineFileFor`, the classification, the projections and the routing. Give `PruneInputs` and `RaiseInputs` the same file-parametrised ports as `check`: `baselineAtBase(ref, file)` or `baselineAt(file)` for HEAD, and `baselineText(file)` for raise's working copy.
- `prune`, starting from HEAD (§5.13). Route on HEAD's `tsconfig-baseline.json` and HEAD's own file. On the legacy path, keep exactly the current logic and the 0.1.0 writer. On the own path:
    - HEAD's own file is the ceiling: missing → `no-baseline`, naming the file at HEAD; naming another configuration → `not-listed`.
    - The base's projection for the configuration comes from the base's own file, or else the configuration's slice of a legacy `tsconfig-baseline.json` at the base (§5.15).
    - A base that holds neither, or whose legacy file does not list the configuration, is refused as today (`no-baseline` or `not-listed`, naming the file at the base). A base naming no commit gives `base-unresolved`.
    - Then `prunedBaseline(baseProjection, headProjection, { config, stale })` as today. Write only the own file, at 0.3.0: `{ config: project, entries: [{ option, reason }] }` with the base's reasons.
    - The working copy is never read (§5.6).
- `raise`, starting from HEAD. On the legacy path, keep exactly the current logic. On the own path:
    - HEAD's own file: missing → `no-baseline`, `HEAD holds no <file>: write the first one with \`holdline tsconfig init --project <project>\`.`; naming another configuration → `not-listed`.
    - Raise HEAD's projection as today.
    - The working copy compared is the named configuration's own file only, through `workingCopyOf`: `baseline-modified` only when that file differs from both HEAD's and the raise (§5.11). Its message names the file: `<file> differs from HEAD's: commit it, or restore it (\`git restore <file>\`), then raise.`
    - Write only the own file, at 0.3.0, when the working copy is HEAD's.
- A 0.1.0 `tsconfig-baseline.json` listing only `tsconfig.json` is `tsconfig.json`'s own file (§5.12). Its prune and raise go the own path and rewrite it at 0.3.0, with `config: "tsconfig.json"` and every other entry and reason kept.
- `Decision` (src/core/tsconfig/config.reader.ts) gains `baselineFile: string`: the file the command started from and writes. That is `tsconfig-baseline.json` on the legacy path, and the own file on the own path, also on a refusal once known. Set it in all four use cases.
- Human lines, per q-human-file's recommended `run-says`. Move `prunedLines` and `raisedLines` of `src/cli/tsconfig.render.ts` to take the file as an argument, and remove the render's `BASELINE_FILE` constant. In `src/cli/tsconfig.command.ts`, after `prune` or `raise` decides and its files are written, and only when the run was not refused, `say` those lines, built from the answer and `decision.baselineFile`: prune's `✓ pruned <file> from <base>: <config>, N dropped` and its rows; raise's header (or `nothingRaisedLine(<file>, …)`), its rows, its `!` gone rows, and `raisedClosingLines({ tool: "tsconfig", file, counts })`. `renderTsconfigAnswer` then no longer prints the pruned or raised lines. For `tsconfig.json` the stdout text stays byte-identical to today's, and the golden test of src/cli/tsconfigLegacy.test.ts must pass unchanged. Check the exact semantics of `say` in src/commands/contract/command.ts (`RunContext.say`): stdout at once, a `note` line on stderr under `--json`.
- Update the help texts and flag descriptions of `prune` and `raise` in `src/cli/tsconfig.command.ts` to name the configuration's own file, and say that a legacy baseline is pruned and raised as before. Then run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Create `src/cli/tsconfigChain.test.ts`, end to end through the CLI over scratch git repositories, for the acceptance criteria named in the test strategy. The incident's repository is a split project whose `tsconfig-baseline.json` and `tsconfig.test-baseline.json` at HEAD each hold `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck` as `debt`, and whose `tsconfig.site-baseline.json` holds none. `tsconfig.test.json` extends `tsconfig.json`, which now sets `erasableSyntaxOnly: true`, and the pipes carry the matching resolved configuration. For the order criterion, run the chain in each of the six orders, each from a fresh checkout of HEAD (reset the working files between orders with the fixture, never through this repository's git), and compare the three files' bytes across orders. Include a configuration in a subfolder in at least one chain.
- Keep every existing suite and src/cli/tsconfigLegacy.test.ts passing with unchanged expectations. Adapt only tests that assert the render's output for prune and raise directly (src/cli/tsconfig.render.test.ts), because those lines move to the run.

### Planned files to create

- `src/cli/tsconfigChain.test.ts`

### Planned files to edit

- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/core/tsconfig/raise.command.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/init.command.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/configBaseline.logic.test.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/index.ts`
- `src/cli/lines.contract.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/testing/tsconfigPruneProject.ts`
- `src/cli/testing/tsconfigRaiseProject.ts`
- `src/cli/tsconfigPrune.test.ts`
- `src/cli/tsconfigPruneRefusals.test.ts`
- `src/cli/tsconfigRaise.test.ts`
- `src/cli/tsconfigRaiseRefusals.test.ts`
- `src/cli/main.test.ts`

### Boundary contracts

Command line → core: the composition gives `prune` the committed baselines by ref and file, and gives `raise` HEAD's by file and the working copy's by file. The core returns `Decision { answer, writes: { file, kind, text }[], baselineFile }`. Command → human output: the run says prune's and raise's lines from the answer and `baselineFile`, while the render keeps check's and init's lines. The `tsconfig-answer` shape and its `--json` document are unchanged.

### Test strategy

- the incident's chain of three prunes exits 0 each, names its own file, drops erasableSyntaxOnly from both files, keeps the two debt entries, leaves tsconfig.site-baseline.json unchanged, and a check of each reports nothing no longer needed — medium · example · the files' parsed values, the printed lines and the checks' output · in-phase · ac-incident-chain
- the three written files are byte-identical across the six orders of the chain — medium · metamorphic · the bytes of the first order's files · in-phase · ac-chain-order
- prune of tsconfig.test.json erases an uncommitted entry and an uncommitted reason, and leaves tsconfig-baseline.json byte for byte — medium · example · HEAD's entries and reasons, and the untouched file's bytes · in-phase · ac-prune-from-commit
- raises of tsconfig.json then tsconfig.test.json with no commit between both exit 0, each writing its own file only, and a hand-edited tsconfig.test-baseline.json is then refused baseline-modified — medium · example · exits, refusal reason and each file's entries · in-phase · ac-raise-chain
- prune from a legacy origin/main reads tsconfig.test.json's slice there, dropping isolatedDeclarations, with tsconfig-baseline.json unchanged — medium · example · the written file's entries and the untouched file's bytes · in-phase · ac-prune-legacy-base
- prune of a 0.1.0 tsconfig.json-only baseline writes it at 0.3.0 with config tsconfig.json, every other entry and reason kept — medium · example · the written file's stamp, config and entries · in-phase · ac-legacy-single
- a legacy prune or raise of tsconfig.test.json names tsconfig-baseline.json in its human lines, and an own one names tsconfig.test-baseline.json — medium · example · the exact header and git commit lines · in-phase
- prune and raise refuse a missing own file at HEAD or the base and a file naming another configuration with no-baseline and not-listed, writing nothing — small · table · the refusal reasons and the empty writes · in-phase
- prune and raise over a legacy HEAD keep the golden 0.2.0 expectations — medium · example · src/cli/tsconfigLegacy.test.ts and the existing suites unchanged · in-phase · ac-legacy-cycle

### Implementation order

1. The ports by file and `Decision.baselineFile`.
2. prune's own path and its core tests.
3. raise's own path and its core tests.
4. The composition.
5. The said human lines in the command and the render's split.
6. The help texts, usage spec and reference.
7. src/cli/tsconfigChain.test.ts.

### Excluded scope

- The `!` warning line (phase-05).
- `holdline tsconfig split` (phase-06).
- The docs pages (phase-07), except the generated `docs/cli/reference.md`.
- package.json's tsconfig scripts, phax.json's prune-tsconfig step, `wirings.test.ts`, holdline's own baseline.

### Verification

src/cli/tsconfigChain.test.ts runs the incident's chain, its six orders, the uncommitted-entry prune, the raise chain and the legacy-base prune through the CLI in scratch git repositories. src/cli/tsconfigLegacy.test.ts and every existing tsconfig suite pass unchanged. `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated.

### Expected handoff content

- The final signatures of `PruneInputs`, `RaiseInputs` and `Decision` (with `baselineFile`).
- The functions in `src/cli/tsconfig.render.ts` that build prune's and raise's lines for a given file, and where the command says them.
- How a legacy run is told from an own run in `Decision`, so phase-05 can add the `!` line at the same place.
- The scenarios of `src/cli/tsconfigChain.test.ts`.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): prune and raise each configuration's own baseline file`

### Commit body

prune and raise read and write only the named configuration's baseline file. Chained prunes from the same base keep every drop in any order, and raises of several configurations need no commit between them. prune still starts from the base capped by HEAD and never reads the working copy. A legacy base is read per configuration, and a 0.1.0 baseline of tsconfig.json alone is rewritten at 0.3.0.

The human lines name the file actually written: the run says prune's and raise's lines, because the unchanged tsconfig-answer cannot carry the file. Over a legacy HEAD, both commands behave exactly as holdline 0.2.0. The incident's chain and its six orders are tested end to end.

---

## phase-05 — Warn over a legacy baseline {#phase-05-legacy-warning}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

When a tsconfig command runs over a legacy baseline (a 0.1.0 `tsconfig-baseline.json` listing any configuration other than `tsconfig.json`), its human output starts with a `!` line naming `tsconfig-baseline.json` and `holdline tsconfig split`. Everything else stays as holdline 0.2.0 does: the exit, the `--json` answer and the written file. A split project, and a 0.1.0 baseline of `tsconfig.json` alone, print no such line.

### Detailed instructions

- `Decision` in `src/core/tsconfig/config.reader.ts` gains `legacy: boolean`: true when the use case took the legacy path. That is the working copy's `tsconfig-baseline.json` for `init` and `check`, and HEAD's for `prune` and `raise`, as phase-02 and phase-04 route it. A refusal met after the routing keeps it, and a refusal met before the routing (stdin, the named configuration, the version) has `legacy: false`. Set it in `check.query.ts`, `init.command.ts`, `prune.command.ts` and `raise.command.ts`, and in `refuse.query.ts` if it builds a `Decision`.
- In `src/cli/tsconfig.command.ts`, when `decision.legacy` is true, `say` the line `! tsconfig-baseline.json holds several configurations: run \`holdline tsconfig split\` once, so chained prunes keep every drop` before any other line of the run, in all four commands. Keep the text as one exported constant in `src/cli/tsconfig.render.ts`. Under `--json`, the command library makes it a `note` line on stderr, and the answer on stdout is unchanged.
- Extend `src/cli/tsconfigLegacy.test.ts`, the golden test phase-01 recorded. Every human output of its `check` and prune-chain calls now starts with the `!` line, and nothing else in it changes: exits, `--json` answers, written bytes and the rest of stdout. Add the assertion that no file other than `tsconfig-baseline.json` is created. Add `raise` and `init` cases over the legacy repository, asserting the `!` line.
- Add the negative cases: a split project, and a 0.1.0 `tsconfig-baseline.json` listing only `tsconfig.json`, print no `!` line for `check` and `prune`.

### Planned files to create

- (none)

### Planned files to edit

- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/init.command.ts`
- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/raise.command.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfigLegacy.test.ts`

### Optional files that may be edited

- `src/core/tsconfig/refuse.query.ts`
- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/core/tsconfig/init.command.test.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfigPerConfig.test.ts`
- `src/cli/tsconfigChain.test.ts`

### Boundary contracts

Core → command: `Decision.legacy` says whether the run took the legacy path. Command → human output: the `!` line is said first, on stdout without `--json` and as a stderr note with it. The `--json` answer is unchanged.

### Test strategy

- over holdline's three-configuration legacy layout, every check and prune call, with and without --json, exits, answers and writes exactly as 0.2.0, each human output adds the ! line, and no other baseline file is created — medium · example · the golden expectations recorded in phase-01 plus the ! line · in-phase · ac-legacy-cycle
- init and raise over a legacy baseline print the ! line first — medium · example · the first stdout line · in-phase
- a 0.1.0 baseline of tsconfig.json alone prints no ! line on check or prune — medium · example · stdout holds no line starting with ! · in-phase · ac-legacy-single
- a split project prints no ! line on any command — medium · example · stdout holds no line starting with ! · in-phase

### Implementation order

1. `Decision.legacy` in the core and its four use cases.
2. The said line in the command.
3. The golden test's extension and the negative cases.

### Excluded scope

- `holdline tsconfig split` itself (phase-06).
- Any change to the legacy path's decisions, answers or files.
- Refusing a legacy baseline, which is a later cycle's spec.

### Verification

src/cli/tsconfigLegacy.test.ts asserts the `!` line on every human output over the legacy layout, and holds the exits, `--json` answers and written bytes recorded in phase-01. The negative cases show no `!` line for a split project or a 0.1.0 baseline of `tsconfig.json` alone. holdline's own gate output now shows the line, which is expected.

### Expected handoff content

- Where `Decision.legacy` is set, and the constant holding the `!` line.
- The cases added to `src/cli/tsconfigLegacy.test.ts`.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): warn over a legacy baseline that holds several configurations`

### Commit body

A tsconfig command running over a 0.2.0 tsconfig-baseline.json that lists several configurations now prints `! tsconfig-baseline.json holds several configurations: run holdline tsconfig split once …` first. Under --json the line is a stderr note. The exit, the --json answer and the written file stay exactly as holdline 0.2.0's, as the golden test recorded before the format change shows. A split project, and a 0.1.0 baseline of tsconfig.json alone, print no warning.

---

## phase-06 — holdline tsconfig split {#phase-06-split}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Above the default effort: the first tsconfig command with no tsconfig-answer, declaring its own errors and exits, and the first that removes a file.

`holdline tsconfig split` rewrites a legacy `tsconfig-baseline.json` in the working copy into one 0.3.0 baseline file per listed configuration, keeping every entry and reason. It removes `tsconfig-baseline.json` when the legacy file does not list `tsconfig.json`, and refuses rather than overwrite. After a split, each configuration's `check --base` against the legacy base reports nothing grown.

### Detailed instructions

- Create `src/core/tsconfig/split.command.ts`, a use case over ports for the working copy: `baselineText(file)` and an existence test by file (`baselineExists` of src/adapters/system/baselineFile.ts). It decides:
    - Read `tsconfig-baseline.json` through phase-02's classification in `src/core/tsconfig/configBaseline.logic.ts`.
    - Missing → refuse: `no tsconfig-baseline.json to split`.
    - Unreadable or duplicate entries → refuse with that refusal's message.
    - A 0.3.0 file or a 0.1.0 file of `tsconfig.json` alone → refuse: `tsconfig-baseline.json lists only tsconfig.json: there is nothing to split`.
    - Legacy → for each listed configuration in `configs` order (sorted as written), the target `baselineFileFor(config)`. When any target other than `tsconfig-baseline.json` already exists, refuse, naming the first such file: `<file> already exists: split writes it from tsconfig-baseline.json; remove it or finish the split by hand`.
    - Otherwise, the writes: each target at 0.3.0, `holdline.write("tsconfig-baseline", { config, entries: that configuration's entries as { option, reason }, ordered by option })`, with `entries: []` for a configuration with none. Then the removal of `tsconfig-baseline.json` when `configs` does not include `tsconfig.json`.
    - Every refusal writes and removes nothing (§5.18).
    - Return a decision listing, per configuration, its file and its entry count, plus the source stamp (`0.1.0`), the writes and the removal.
- Adapter: add `removeBaseline(file, cwd)` to `src/adapters/system/baselineFile.ts` (an `Effect.sync` `rmSync`; a failure is a defect, as for writes).
- Command: add `split` to the group in `src/cli/tsconfig.command.ts` with `defineCommand`. It takes no stdin, no `--project` and no `--base`, and declares no output contract (no `--json` answer, a spec non-goal). Its refusals are declared errors with exit 2, and their text goes on stderr as `✗ <message>`; follow the command library's `exits`, `errors` and `texts` in src/commands/contract/command.ts. Write the help (what it reads, what it writes, what it removes, the refusals, exit codes 0 and 2) and the example `holdline tsconfig split`. Wire its ports in `src/cli/tsconfig.composition.ts`, and run its writes, then its removal, as the other commands do. Export the use case from `src/core/tsconfig/index.ts`.
- Lines, in `src/cli/tsconfig.render.ts`:
    - `✓ split tsconfig-baseline.json (0.1.0) into N files, every entry and reason kept`;
    - then one row per configuration, its columns aligned with `columns` of src/cli/lines.contract.ts: `<config>  <file>  N entries` (`1 entry` in the singular, through `counted`);
    - then `→ format them as the project does, protect and prune each in your wiring, and commit them`.
- Run `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Create `src/core/tsconfig/split.command.test.ts` (decisions over fake ports) and `src/cli/tsconfigSplit.test.ts`, end to end through the CLI in scratch git repositories, for the acceptance criteria in the test strategy. For the split criterion, build holdline's own layout: the legacy `tsconfig-baseline.json` with three configurations, `tsconfig.json` and `tsconfig.test.json` each holding three `debt` entries, committed at HEAD and as `origin/main`. Use the fixture's way of naming a base; see how src/cli/tsconfigGrowth.test.ts or the fixture repository sets one. Run `split`, then, with no commit, `check --base origin/main` for each of the three configurations with its resolved configuration piped.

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
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/main.test.ts`
- `src/cli/usage.command.test.ts`

### Boundary contracts

Command line → core: the composition gives `split` the working copy's baseline text by file and an existence test by file. The core returns the files to write, the file to remove and the per-configuration rows, or a refusal. Core → contracts: reads through `holdline.parse["tsconfig-baseline"]` (the legacy value kept whole, per q-upgraded-legacy) and writes with `holdline.write` at 0.3.0. Adapter: `removeBaseline(file)` is the only new filesystem effect.

### Test strategy

- split of holdline's three-configuration layout writes three 0.3.0 files naming their configurations, with three debt entries each for tsconfig.json and tsconfig.test.json and entries [] for tsconfig.site.json, and each check --base origin/main then exits 0 with nothing grown and no ! line — medium · example · the files' parsed values and the three checks' exits and lines · in-phase · ac-split
- split of a legacy file listing only tsconfig.test.json and tsconfig.site.json writes their two files and removes tsconfig-baseline.json — medium · example · the files present after the run · in-phase · ac-split-removes
- split beside an existing tsconfig.test-baseline.json, and split in a split project, each exit 2 naming the file or saying there is nothing to split, every file byte for byte as before — medium · example · exits, messages and every file's bytes · in-phase · ac-split-refuses
- a split keeps exactly the legacy file's entries and reasons, partitioned by configuration, for any legacy value — small · property · the union of the written entries, each tagged with its file's config, equals the legacy entries, on a fixed seed · in-phase
- split refuses a missing, unreadable or duplicate-entry tsconfig-baseline.json and writes nothing — small · table · the refusal message and empty writes · in-phase

### Implementation order

1. split.command.ts and its core tests over fake ports.
2. removeBaseline in the adapter.
3. The command, its lines, the composition and the export.
4. The usage spec and reference.
5. src/cli/tsconfigSplit.test.ts.

### Excluded scope

- A `--json` answer for split, and any change to `tsconfig-answer`.
- Splitting holdline's own `tsconfig-baseline.json`, which is the maintainer's, after the merge.
- Formatting the written files, and any wiring (package.json, phax.json, `wirings.test.ts`).
- The docs pages (phase-07), except the generated `docs/cli/reference.md`.

### Verification

src/cli/tsconfigSplit.test.ts runs split and the three follow-up checks against a legacy `origin/main` in a scratch repository, plus the removal and both refusal cases. The split's property test holds on a fixed seed. `holdline.usage.kdl` and `docs/cli/reference.md` list `holdline tsconfig split`.

### Expected handoff content

- The signature of the split use case and its ports, the command's exit codes, and its exact lines and refusal texts.
- `removeBaseline`'s signature.
- Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): add holdline tsconfig split`

### Commit body

holdline tsconfig split rewrites a 0.2.0 tsconfig-baseline.json that lists several configurations into one 0.3.0 file per configuration, keeping every entry and reason, with entries [] for a configuration with none. It removes tsconfig-baseline.json when the legacy file does not list tsconfig.json. It refuses, writing and removing nothing, when there is nothing to split or a file it would write already exists. After a split, check --base against the legacy base reports nothing grown for each configuration. Usage spec and CLI reference regenerated.

---

## phase-07 — Docs: one baseline file per configuration {#phase-07-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The docs say that each TypeScript configuration has its own baseline file, named after it, so that prunes and raises of several configurations chain with no commit between them. They show the phax step listing each file, and how a project upgrading from 0.2.0 runs `holdline tsconfig split` once. The 0.3.0 release notes state the break and the wiring to change.

### Detailed instructions

- `docs/tsconfig.md` (spec §11):
    - Reader: a maintainer, or the agent in their project, holding several configurations and wiring check, prune and raise by hand or in a phax run.
    - Replace the one-file wording with: each configuration's exceptions in its own file, named after it (`tsconfig.json` → `tsconfig-baseline.json`, `tsconfig.test.json` → `tsconfig.test-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`), and every command reading and writing only the file of the configuration `--project` names.
    - Show the 0.3.0 file shape, `config` and entries by `option`.
    - Remove the advice to commit each raise before the next.
    - Show the example: after `tsconfig.json`, which `tsconfig.test.json` extends, turns `erasableSyntaxOnly` on, one prune per configuration prints `✓ pruned tsconfig-baseline.json …` and `✓ pruned tsconfig.test-baseline.json …`, then `git status` shows both files modified.
    - Show the phax before-gate step: one pipe per configuration, `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`, and `protectedWrites` listing the three files.
    - Say that a root `*-baseline.json` protected glob covers root configurations, and that a configuration in a subfolder needs its own protected path (q-name's accepted loss).
    - Add a section for projects upgrading from 0.2.0: the `!` line, `holdline tsconfig split` once (its lines and refusals), then format, protect and prune each file and commit before the next prune, because a prune over a HEAD that still holds the legacy file rewrites it.
    - Describe the refusals: a configuration not held, a file naming another configuration, a legacy file beside a configuration's own file.
- `docs/against-the-base.md`: TypeScript growth is judged on the named configuration's own file only. A configuration whose file the base lacks is newly listed growth, and a base with a legacy file is read per configuration. `raise` needs no commit between configurations. Replace the whole-file sentence.
- `docs/formats.md`: `tsconfig-baseline` is at 0.3.0, one configuration per file, named under `config`. A 0.1.0 file listing only `tsconfig.json` is read as that configuration's file. Any other 0.1.0 file is returned whole by the upgrade (the union `@lbdremy/holdline/schemas` readers narrow on `config` or `configs`), read and written as in 0.2.0 for this cycle, and split with `holdline tsconfig split`. Update any table or example naming the stamp or `configs`.
- `docs/index.mdx`, and `README.md` and `docs/get-started.md` wherever they name `tsconfig-baseline.json` as the one file of every configuration or show `configs`: name the configuration's own file instead. Leave a page that does not name it untouched.
- `docs/releases/0.3.0.md` (it holds only the title today):
    - Add the user-visible change: one baseline file per TypeScript configuration, so chained prunes keep every drop; the 0.3.0 `tsconfig-baseline` shape; `holdline tsconfig split`; and the `!` line over a 0.2.0 baseline listing several configurations, which still works this cycle.
    - Say how to split, and the wiring to change: one protected write and one oxfmt argument per file.
    - Leave out the list of the formats that changed stamp, which the cut appends (docs/release.md).
- Write in the docs' existing voice: short sentences, the reader's task first. Run no generator; `docs/cli/reference.md` is already regenerated.

### Planned files to create

- (none)

### Planned files to edit

- `docs/tsconfig.md`
- `docs/against-the-base.md`
- `docs/formats.md`
- `docs/index.mdx`
- `docs/releases/0.3.0.md`

### Optional files that may be edited

- `README.md`
- `docs/get-started.md`

### Test strategy

- (none)

### Implementation order

1. docs/tsconfig.md.
2. docs/against-the-base.md and docs/formats.md.
3. docs/index.mdx, README.md and docs/get-started.md where they name the file.
4. docs/releases/0.3.0.md.

### Excluded scope

- holdline's own wiring: phax.json, package.json's tsconfig scripts, `wirings.test.ts` and `tsconfig-baseline.json`, which are the maintainer's follow-up after the merge.
- Any code change.

### Verification

`pnpm format:check` passes over the edited pages. Every command line, file name and printed line that the pages show matches what phases 02 to 06 implemented: the prune and split lines, the `!` line and the refusals, read from src/cli/tsconfig.render.ts and the tests. No page still tells the reader to commit each raise before the next, or that TypeScript growth is judged on the whole file.

### Expected handoff content

- The pages changed and the sections added.
- Any deviation from the planned file lists, with the reason.
- For the maintainer's follow-up pull request after the merge, in this order:
  1. At holdline's root, run `holdline tsconfig split` (from source: `pnpm holdline tsconfig split`). It rewrites `tsconfig-baseline.json` at 0.3.0 for `tsconfig.json` and writes `tsconfig.site-baseline.json` and `tsconfig.test-baseline.json`, and removes nothing, because the legacy file lists `tsconfig.json`.
  2. Run `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`.
  3. In phax.json's `prune-tsconfig` step, set the last command to `pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json` and `protectedWrites` to `["tsconfig-baseline.json", "tsconfig.site-baseline.json", "tsconfig.test-baseline.json"]`. The three prune pipes are unchanged.
  4. In package.json's `tsconfig:prune`, end with `oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json`.
  5. In `wirings.test.ts`, expect `prune-tsconfig`'s protected writes to be exactly those three files. The gate's five holdline commands are unchanged.
  6. Commit all of this together. Then check that `check --base origin/main` for each configuration passes with no `!` line.
  7. If phax.json's `src/contracts/frozen/**` glob was narrowed for this run (q-frozen-lift), restore it.

### Commit subject

`docs(tsconfig): one baseline file per configuration`

### Commit body

docs/tsconfig.md says that each configuration's exceptions live in its own file, named after it, so that chained prunes and raises keep every change. It shows the incident's chain, the phax step with one protected write per file, and the upgrade from 0.2.0 with holdline tsconfig split. docs/against-the-base.md judges TypeScript growth per configuration. docs/formats.md describes tsconfig-baseline 0.3.0 and how a 0.1.0 file is read. The 0.3.0 release notes state the break and the wiring to change.
