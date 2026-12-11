---
status: Completed
source-spec: docs/specs/2612110932-baseline-raise.md
completes-spec: true
approved:
  date: 2026-12-11
  baseline: "3081253"
---
# Baseline raise

Adds `holdline oxlint raise`, `holdline knip raise` and `holdline tsconfig raise`. After a rule is turned on, each one accepts everything the code already has past the baseline committed at HEAD. It keeps every entry and reason, names the entries the code no longer has, writes only the baseline file, and ends by printing the `git commit -m '<subject>' -- <file>` line for the maintainer to run. All three tools ship in one run and one pull request, a stated departure from 'one tool per pull request', as shrink-against-base did. The answers (`check-answer`, `knip-answer`, `tsconfig-answer`) change at the opened version 0.2.0, following docs/formats.md 'Changing a format': new modules `src/contracts/frozen/<format>/v0.2.0.ts`, each exporting its shape and the `upgrade` from 0.1.0. The released 0.1.0 modules, `history.lock.json` and every `*-baseline.json` stay untouched.

Phase order keeps the `standard` gate green at every phase. The gate runs `knip --production --strict` against an empty knip-baseline.json, so every export a phase adds must be reached from the command line in that same phase. So the shared adding logic ships with its first consumer, `holdline oxlint raise` (phase-02). An interactive review (phase-03) follows, so the maintainer can correct the raise's pattern (use case, refusal order, text) before the Knip (phase-04) and TypeScript (phase-05) raises repeat it. The docs come last (phase-06). Every phase that adds a command regenerates `holdline.usage.kdl` and `docs/cli/reference.md`, which src/cli/main.test.ts holds fresh. Every phase that changes a format shape regenerates `json/`, which src/contracts/jsonSchemas.test.ts holds fresh.

Git stays read-only. `raise` reads HEAD's baseline through the existing `baselineAt("HEAD", file)` of src/adapters/system/git.ts, and the working copy through `readBaseline` of src/adapters/system/baselineFile.ts. No adapter gains a write through git. Every test that needs git runs in a scratch repository it creates (src/adapters/testing/fixtureRepository.ts), never in this repository. This includes the test that runs the printed `git commit` line. No dependency is added; property tests use the `fast-check` the project already has, on a fixed seed.

Protected paths a phase plans to edit, for the maintainer's pre-run lift (restored by the commit after the merge):

- `src/contracts/frozen/**` (phax.json `protectedPaths`). phase-01 creates `src/contracts/frozen/check-answer/v0.2.0.ts`, `src/contracts/frozen/knip-answer/v0.2.0.ts` and `src/contracts/frozen/tsconfig-answer/v0.2.0.ts`, the 0.2.0 shapes docs/formats.md 'Changing a format' requires. The lift is narrowed so the released `v0.1.0.ts` modules stay protected (see the open question q-lift). guardrails.test.ts names the seven `v0.1.0.ts` files one by one and needs no edit, because each still matches a protected glob.

No other protected path is edited: not phax.json, the tsconfigs, the tools' configurations, `.github/`, `history.lock.json` (the cut locks 0.2.0), nor any `*-baseline.json`. No package script, wiring or before-gate step runs `raise`.

## Gate profile

`standard`

## Required commands

- `pnpm gen:json-schemas`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`

All three are already granted in `security.agentCommands` of phax.json. They regenerate `json/` after a shape changes (phase-01), and `holdline.usage.kdl` and `docs/cli/reference.md` after a command is added (phase-02, phase-04, phase-05). No change to the phax security configuration is needed.

## Technical arbitrations

- The shared adding logic ships with `holdline oxlint raise` (phase-02), not in a phase of its own. The gate's `knip --production --strict` fails on any export no production entry reaches, and the baseline accepts none. Loss accepted: phase-02 is larger than one surface.
- The shared part, in `src/core/baseline/raise.logic.ts`, is the Oxlint counted raise (as prune's lowering is shared there) plus the working-copy decision every tool uses. Knip and TypeScript compute what they add and what is gone in their own modules, from their existing `compare`/`unaccepted`/`staleEntries`, as their prune does. Loss accepted: three call sites of the working-copy decision, each with its own entry text.
- The working copy is decoded with the tool's own baseline parse and compared with HEAD's and the raised baseline as an order-insensitive set of entry texts (key, count, reason; for TypeScript, also the `configs` list in order). It equals the raised one: left untouched, write nothing. It equals HEAD's: write the raised baseline. Otherwise (absent, unparsable, duplicate entries, anything else): refuse `baseline-modified`. The raised comparison goes first, so a raise with nothing past leaves an unchanged file untouched.
- Refusal reasons at 0.2.0: `baseline-modified` is added to each answer's closed list. `no-baseline` is reused when HEAD holds no baseline, including when HEAD names no commit. TypeScript's unlisted configuration reuses `not-listed`, its message naming `holdline tsconfig init --project <path>`.
- `no-git` is refused by the command before its use case runs, as `prune` is today (src/cli/base.command.ts), through a new helper for commands that read only HEAD. `raise` takes no `--base`, and the program's preflight does not require one for it.
- Knip's `raise` refuses `uncovered-type` for HEAD's entries whose issue type no report reports, as `prune` does. Otherwise such an entry would be named gone when Knip simply did not look. This applies spec §5.7 to the one baseline-versus-report refusal prune has.
- Oxlint text: the header and the commit subject always carry both counts (`N added, M raised`, even when M is 0). Knip and TypeScript carry `N added` only. The `[, M raised]` of r-next is read as 'for Oxlint'.
- `raised.reason` is the reason given to every added entry its directives give no reason for: the `--reason` text, or `debt`. With `--reason`, it overrides directives' reasons too (§5.12). The Oxlint header names this reason and does not count entries that took a directive's own reason. Loss accepted: that count is visible only in the file.
- The short commit in the text is the first 7 characters of the full hash `baselineAt` resolves, as `baseText` in src/cli/lines.contract.ts already does. The subject is single-quoted for the shell, with any `'` written `'\''`.
- One interactive review phase (phase-03) follows the Oxlint raise, because phases 04 and 05 repeat its use case, refusal order and text.

## Arbitrated questions

### q-lift — How narrow is the pre-run lift of `src/contracts/frozen/**` that lets phase-01 create the three `v0.2.0.ts` answer modules?

- answer-folders — Replace `src/contracts/frozen/**` for this run by `src/contracts/frozen/*/v0.1.0.ts` plus the four folders this change does not touch: `src/contracts/frozen/oxlint-baseline/**`, `src/contracts/frozen/knip-baseline/**`, `src/contracts/frozen/knip-report/**`, `src/contracts/frozen/tsconfig-baseline/**` — abandons: A one-line lift: the pre-run commit and the restoring one each replace one glob with five, which the maintainer must write and later restore exactly.
- released-only — Replace `src/contracts/frozen/**` for this run by `src/contracts/frozen/*/v0.1.0.ts` only — abandons: Keeping the baseline formats out of reach: a phase agent could create `src/contracts/frozen/oxlint-baseline/v0.2.0.ts` and change a baseline format that the spec says does not change. The history check accepts that as the opened version's stamp, so only review would catch it.

Recommendation: answer-folders — This is a security boundary: the lift widens what a phase may write. The narrower lift opens only the three answer folders the spec changes. The released 0.1.0 modules and the untouched formats' folders stay protected, at the cost of a few extra globs in two maintainer commits.

Decision: answer-folders — by operator (Rémy Loubradou), 2026-12-11
Why: Open only the three answer folders; the released modules and the untouched formats stay protected. Advocate: The strongest case for released-only: it is a one-glob replacement that the maintainer can write and restore without error, it keeps every released module protected, and a stray baseline-format module would still be visible in the pull request's review. Principles: C2, C4. Reversibility: cheap. Revised: none. Phase: phase-01.

### q-untouched — Does a `raise --json` answer say whether the run wrote the file or left it untouched (spec §10, left open)?

- no-key — No such key. `raised.added` and `raised.raised` non-empty mean the file differs from HEAD's and is the maintainer's to commit; whether holdline rewrote the bytes is not said — abandons: Telling a rerun that left the formatted file as it was from a run that wrote it: a script that formats the file after holdline writes cannot tell whether formatting is needed.
- written-flag — A `written: boolean` inside `raised`, true when the run wrote the file — abandons: A 0.2.0 shape that carries only what the spec compares: the frozen answer pins a fact about bytes, which the spec says are never compared, and every later stamp must keep it.

Recommendation: no-key — A reader needs to know whether there is something to commit, and the added and raised lists already say so. A formatter is idempotent, so running it whether or not holdline wrote costs nothing. A key added to a shape that freezes at the cut is cheap to add later and costly to remove.

Decision: no-key — by operator (Rémy Loubradou), 2026-12-11
Why: added and raised already say whether there is something to commit; a key frozen at the cut is costly to remove. Advocate: The strongest case for written-flag: the JSON answer is read by machines, and a `written` boolean states outright what the run did to the file, so a script formats only when holdline wrote and never has to infer it. Principles: C1, C5. Reversibility: cheap. Revised: none. Phase: phase-01.

## Decision log

- 2026-12-11 q-lift decided answer-folders — operator (Rémy Loubradou)
- 2026-12-11 q-untouched decided no-key — operator (Rémy Loubradou)

---

## phase-01 — The answers carry the raise at 0.2.0 {#phase-01-answers-at-0-2-0}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`check-answer`, `knip-answer` and `tsconfig-answer` move to stamp 0.2.0. Each accepts `command: "raise"`, the refusal reason `baseline-modified` and a `raised` key, and still reads every 0.1.0 answer by upgrading it. Their JSON Schemas under `json/` are regenerated. No command answers a raise yet.

### Detailed instructions

- Follow docs/formats.md 'Changing a format' for each of the three answer formats. Never edit a released `src/contracts/frozen/*/v0.1.0.ts`, nor `history.lock.json`.
- Create `src/contracts/frozen/check-answer/v0.2.0.ts`. Its text must be self-contained, because the history lock digests the module's own text and sees nothing it imports. So copy the whole 0.1.0 shape's text into it rather than spreading `CheckAnswerV010.fields`, then change it: add `"baseline-modified"` to the refusal reasons; add `"raise"` to `command`; add `raised: Schema.optionalKey(Schema.Struct({ from: Schema.Struct({ ref: Schema.String, commit: Schema.String }), reason: Schema.String, added: Schema.Array(Counted), raised: Schema.Array(Counted), gone: Schema.Array(Counted) }))`, with doc comments in the style of the 0.1.0 module. Export the shape as `CheckAnswerV020`. Update the module's header comment: 0.2.0 adds `raise`; a released shape is never edited.
- In the same module export `upgrade(older: typeof CheckAnswerV010.Type): typeof CheckAnswerV020.Type`, which returns the 0.1.0 value unchanged. Every 0.1.0 answer is a 0.2.0 answer: `raised` is optional and the literal lists only grew, so no fact needs the unknown marker. Its comment says so. Import the 0.1.0 shape type-only (`import type { CheckAnswerV010 } from "../check-answer/v0.1.0.js"`), as the history check's comment allows ('the type of the frozen shape it upgrades from'). If `steme audit` refuses that import from the `frozen` scope, type the parameter with `typeof CheckAnswerV020.Type` instead: every 0.1.0 value satisfies it, and the module then imports only `effect`.
- Create `src/contracts/frozen/knip-answer/v0.2.0.ts` the same way: a full copy of the 0.1.0 text plus `"baseline-modified"`, `"raise"` and `raised: Schema.optionalKey(Schema.Struct({ from: Schema.Struct({ ref: Schema.String, commit: Schema.String }), reason: Schema.String, added: Schema.Array(Reasoned), gone: Schema.Array(Reasoned) }))`. Export `KnipAnswerV020` and the identity `upgrade`.
- Create `src/contracts/frozen/tsconfig-answer/v0.2.0.ts` the same way: `"baseline-modified"`, `"raise"`, and `raised: Schema.optionalKey(Schema.Struct({ from: Schema.Struct({ ref: Schema.String, commit: Schema.String }), reason: Schema.String, added: Schema.Array(Schema.Struct({ option: Schema.String, reason: Schema.String })), gone: Schema.Array(Schema.Struct({ option: Schema.String, reason: Schema.String })) }))`. Export `TsconfigAnswerV020` and the identity `upgrade`.
- If the open question q-untouched was decided `written-flag`, also add `written: Schema.Boolean` inside each `raised` struct. With `no-key`, the recommendation, add nothing.
- In `src/contracts/checkAnswer.ts`, `src/contracts/knipAnswer.ts` and `src/contracts/tsconfigAnswer.ts`: set `stamp: "0.2.0"`, take `shape` from the 0.2.0 module, derive the exported answer type from it, and list the 0.1.0 shape as frozen with the 0.2.0 module's `upgrade`. The type parameter `U` becomes the answer type. `kit.frozen` is only reachable inside `defineFormats`. If a standalone definition cannot build its `FrozenShape`, build the frozen entries where holdline.ts calls `kit.written(...)`, passing `{ ...checkAnswer, frozen: [kit.frozen({ stamp: "0.1.0", shape: CheckAnswerV010, upgrade })] }`. Touch `src/contracts/formats.ts` only if neither way type-checks. Update each definition's header comment (current stamp 0.2.0, 0.1.0 frozen).
- Run `pnpm gen:json-schemas` to regenerate `json/check-answer.schema.json`, `json/knip-answer.schema.json` and `json/tsconfig-answer.schema.json`.
- Update the tests that pin the answers' stamp at 0.1.0. src/contracts/oxlintFormats.test.ts lists the seven written formats with their stamps: `check-answer`, `tsconfig-answer` and `knip-answer` become 0.2.0. src/cli/oxlintInit.test.ts (around line 226) reads an `init --json` answer back as `check-answer` at 0.1.0, which becomes 0.2.0. Fix any other test the gate finds pinning an answer's stamp, never a baseline's.
- Add, in src/contracts/oxlintFormats.test.ts, src/contracts/knipFormats.test.ts and src/contracts/tsconfigFormats.test.ts, one test per answer format. First, a document stamped with the format's 0.2.0 URL, with `command: "raise"`, a `raised` key shaped as above, and once with `refused: { reason: "baseline-modified", message }`, is read by `holdline.parse["<format>"]` as `{ ok: true, stamp: "0.2.0" }`; a `raised` holding an unknown key is refused `invalid`. Second, a document stamped with the 0.1.0 URL (an ordinary `prune` answer) reads ok, and its upgraded value equals its body.
- Change no command, use case or renderer. Their code keeps compiling because the shapes only grew. If an exhaustive switch over `command` or a refusal reason fails to compile, add the `raise`/`baseline-modified` case with the smallest change (an optional file).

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
- `src/cli/knipInit.test.ts`
- `src/cli/tsconfigInit.test.ts`
- `src/cli/oxlintCheck.test.ts`
- `src/cli/oxlintPrune.test.ts`
- `src/cli/knipPrune.test.ts`
- `src/cli/tsconfigPrune.test.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/core/knip/answer.logic.ts`
- `src/core/tsconfig/answer.logic.ts`

### Boundary contracts

Producer: the `contracts` scope (the format definitions and the `frozen` modules). Consumers: the core's answer builders and the CLI's `verdicts.contract.ts`, which stamps every answer with `holdline.parse["<format>"].url`. Stable shape: each answer type gains an optional `raised` key, `"raise"` in `command` and `"baseline-modified"` in `refused.reason`. Nothing is removed, so every existing producer still type-checks. The `frozen` scope imports only `effect` (steme standard).

### Test strategy

- each answer format reads a 0.2.0 raise answer with its `raised` key and a `baseline-modified` refusal, and refuses an unknown key inside `raised` — small · example · holdline.parse result: ok at stamp 0.2.0, or invalid with its path · in-phase · ac-json
- a 0.1.0-stamped answer of each format still reads and upgrades to the same value — small · example · the upgraded value equals the 0.1.0 body · in-phase · ac-json
- the released 0.1.0 shapes are unchanged and the current stamps are the opened version's, with their modules — small · example · the existing history check over history.lock.json reports no failure · in-phase
- json/ holds the regenerated 0.2.0 JSON Schemas of the three answers — small · example · the existing staleJsonSchemaFiles check reports nothing · in-phase · ac-json

### Implementation order

1. The three v0.2.0 frozen modules, shape then upgrade.
2. The three format definitions (and holdline.ts if the frozen entries are built there).
3. `pnpm gen:json-schemas`.
4. The stamp-pinning tests, then the new format tests.

### Excluded scope

- Any `raise` command, use case or text (phase-02, phase-04, phase-05).
- The baseline formats (`oxlint-baseline`, `knip-baseline`, `tsconfig-baseline`) and `knip-report`: they keep their shape and stamp 0.1.0.
- `history.lock.json` and the released `v0.1.0.ts` modules.
- docs/formats.md (phase-06).

### Verification

`holdline.parse["check-answer"].stamp` is "0.2.0" and its `url` names `@0.2.0`, likewise for the Knip and TypeScript answers. A `holdline oxlint prune --json` run's `$schema` now names 0.2.0, with the same keys as before. src/contracts/history.test.ts passes unchanged.

### Expected handoff content

The exact export names of the three 0.2.0 modules (`CheckAnswerV020`, `KnipAnswerV020`, `TsconfigAnswerV020`, each with `upgrade`), and the `raised` shape of each answer as written. Where the frozen entries are built (the definitions or holdline.ts). Whether the type-only import of the 0.1.0 shape passed `steme audit`. Which q-untouched option was applied. Every test file whose stamp was updated, and any deviation from the planned file lists, with the reason.

### Commit subject

`feat(contracts): carry raise in the answers at 0.2.0`

### Commit body

check-answer, knip-answer and tsconfig-answer move to the opened version's stamp, 0.2.0, as docs/formats.md 'Changing a format' says. Each new frozen module holds the whole shape: the 0.1.0 one plus `command: "raise"`, the refusal reason `baseline-modified` and an optional `raised` key (the commit started from, the added entries' reason, the added, raised for Oxlint, and gone entries). Each exports the upgrade from 0.1.0, the identity, since every 0.1.0 answer is a 0.2.0 one. The released 0.1.0 modules and history.lock.json are untouched; json/ is regenerated.

---

## phase-02 — holdline oxlint raise {#phase-02-oxlint-raise}

**Recommended model:** claude-opus-5-5
**Recommended effort:** medium
**Assignment reason:** The phase designs what no code in the repository shows yet: the working-copy decision against HEAD's and the raised baseline, the shared adding logic, a command reading only HEAD, and a multi-section text. It crosses core/baseline, core/oxlint and the CLI, and sets the pattern phases 04 and 05 repeat.

`holdline oxlint raise [--reason <text>] [--json]` starts from the oxlint-baseline.json committed at HEAD. It adds every finding past it and raises every count below what the code has, keeping every entry and reason. It names the entries the code no longer has, writes only the file (or leaves it untouched when it already holds the raise), and ends with the line to format and the `git commit` command to copy. The shared adding logic and working-copy decision land here, with their first consumer.

### Detailed instructions

- Read the 0.2.0 `check-answer` shape in src/contracts/frozen/check-answer/v0.2.0.ts (phase-01): `command: "raise"`, refusal reason `baseline-modified`, and `raised: { from: { ref, commit }, reason, added, raised, gone }`, whose rows are `{ file, rule, kind, baseline, found }`.
- Shared pure logic, new file src/core/baseline/raise.logic.ts, exported through src/core/baseline/index.ts. (1) `raiseCounted<K>(found: readonly Found<K>[], entries: readonly Entry<K>[], reasonOf: (found: Found<K>) => string)` returns `{ entries, added, raised, gone }`. `entries` holds every given entry, ordered, with its reason unchanged and its count raised to the found count when that is higher, plus one added entry for each found key with count above 0 and no entry, with count = found and reason = `reasonOf(found)`. `added` lists the added entries as rows `{ baseline: 0, found }`; `raised` lists the entries whose count went up, `{ baseline: old, found }`; `gone` lists the entries found 0 times, `{ baseline: count, found: 0 }`. It never lowers, drops or relabels. An entry found fewer times but not 0 is neither raised nor gone (q-above). Build on `compare` from compare.logic.ts where it helps. (2) `type WorkingCopy = "as-raised" | "as-head" | "modified"`, and `workingCopyOf<E>(working: readonly E[] | null, head: readonly E[], raised: readonly E[], textOf: (entry: E) => string): WorkingCopy`. `null` (absent, unparsable, duplicate entries) is `modified`. The comparison is an order-insensitive multiset of `textOf` strings. The raised set is checked first, then HEAD's, then `modified`.
- Factor init's reason rule (the directives' reasons joined by `; `, or `debt` when there are none) out of `initialEntries` in src/core/baseline/entries.logic.ts into an exported `initialReason(found)`, which `initialEntries` and the Oxlint raise both use. Export it through src/core/baseline/index.ts.
- Use case, new file src/core/oxlint/raise.command.ts, exported from src/core/oxlint/index.ts with its `RaiseInputs`. `RaiseInputs extends CodeInputs` with `reason: string | null` (the `--reason` text, `null` when not given), `baselineAtHead: () => Effect.Effect<BaselineAtBase>` and `baselineText: () => Effect.Effect<string | null>` (the working copy). It refuses in prune's order and writes nothing on any refusal. (a) `readReportAndFiles(inputs, "raise")`. (b) HEAD's baseline not `text` (missing, or HEAD names no commit) is refused `no-baseline` with the message `HEAD holds no oxlint-baseline.json: write the first one with \`holdline oxlint init\`.` (c) `entriesOf(text, "oxlint-baseline.json at \`HEAD\`")` refusals pass through (`baseline-unreadable`, `duplicate-entries`). (d) `foundIn` gives `{ found, ruleless }`. (e) `raiseCounted(found, head, (f) => inputs.reason ?? initialReason(f))`. (f) Working copy: `baselineText()`, decoded with the same `entriesOf`; `null` or a refusal is `null`. Then `workingCopyOf` with `textOf` = file, rule, kind, count and reason. `modified` is refused `baseline-modified` with the message `oxlint-baseline.json differs from HEAD's: commit it, or restore it (\`git restore oxlint-baseline.json\`), then raise.` `as-raised` writes nothing (`write: null`). `as-head` writes `holdline.write("oxlint-baseline", { entries })`.
- The answer, via `answerWith`: `tool: "oxlint"`, `command: "raise"`, `past: []`, `stale: []`, `unreasoned: []`, `ruleless` (non-empty makes `ok` false and the exit 1, the file still written, as for init), `baseline: sizeOf(raised entries)`, and `raised: { from: { ref: "HEAD", commit: <full hash from baselineAtHead> }, reason: inputs.reason ?? "debt", added, raised, gone }`. If q-untouched was decided `written-flag`, set `raised.written` to whether the decision writes.
- Command line, src/cli/base.command.ts: add a helper for commands that read only HEAD, such as `headBase(git: GitPresence | undefined): Based<null>`. It returns `ok` when git answers, and otherwise the refusal `no-git` with the message `` `raise` reads the baseline committed at HEAD: <NO_GIT_TEXT[cause]> ``. `raise` is not added to the `BASED` set: it takes no `--base`, and the preflight must not require one. Extend src/cli/base.command.test.ts for the helper and for a `raise` call passing the preflight without `--base`.
- src/cli/oxlint.command.ts: add `raiseCommand` to the `oxlint` group, after `prune`. `OxlintInputs` gains `raise: (reason: string | null) => RaiseInputs`. Flags: `reason: Schema.optionalKey(<a string that is not empty after trim>)`, annotated with identifier `text` and a description saying it is the reason of every added entry, raised entries keeping theirs. An empty or whitespace-only `--reason` must end with exit 64 and write nothing. Use the flag schema's rejection, which the command library maps to 64 like any bad option. If the library lets the check carry its message, make it read `error: option '--reason <text>' needs a text`. Write the help in the voice of the `prune` help: reads Oxlint's report on stdin and the oxlint-baseline.json committed at HEAD; adds what is past, raises counts, keeps every entry and reason, names entries found 0 times; refuses with 2 and writes nothing when the working copy differs from both HEAD's and the raise; exits 0 once written or left untouched, 1 when a directive names no rule, 2 on a refusal, 64 on an empty `--reason`; never stages or commits. Example: `${PIPE} raise`. The run is `headBase(preflight)`, then `raise(inputs.raise(flags.reason ?? null))` or `refuse("raise", refusal)`, through `answeredWith`.
- src/cli/oxlint.composition.ts: `raise: (reason) => ({ ...code, reason, baselineAtHead: () => baselineAt("HEAD", BASELINE_FILE), baselineText: () => readBaseline(BASELINE_FILE) })`. No new adapter, and no git call beyond `baselineAt`.
- Shared text, src/cli/lines.contract.ts (renderers may not import one another). Add: `shortCommit` (reuse `baseText`'s 7 characters); `shellQuoted(text)`, single quotes with `'` written `'\''`; `raisedClosingLines({ tool, file, subject })` returning `→ format <file> as the project does; \`check --base\` reports the raise as grown until it lands on the base` followed by `  git commit -m <shellQuoted(subject)> -- <file>`; and a `nothingRaisedLine(file, commit)` returning `✓ nothing past <file> at HEAD (<short>): nothing raised`. The subject is `chore(<tool>): raise <file>, <counts>`, one line, no body. The text never prints `git add` or a push.
- src/cli/oxlint.render.ts: add the raise's lines to `renderAnswer`, printed when `answer.raised` is present (a refused run still prints nothing on stdout). When `added` or `raised` is non-empty: header `✓ raised oxlint-baseline.json from HEAD (<short>): N added, M raised, the added with the reason \`<raised.reason>\``, then one aligned row per added entry (`file rule kind 0 → n, new`) and per raised entry (`file rule kind a → b`), in one `columns` block, added and raised merged and ordered by file, rule, kind as the spec's surface shows. When nothing was added or raised: the `nothingRaisedLine`. Then, when `gone` is non-empty, the heading `! no longer found, kept: a rule renamed or turned off? \`prune\` drops them once the raise is on the base` and one row per gone entry (`file rule kind a → 0`). Then the existing ruleless lines. Last, only when added or raised is non-empty, `raisedClosingLines` with subject `chore(oxlint): raise oxlint-baseline.json, N added, M raised` (Oxlint always names both counts). Match the spec's Surface examples character for character where they are normative. Extend src/cli/oxlint.render.test.ts with these cases.
- Regenerate `holdline.usage.kdl` with `pnpm gen:usage-spec` and `docs/cli/reference.md` with `pnpm gen:reference`; src/cli/main.test.ts holds both fresh.
- Tests, each in a scratch repository from src/adapters/testing/fixtureRepository.ts (never this repository), running holdline through src/cli/testing/runHoldline.ts with Oxlint reports from src/cli/testing/oxlintReports.ts. Put them in the new src/cli/oxlintRaise.test.ts, one `describe` per acceptance criterion, its id in the title. Cover: ac-oxlint-raise (exact file entries, header, rows, closing line and commit line); ac-oxlint-directive-reason; ac-reason-flag; ac-reason-empty (exit 64, file byte for byte as before); ac-gone (text and `--json` `raised.gone`); ac-nothing (exit 0, nothing-past line, gone row, no closing or `git commit` line, file byte-equal); ac-modified (reason edited, file deleted, file unparsable; each exit 2 with `baseline-modified` on stderr, working copy as before, deleted still absent); ac-rerun (raise, rewrite the file with different whitespace as a formatter would, raise again: exit 0, same stdout rows, file byte-equal to the rewritten one); ac-refused-git (a folder in no work tree gives `no-git`, no HEAD baseline gives `no-baseline` naming `init`, HEAD's with two entries for one key gives `duplicate-entries`; nothing written); ac-report-refused (empty stdin, a report covering fewer files than git lists; prune's reasons); ac-ruleless (exit 1, file and line named, added entry written); ac-file-only (with a modified `.oxlintrc.json`: HEAD and every ref unchanged, `git diff --cached` empty, `git status --porcelain` shows only the two files); ac-json (`--json` stdout read by `holdline.parse["check-answer"]` ok at 0.2.0, with `command: "raise"`, `raised.from` = HEAD and its full hash, `added`, `raised`, `gone`); ac-red (commit the raise in the scratch repo, point origin/main at the commit before with `pointOriginMainAt`; `holdline oxlint check --base origin/main` exits 1 listing the entry grown, new).
- ac-next-command test: in a scratch repository with another file already staged, run `raise` and take the printed `git commit` line verbatim. Run it with `spawnSync("sh", ["-c", line], { cwd, env })`, where `env` sets `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME`, `GIT_COMMITTER_EMAIL` and `GIT_CONFIG_COUNT=1`, `GIT_CONFIG_KEY_0=commit.gpgsign`, `GIT_CONFIG_VALUE_0=false`. Assert: the new commit holds `oxlint-baseline.json` alone (`git show --name-only --format= HEAD`); its message is the one subject line with no body; the other file is still staged; stdout holds no `git add` and no `push`.
- Core unit tests: src/core/baseline/raise.logic.test.ts covers `raiseCounted` examples, a fast-check property on a fixed seed (every HEAD entry kept with its reason and a count at least HEAD's; every found count at most its entry's count in the result; nothing gone is dropped), and a table over `workingCopyOf`. src/core/oxlint/raise.command.test.ts tests the use case against fake inputs, including the refusal order (a bad report wins over a missing HEAD baseline, which wins over a modified working copy).
- Change no `check`, `prune` or `init` behaviour, text or answer. Write nothing through git. Add no package script or wiring that runs `raise`.

### Planned files to create

- `src/core/baseline/raise.logic.ts`
- `src/core/baseline/raise.logic.test.ts`
- `src/core/oxlint/raise.command.ts`
- `src/core/oxlint/raise.command.test.ts`
- `src/cli/oxlintRaise.test.ts`

### Planned files to edit

- `src/core/baseline/index.ts`
- `src/core/baseline/entries.logic.ts`
- `src/core/oxlint/index.ts`
- `src/cli/base.command.ts`
- `src/cli/base.command.test.ts`
- `src/cli/lines.contract.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/oxlint.composition.ts`
- `src/cli/oxlint.render.ts`
- `src/cli/oxlint.render.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/baseline/entries.logic.test.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/core/oxlint/baseline.logic.ts`
- `src/cli/testing/oxlintReports.ts`
- `src/adapters/testing/fixtureRepository.ts`

### Boundary contracts

CLI command to core use case: the command gives `raise` its `RaiseInputs` (the code's inputs, the `--reason` text or null, HEAD's baseline as `BaselineAtBase`, the working copy's text or null) and gets back `Decision` `{ answer, write }`. The answer is a 0.2.0 `check-answer` with `raised`; `write` is the text to write or null. Core to adapters: through the existing read-only ports, `baselineAt("HEAD", file)` (git show / rev-parse) and `readBaseline(file)`. Writing goes only through the existing `writeBaseline`. Shared core: `src/core/baseline/raise.logic.ts` exposes `raiseCounted`, `workingCopyOf` and `WorkingCopy`, which the Knip and TypeScript raises (phase-04, phase-05) reuse for the working-copy decision. Renderers: `src/cli/lines.contract.ts` exposes the closing lines, the nothing-past line and the shell quoting, which knip.render.ts and tsconfig.render.ts reuse.

### Test strategy

- raiseCounted keeps every HEAD entry with its reason and a count at least HEAD's, and leaves no found count above its entry — small · property · invariants over generated found counts and entries, fast-check on a fixed seed · in-phase
- raiseCounted adds a missing key with init's reason or the given one, raises a lower count with its reason unchanged, and names entries found 0 times as gone — small · example · expected entries and added, raised and gone rows · in-phase · ac-oxlint-raise
- the working copy is left, written over or refused exactly as the decision table says — small · table · working copy (absent, unparsable, as HEAD, as raised, other) × nothing past or not, against the expected decision · in-phase · ac-modified
- the use case refuses in prune's order and writes nothing on any refusal — small · example · the refusal reason and a null write against fake inputs · in-phase · ac-refused-git
- a report with findings past HEAD's baseline is accepted, every reason kept, with the header, rows, closing line and commit command — medium · smoke · the written file's entries, stdout lines and exit 0 as the criterion states · in-phase · ac-oxlint-raise
- an added entry takes its directive's own reason when --reason is not given — medium · example · the added entry's reason is `prints the usage` · in-phase · ac-oxlint-directive-reason
- --reason names every added entry and leaves raised entries' reasons — medium · example · the two entries' reasons in the written file · in-phase · ac-reason-flag
- an empty or whitespace-only --reason exits 64 and writes nothing — medium · boundary · exit 64 and the file byte for byte as before · in-phase · ac-reason-empty
- an entry found 0 times is kept and named under the warning, and in raised.gone — medium · example · the file's entry, the warning row text and the JSON gone row · in-phase · ac-gone
- with nothing past, the raise says so, lists the gone entry, prints no closing line and leaves the file — medium · example · stdout lines, exit 0 and the file byte for byte as before · in-phase · ac-nothing
- a working copy with an edited reason, deleted or unparsable is refused baseline-modified and left as it was — medium · table · exit 2, baseline-modified on stderr and the working copy unchanged per case · in-phase · ac-modified
- a raise run again on a reformatted raise is not refused and leaves the formatter's bytes — medium · metamorphic · the second run's rows equal the first's and the file equals the formatter's bytes · in-phase · ac-rerun
- no work tree, no HEAD baseline and a duplicated HEAD entry are refused and nothing is written — medium · table · exit 2 with no-git, no-baseline naming init, duplicate-entries · in-phase · ac-refused-git
- an empty stdin and a report covering fewer files than git lists are refused with prune's reasons — medium · table · exit 2, the reason prune gives, the baseline unchanged · in-phase · ac-report-refused
- a directive naming no rule is named and fails the run, the rest of the raise written — medium · example · exit 1, the file and line on stdout, the added entry in the file · in-phase · ac-ruleless
- only the baseline file changes: no ref, no index, no other file — medium · example · git rev-parse of HEAD and refs, git diff --cached and git status --porcelain before and after · in-phase · ac-file-only
- the printed git commit line, run as copied, commits the baseline alone with the one-line subject and leaves another staged change staged — medium · smoke · the new commit's files and message and the index afterwards in the scratch repository · in-phase · ac-next-command
- raise --json answers a 0.2.0 check-answer with raised.from, reason, added, raised and gone — medium · example · holdline.parse check-answer ok at stamp 0.2.0 and the expected raised value · in-phase · ac-json
- a committed raise is reported as grown by check --base until the base holds it — medium · example · exit 1 and the grown row, new, against origin/main at the commit before · in-phase · ac-red
- the renderer prints the raise's header, aligned rows, warning, nothing-past line and shell-quoted commit line — small · example · expected text lines from the spec's Surface · in-phase

### Implementation order

1. src/core/baseline/raise.logic.ts and `initialReason`, with their unit tests.
2. src/core/oxlint/raise.command.ts with its unit tests.
3. src/cli/base.command.ts helper.
4. src/cli/lines.contract.ts shared lines, then src/cli/oxlint.render.ts with its tests.
5. src/cli/oxlint.command.ts and src/cli/oxlint.composition.ts.
6. `pnpm gen:usage-spec` and `pnpm gen:reference`.
7. src/cli/oxlintRaise.test.ts end to end.

### Excluded scope

- `holdline knip raise` (phase-04) and `holdline tsconfig raise` (phase-05).
- Any change to `check`, `prune` or `init` behaviour, text or answer.
- Any git write: staging, committing, a ref; and any new git adapter function.
- The docs pages other than the generated docs/cli/reference.md (phase-06).
- Any package script, CI step or phax before-gate step that runs `raise`.

### Verification

In a scratch repository, the spec's Surface example for `holdline oxlint raise` reproduces line for line: header, rows, warning, closing line and `git commit` line. Running that `git commit` line commits only oxlint-baseline.json. A second raise after reformatting the file leaves it byte for byte as formatted. `holdline oxlint raise --help` shows `--reason <text>` and no `--base`.

### Expected handoff content

The exact exports of src/core/baseline/raise.logic.ts (`raiseCounted`, `workingCopyOf`, `WorkingCopy`) and `initialReason`, with signatures. The helper added to src/cli/base.command.ts and its name. The shared line helpers in src/cli/lines.contract.ts and their signatures, so phase-04 and phase-05 reuse them. The flag schema used for `--reason` and the exact text the command library prints for an empty one. The `RaiseInputs` shape and the refusal messages. How the scratch-repository git identity was set for the `sh -c` commit test. Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(oxlint): add holdline oxlint raise`

### Commit body

holdline oxlint raise starts from the oxlint-baseline.json committed at HEAD. It adds every finding past it (init's reason, or --reason), raises every count below what the code has with its reason unchanged, keeps every entry, and names those found 0 times under a warning. It writes the file only when the working copy holds HEAD's entries. It leaves the file untouched when it already holds the raise, compared by entries, so a formatter's bytes survive. Anything else is refused as baseline-modified. Its text ends with the line to format the file and the `git commit -m '<subject>' -- <file>` command that commits the baseline alone. It never stages, commits or writes a ref. The adding and the working-copy decision are shared in src/core/baseline/raise.logic.ts for the Knip and TypeScript raises.

---

## phase-03 — Review the raise pattern before it is repeated {#phase-03-review-raise-pattern}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium
**Mode:** interactive

The run stops so the maintainer can review `holdline oxlint raise` (its use case, refusal order, working-copy decision and text) and correct it before the Knip and TypeScript raises copy it.

### Detailed instructions

- Review the pattern phase-02 set, which phase-04 (`holdline knip raise`) and phase-05 (`holdline tsconfig raise`) repeat. First, the shape of `src/core/oxlint/raise.command.ts`: its `RaiseInputs`, its refusal order (report, HEAD's baseline, working copy) and its messages. Second, the shared `raiseCounted` and `workingCopyOf` in `src/core/baseline/raise.logic.ts`.
- Review the text in `src/cli/oxlint.render.ts` and the shared helpers in `src/cli/lines.contract.ts`: the header wording, the row alignment, the warning heading, the nothing-past line, the closing line and the `git commit -m '<subject>' -- <file>` line with its Conventional Commits subject. The spec leaves the spelling open apart from the commit command's form. Whatever is settled here is what the Knip and TypeScript texts will say.
- Review the `raise` command's help, its `--reason` flag and the text the command library prints for an empty `--reason` (exit 64).
- Run the spec's Surface example in a scratch repository if useful, and compare it line by line.
- Any correction goes in the optional files below; phax judges it with the gate and commits it.

### Planned files to create

- (none)

### Planned files to edit

- (none)

### Optional files that may be edited

- `src/core/baseline/raise.logic.ts`
- `src/core/baseline/raise.logic.test.ts`
- `src/core/oxlint/raise.command.ts`
- `src/core/oxlint/raise.command.test.ts`
- `src/cli/base.command.ts`
- `src/cli/lines.contract.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/oxlint.render.ts`
- `src/cli/oxlint.render.test.ts`
- `src/cli/oxlintRaise.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Test strategy

- (none)

### Implementation order

1. Read the use case and the shared logic.
2. Read the text against the spec's Surface.
3. Correct, if needed, in the optional files.

### Excluded scope

- Starting the Knip or TypeScript raise.
- Any protected path, baseline file or docs page other than the generated reference.

### Verification

The person's corrections, if any, pass the gate. `holdline oxlint raise` still matches the spec's normative Surface and its acceptance tests still pass.

### Expected handoff content

What the reviewer changed in the pattern (wording, helper signatures, refusal messages, refusal order), stated so phase-04 and phase-05 can copy the corrected pattern without re-reading phase-02, or 'no change'.

### Commit subject

`refactor(oxlint): apply the review of the raise pattern`

### Commit body

The maintainer's review of holdline oxlint raise, before the Knip and TypeScript raises repeat it: the use case's inputs and refusal order, the shared adding logic and working-copy decision, and the text's header, rows, warning and closing lines.

---

## phase-04 — holdline knip raise {#phase-04-knip-raise}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`holdline knip raise --report <file> [--report <file>]... [--reason <text>] [--json]` starts from the knip-baseline.json committed at HEAD. It adds every finding Knip reports that has no entry, keeps every entry and reason, names the entries no finding matches any more, and prints the same shape of text as the Oxlint raise, ending with the `git commit` line.

### Detailed instructions

- Read the pattern from the phase-02 code and the phase-03 handoff: `src/core/oxlint/raise.command.ts`, `src/core/baseline/raise.logic.ts` (`workingCopyOf`, `WorkingCopy`), the no-git helper in `src/cli/base.command.ts`, the shared lines in `src/cli/lines.contract.ts`, and the `raise` command in `src/cli/oxlint.command.ts`. Copy that pattern for Knip, with Knip's own entries (`{ file, type, name, reason }`, no count).
- Use case, new file src/core/knip/raise.command.ts, exported from src/core/knip/index.ts with `RaiseInputs extends ReportsInputs`: `reason: string | null`, `baselineAtHead`, `baselineText`. Refusals, in prune's order, writing nothing: `readReports(inputs, "raise")` refusals; `config-hints` when the merged report has hints (with the hints, as prune); HEAD's baseline missing or unresolved gives `no-baseline` with the message `HEAD holds no knip-baseline.json: write the first one with \`holdline knip init\`.`; `entriesOf(text, "knip-baseline.json at \`HEAD\`")` refusals; `uncovered(headEntries, report.reported, BASELINE_FILE)` gives `uncovered-type`; then the working copy, `baseline-modified` with the message `knip-baseline.json differs from HEAD's: commit it, or restore it (\`git restore knip-baseline.json\`), then raise.`
- Adding, in a new src/core/knip/raise.logic.ts. With `compare(merged, headEntries)` from compare.logic.ts: `added` = each `past` finding as an entry with reason `inputs.reason ?? "debt"`; `gone` = the `stale` entries with their reasons, kept in the file. The raised entries = HEAD's entries plus the added, ordered with `byPlace`. Never drop or relabel an entry. Then `workingCopyOf(working, head, raised, textOf)` with `textOf` = file, type, name and reason (`keyOf` plus the reason). `as-raised` writes nothing, `as-head` writes `holdline.write("knip-baseline", { entries })`.
- Answer via `answerWith`: `tool: "knip"`, `command: "raise"`, `past: []`, `stale: []`, `unreasoned: []`, `hints: []`, `baseline: sizeOf(raised entries)`, `raised: { from: { ref: "HEAD", commit }, reason: inputs.reason ?? "debt", added, gone }`, rows reasoned. If q-untouched was decided `written-flag`, set `raised.written`.
- src/cli/knip.command.ts: add `raiseCommand` after `prune`, with the same `--report` flags as `prune` plus `--reason` (the non-blank schema phase-02 used for Oxlint; reuse it if phase-02 exported it, else define it the same way) and no `--base`. Use the no-git helper from src/cli/base.command.ts and `refuse("raise", …)`. Write help in the voice of Knip's `prune` help, and an example `knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter | holdline knip raise --report reports/knip-default.json --report -`. `KnipInputs` gains `raise: (reason) => RaiseInputs`; src/cli/knip.composition.ts wires it with `baselineAt("HEAD", BASELINE_FILE)` and `readBaseline(BASELINE_FILE)`.
- src/cli/knip.render.ts: header `✓ raised knip-baseline.json from HEAD (<short>): N added, with the reason \`<reason>\``. Rows `file type name new`, aligned with `columns`. Or the nothing-past line. Then, when gone is non-empty, `! no longer found, kept: a type renamed or turned off? \`prune\` drops them once the raise is on the base` and one row per gone entry (`file type name`). Last, when something was added, the shared closing lines with subject `chore(knip): raise knip-baseline.json, N added`. Use the helpers in src/cli/lines.contract.ts as phase-02 (and phase-03's review) left them. Extend src/cli/knip.render.test.ts.
- Regenerate `holdline.usage.kdl` (`pnpm gen:usage-spec`) and `docs/cli/reference.md` (`pnpm gen:reference`).
- Tests in the new src/cli/knipRaise.test.ts, in scratch repositories (src/adapters/testing/fixtureRepository.ts and the helpers in src/cli/testing/knipFixture.ts, knipReports.ts, knipCheckProject.ts), one `describe` per criterion id. Cover: ac-knip-raise (`parseLegacy` kept with `plugin loader`, `runLegacy` added with `debt`, listed as new, last line `git commit -m 'chore(knip): raise knip-baseline.json, 1 added' -- knip-baseline.json`); ac-reason-empty; ac-nothing; ac-modified (edited reason, deleted, unparsable); ac-rerun; ac-refused-git (no work tree, no HEAD baseline, duplicate entries); ac-report-refused (a report carrying a configuration hint gives `config-hints`, the baseline unchanged); a gone entry named and kept; ac-json (`--json` read by `holdline.parse["knip-answer"]` ok at 0.2.0 with `raised.added` and `raised.gone`). Core unit tests in the new src/core/knip/raise.command.test.ts against fake inputs, including `uncovered-type` and the refusal order.

### Planned files to create

- `src/core/knip/raise.command.ts`
- `src/core/knip/raise.logic.ts`
- `src/core/knip/raise.command.test.ts`
- `src/cli/knipRaise.test.ts`

### Planned files to edit

- `src/core/knip/index.ts`
- `src/cli/knip.command.ts`
- `src/cli/knip.composition.ts`
- `src/cli/knip.render.ts`
- `src/cli/knip.render.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/cli/lines.contract.ts`
- `src/cli/base.command.ts`
- `src/cli/oxlint.command.ts`
- `src/core/knip/answer.logic.ts`
- `src/core/knip/baseline.logic.ts`
- `src/cli/testing/knipFixture.ts`
- `src/cli/testing/knipReports.ts`
- `src/cli/testing/knipCheckProject.ts`

### Boundary contracts

CLI to core: `raise(RaiseInputs)` returns the Knip `Decision` `{ answer, write }`, its answer a 0.2.0 `knip-answer` with `raised: { from, reason, added, gone }`. Core to shared core: `workingCopyOf` and `WorkingCopy` from src/core/baseline/index.ts (phase-02). Core to adapters: the read-only `baselineAt("HEAD", file)` and `readBaseline(file)`, writes only through `writeBaseline`. Renderer to src/cli/lines.contract.ts: the shared closing lines, nothing-past line and shell quoting from phase-02.

### Test strategy

- findings with no entry are added with debt, every entry kept with its reason, and the text ends with the knip commit line — medium · smoke · the written file's entries, stdout rows and last line as the criterion states · in-phase · ac-knip-raise
- an empty --reason exits 64 and writes nothing — medium · boundary · exit 64 and the file byte for byte as before · in-phase · ac-reason-empty
- with nothing past, the raise says so, lists the gone entry, and leaves the file — medium · example · stdout lines, exit 0, the file byte for byte as before · in-phase · ac-nothing
- an edited, deleted or unparsable working copy is refused baseline-modified and left as it was — medium · table · exit 2, baseline-modified on stderr, the working copy unchanged per case · in-phase · ac-modified
- a raise run again on a reformatted raise leaves the formatter's bytes and prints the same rows — medium · metamorphic · the second run's rows equal the first's and the file equals the formatter's bytes · in-phase · ac-rerun
- no work tree, no HEAD baseline and duplicate HEAD entries are refused and nothing is written — medium · table · exit 2 with no-git, no-baseline naming init, duplicate-entries · in-phase · ac-refused-git
- a report carrying a configuration hint is refused as prune refuses it — medium · example · exit 2 with config-hints and the baseline unchanged · in-phase · ac-report-refused
- raise --json answers a 0.2.0 knip-answer with raised.added and raised.gone — medium · example · holdline.parse knip-answer ok at stamp 0.2.0 and the expected raised value · in-phase · ac-json
- the use case refuses uncovered-type for HEAD's entries and keeps prune's refusal order — small · example · the refusal reason and a null write against fake inputs · in-phase
- the renderer prints the Knip raise's header, rows, warning and commit line — small · example · expected text lines from the spec's Surface · in-phase

### Implementation order

1. src/core/knip/raise.logic.ts and src/core/knip/raise.command.ts with unit tests.
2. src/cli/knip.render.ts with its tests.
3. src/cli/knip.command.ts and src/cli/knip.composition.ts.
4. `pnpm gen:usage-spec` and `pnpm gen:reference`.
5. src/cli/knipRaise.test.ts end to end.

### Excluded scope

- `holdline tsconfig raise` (phase-05).
- Any change to Knip's `check`, `prune` or `init`.
- Any git write, and any new git adapter function.
- Docs pages other than the generated reference (phase-06).

### Verification

In a scratch repository, the spec's Surface example for `holdline knip raise` reproduces: header, rows, warning, closing line and the `git commit -m 'chore(knip): raise knip-baseline.json, 2 added' -- knip-baseline.json` line. `holdline knip raise --help` lists `--report`, `--reason` and no `--base`.

### Expected handoff content

The exports of src/core/knip/raise.command.ts and raise.logic.ts. The refusal messages. Whether the `--reason` schema is shared from the Oxlint command or redefined. Any change made to the shared helpers in src/cli/lines.contract.ts or src/cli/base.command.ts, so phase-05 uses them as they now are. Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(knip): add holdline knip raise`

### Commit body

holdline knip raise starts from the knip-baseline.json committed at HEAD. It adds every finding with no entry (debt, or --reason), keeps every entry and reason, and names the entries no finding matches any more under a warning. It refuses what Knip's prune refuses (configuration hints, an uncovered issue type), a missing or unreadable HEAD baseline, and a working copy that differs from both HEAD's and the raise. Its text ends with the `git commit` line that commits knip-baseline.json alone. It reuses the working-copy decision and text helpers the Oxlint raise introduced.

---

## phase-05 — holdline tsconfig raise {#phase-05-tsconfig-raise}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`holdline tsconfig raise [--project <path>] [--reason <text>] [--json]` starts from the tsconfig-baseline.json committed at HEAD. For one configuration HEAD lists, it adds an entry for every option of the strictest set the configuration sets looser than its entries accept, leaves every other entry and the `configs` list unchanged, names the entries no longer needed, and refuses a configuration HEAD does not list.

### Detailed instructions

- Read the pattern from the phase-02 code, as corrected by phase-03 and reused by phase-04: `src/core/oxlint/raise.command.ts`, `src/core/knip/raise.command.ts`, `src/core/baseline/raise.logic.ts` (`workingCopyOf`), the no-git helper in `src/cli/base.command.ts`, the shared lines in `src/cli/lines.contract.ts`. TypeScript's `Decision` carries `writes: [{ file, text }]` rather than `write` (src/core/tsconfig/config.reader.ts). A raise writes `[]` or the one baseline file.
- Use case, new file src/core/tsconfig/raise.command.ts, exported from src/core/tsconfig/index.ts with `RaiseInputs extends ConfigInputs`: `reason: string | null`, `baselineAtHead`, `baselineText`. Refusals, in prune's order, writing nothing: `readConfig(inputs, "raise")` refusals (stdin, the named configuration, the pipe guard `pipe-mismatch`, the TypeScript version); HEAD's baseline missing or unresolved gives `no-baseline` with the message `HEAD holds no tsconfig-baseline.json: write the first one with \`holdline tsconfig init\`.`; `readBaseline(text, "tsconfig-baseline.json at \`HEAD\`")` refusals; `isListed(head, project)` false gives `not-listed` with the message `<project> is not listed in tsconfig-baseline.json at HEAD: list it once with \`holdline tsconfig init --project <project>\`.`; then the working copy, `baseline-modified` with the message `tsconfig-baseline.json differs from HEAD's: commit it, or restore it (\`git restore tsconfig-baseline.json\`), then raise.`
- Adding, using the same computations `check` uses (src/core/tsconfig/check.query.ts): the configuration's own entries `entriesFor(head, project)`, `looserOptions(flags, running.at)`, and `unaccepted(...)` for the looser options with no entry, which become added entries `{ config: project, option, reason: inputs.reason ?? "debt" }`. `staleEntries(own, looser, set)` gives the gone entries, which are kept. The raised baseline is HEAD's `configs` unchanged and HEAD's entries plus the added ones, ordered as the baseline's writer orders them. Never touch another configuration's entries. Add a `raisedBaseline` helper beside `prunedBaseline` in src/core/tsconfig/baseline.logic.ts if that keeps the ordering in one place. Then `workingCopyOf` with `textOf` = config, option and reason, and the `configs` list compared in order (a differing `configs` list is `modified`).
- Answer via `answerWith`: `tool: "tsconfig"`, `command: "raise"`, `config: project`, `typescript: running.version`, `newestSet` when set (as prune), `looser: []`, `stale: []`, `unreasoned: []`, `baseline: sizeOf(the configuration's raised entries)`, `raised: { from: { ref: "HEAD", commit }, reason: inputs.reason ?? "debt", added: [{ option, reason }], gone: [{ option, reason }] }`. If q-untouched was decided `written-flag`, set `raised.written`.
- src/cli/tsconfig.command.ts: add `raiseCommand` after `prune`, with `--project` as `prune` has it, `--reason` (the non-blank schema the other raises use), and no `--base`. Use the no-git helper and `refuse("raise", …)`. Write help in the voice of the tsconfig `prune` help, and an example `tsc --showConfig -p tsconfig.json | holdline tsconfig raise`. src/cli/tsconfig.composition.ts wires `raise` with `baselineAt("HEAD", BASELINE_FILE)` and `readBaseline(BASELINE_FILE)`.
- src/cli/tsconfig.render.ts: header `✓ raised tsconfig-baseline.json from HEAD (<short>): <config>, N added, with the reason \`<reason>\``. Rows `<config>  <option>  new`. Or the nothing-past line. Then, when gone is non-empty, `! no longer needed, kept: \`prune\` drops them once the raise is on the base` and rows `<config>  <option>`. Last, when something was added, the shared closing lines with subject `chore(tsconfig): raise tsconfig-baseline.json, N added`. The unlisted refusal's sentence goes on stderr, as every refusal. Extend src/cli/tsconfig.render.test.ts.
- Regenerate `holdline.usage.kdl` (`pnpm gen:usage-spec`) and `docs/cli/reference.md` (`pnpm gen:reference`).
- Tests in the new src/cli/tsconfigRaise.test.ts, in scratch repositories (src/adapters/testing/fixtureRepository.ts and the helpers in src/cli/testing/tsconfigProject.ts and tsconfigPruneProject.ts), one `describe` per criterion id. Cover: ac-tsconfig-raise (HEAD lists `tsconfig.json` and `tsconfig.test.json`; the piped `tsconfig.json` sets one option looser; the new entry has `debt`, `configs` and every `tsconfig.test.json` entry are unchanged, the last line is `git commit -m 'chore(tsconfig): raise tsconfig-baseline.json, 1 added' -- tsconfig-baseline.json`); ac-tsconfig-unlisted (`--project tsconfig.e2e.json` not listed: exit 2, names `holdline tsconfig init`, file unchanged); ac-reason-empty; ac-nothing; ac-modified; ac-rerun; ac-refused-git; ac-report-refused (a piped configuration that does not match `--project` gives prune's `pipe-mismatch`); a gone entry kept and named; ac-json (`--json` read by `holdline.parse["tsconfig-answer"]` ok at 0.2.0 with `raised.added` and `raised.gone`). Core unit tests in the new src/core/tsconfig/raise.command.test.ts against fake inputs, including the refusal order and that other configurations' entries are untouched.

### Planned files to create

- `src/core/tsconfig/raise.command.ts`
- `src/core/tsconfig/raise.command.test.ts`
- `src/cli/tsconfigRaise.test.ts`

### Planned files to edit

- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/answer.logic.ts`
- `src/cli/lines.contract.ts`
- `src/cli/base.command.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/testing/tsconfigPruneProject.ts`

### Boundary contracts

CLI to core: `raise(RaiseInputs)` returns the TypeScript `Decision` `{ answer, writes }`, its answer a 0.2.0 `tsconfig-answer` with `raised: { from, reason, added, gone }` for the checked configuration. Core to shared core: `workingCopyOf` from src/core/baseline/index.ts. Core to adapters: the read-only `baselineAt("HEAD", file)` and `readBaseline(file)`, the existing write of `writes`. Renderer to src/cli/lines.contract.ts: the shared closing lines, nothing-past line and shell quoting.

### Test strategy

- a looser option of a listed configuration is added with debt, the configs list and every other configuration's entries unchanged, and the text ends with the tsconfig commit line — medium · smoke · the written file's configs and entries, stdout and exit 0 as the criterion states · in-phase · ac-tsconfig-raise
- a configuration HEAD does not list is refused, naming init — medium · example · exit 2, holdline tsconfig init on stderr, the file unchanged · in-phase · ac-tsconfig-unlisted
- an empty --reason exits 64 and writes nothing — medium · boundary · exit 64 and the file byte for byte as before · in-phase · ac-reason-empty
- with nothing past, the raise says so, lists the entry no longer needed, and leaves the file — medium · example · stdout lines, exit 0, the file byte for byte as before · in-phase · ac-nothing
- an edited, deleted or unparsable working copy is refused baseline-modified and left as it was — medium · table · exit 2, baseline-modified on stderr, the working copy unchanged per case · in-phase · ac-modified
- a raise run again on a reformatted raise leaves the formatter's bytes and prints the same rows — medium · metamorphic · the second run's rows equal the first's and the file equals the formatter's bytes · in-phase · ac-rerun
- no work tree, no HEAD baseline and duplicate HEAD entries are refused and nothing is written — medium · table · exit 2 with no-git, no-baseline naming init, duplicate-entries · in-phase · ac-refused-git
- a piped configuration that does not match --project is refused as prune refuses it — medium · example · exit 2 with pipe-mismatch and the baseline unchanged · in-phase · ac-report-refused
- raise --json answers a 0.2.0 tsconfig-answer with raised.added and raised.gone — medium · example · holdline.parse tsconfig-answer ok at stamp 0.2.0 and the expected raised value · in-phase · ac-json
- the use case keeps prune's refusal order and never touches another configuration's entries — small · example · the refusal reason, the writes and the other configuration's entries against fake inputs · in-phase
- the renderer prints the TypeScript raise's header, rows, warning and commit line — small · example · expected text lines from the spec's Surface · in-phase

### Implementation order

1. src/core/tsconfig/raise.command.ts (and `raisedBaseline` if added) with unit tests.
2. src/cli/tsconfig.render.ts with its tests.
3. src/cli/tsconfig.command.ts and src/cli/tsconfig.composition.ts.
4. `pnpm gen:usage-spec` and `pnpm gen:reference`.
5. src/cli/tsconfigRaise.test.ts end to end.

### Excluded scope

- Listing a new configuration: that stays `init`'s.
- Any change to the tsconfig `check`, `prune` or `init`.
- Any change to `tsconfig-baseline.json` at the root or to the strictest set.
- Docs pages other than the generated reference (phase-06).

### Verification

In a scratch repository, the spec's Surface examples for `holdline tsconfig raise` reproduce: the raise of `tsconfig.json` with its closing and `git commit` lines, and the refusal of `--project tsconfig.e2e.json` with exit 2. `holdline tsconfig raise --help` lists `--project`, `--reason` and no `--base`.

### Expected handoff content

The exports of src/core/tsconfig/raise.command.ts, whether `raisedBaseline` was added and where, the refusal messages, and any change made to the shared helpers. Any deviation from the planned file lists, with the reason.

### Commit subject

`feat(tsconfig): add holdline tsconfig raise`

### Commit body

holdline tsconfig raise starts from the tsconfig-baseline.json committed at HEAD. For one listed configuration, it adds an entry (debt, or --reason) for every option of the strictest set set looser than its entries accept. It keeps every entry, every other configuration and the configs list, and names the entries no longer needed under a warning. A configuration HEAD does not list is refused, naming holdline tsconfig init. It refuses what prune refuses, and a working copy that differs from both HEAD's and the raise. Its text ends with the `git commit` line that commits tsconfig-baseline.json alone.

---

## phase-06 — Document raise for the three tools {#phase-06-raise-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The docs say how to raise a baseline after turning a rule on: the 'Raising a baseline' section of docs/against-the-base.md, each tool page's 'Accept an exception', exit codes and `--json`, the answers' `raised` key at 0.2.0 in docs/formats.md. 'It does not raise a baseline' is no longer said, and the ROADMAP item is ticked.

### Detailed instructions

- docs/against-the-base.md, section 'Raising a baseline': rewrite it for the reader the spec's Docs page names (the maintainer who has just turned a rule on, made a Knip mode stricter or upgraded holdline, and sees many findings past the baseline). Use the spec's Docs page example verbatim: the `holdline oxlint raise` run, `pnpm exec oxfmt oxlint-baseline.json`, the printed `git commit` line, then `git push origin main` with its comment. Say that a raise starts from HEAD and only adds; that it keeps the entries the code no longer has and names them, `prune` dropping them once the raise is on the base; that it refuses a working copy that differs from HEAD's (`baseline-modified`); that it never stages or commits; that `check --base` reports it as grown until it lands on the base, by a push to the base branch or an override of the required check; and that nothing about who may raise changes.
- docs/oxlint.md, docs/knip.md, docs/tsconfig.md: in 'Accept an exception', keep the by-hand entry for one exception and add `holdline <tool> raise` for many, linking to docs/against-the-base.md#raising-a-baseline. Update the exit-code table as the spec's 'raise exit codes' Surface shows (0: `init`, `prune` and `raise` write the baseline; 1: `init` and `raise`, a directive names no rule, for Oxlint; 64: an empty `--reason`). Under `--json`, name `command: "raise"` and the `raised` key, and update every answer example's `$schema` from `@0.1.0` to `@0.2.0` for the three answers (baseline formats stay 0.1.0). Remove or rewrite the 'What holdline does not do' line 'It does not raise a baseline' so it says what stays true: holdline never commits a raise, and a raise is growth until the base holds it.
- docs/formats.md: add a section 'What `raise` adds to the answers', after 'What `check --base` adds to the answers'. The three answers are at 0.2.0, 0.1.0 frozen and upgraded unchanged. Add a table of the `raised` key per answer: `from` `{ ref, commit }`, `reason`, `added`, `raised` (check-answer only), `gone`, with each row's fields. The refusal reason `baseline-modified` is added to each closed list. Update any line that says the answers are at 0.1.0. Keep the 'Changing a format' example as it is.
- ROADMAP.md: tick the `baseline-raise` item (`- [x]`) and add the closing note in the style of the ticked items around it.
- docs/releases/0.2.0.md: under its title, add a short entry for the new `raise` commands and the answers at 0.2.0, if the file's convention (see docs/releases/0.1.0.md) has entries. Keep the first line `# holdline 0.2.0`; src/contracts/history.test.ts checks it.
- Do not edit docs/cli/reference.md or holdline.usage.kdl by hand (generated, already fresh from phases 02, 04 and 05), nor any spec under docs/specs/.

### Planned files to create

- (none)

### Planned files to edit

- `docs/against-the-base.md`
- `docs/oxlint.md`
- `docs/knip.md`
- `docs/tsconfig.md`
- `docs/formats.md`
- `ROADMAP.md`

### Optional files that may be edited

- `docs/releases/0.2.0.md`
- `docs/get-started.md`

### Test strategy

- (none)

### Implementation order

1. docs/against-the-base.md 'Raising a baseline'.
2. The three tool pages.
3. docs/formats.md.
4. ROADMAP.md and the release notes.

### Excluded scope

- Any code change.
- Generated files (docs/cli/reference.md, holdline.usage.kdl, json/).
- Specs and briefs under docs/specs/ and docs/briefs/.

### Verification

Every `$schema` URL of an answer in the docs names `@0.2.0`, and every baseline's still names `@0.1.0`. No page still says holdline does not raise a baseline. The 'Raising a baseline' example matches the spec's Docs page, and its anchor, linked from the three tool pages, resolves. `pnpm format:check` and the existing tests pass, the release notes' title included.

### Expected handoff content

The sections changed on each page and the anchor used for 'Raising a baseline'. Whether docs/releases/0.2.0.md gained an entry. Any deviation from the planned file lists, with the reason.

### Commit subject

`docs: document raise for the three tools`

### Commit body

docs/against-the-base.md says how to raise a baseline after turning a rule on: one command per tool, starting from HEAD, adding only, naming what is gone. The maintainer formats and commits the file, and the raise stays red against the base until it lands there. The tool pages link to it from 'Accept an exception', gain raise's exit codes and --json, and no longer say holdline does not raise a baseline. docs/formats.md describes the answers' raised key at 0.2.0. The ROADMAP item is ticked.
