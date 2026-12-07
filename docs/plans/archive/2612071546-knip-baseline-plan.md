---
status: Completed
source-spec: docs/specs/2612062048-knip-baseline.md
completes-spec: true
approved:
  date: 2026-12-07
  baseline: 19cf9c7
---
# knip-baseline

Port phax's dead-code baseline into holdline as `holdline knip check`, `prune` and `init`, with holdline's own reporter `holdline/knip-reporter`. Each command reads one or several `knip-report` documents (on stdin, with `--report <file>`, or both with `--report -`), never runs Knip, and holds their findings against `knip-baseline.json`, whose entries are keyed by file, issue type and name, each with its reason. The run adds three formats, written and stamped 0.1.0 (`knip-report`, `knip-baseline`, `knip-answer`), their JSON Schemas, the package export `./knip-reporter`, and `docs/knip.md`. It implements the whole of the approved spec `docs/specs/2612062048-knip-baseline.md` (its four decided questions included), following the pattern `holdline oxlint` and `holdline tsconfig` set: use cases that take their inputs as readers and return `{ answer, write }`, answers built with `answerWith`, the exit from `verdicts`, aligned lines with `columns`, a composition that wires the adapters, commands that import no adapter, tests and report helpers in `testing/` folders.

**The phases.** Knip runs on every phase in both modes with its hints as errors, and its production run reaches code only from the bin, the `holdline/schemas` door and (from phase-03) the `./knip-reporter` export. So each phase lands a surface end to end:

- phase-01 teaches the command library a repeatable flag. `--report <file>` is repeatable, and Commander keeps only the last value of an option given twice today.
- phase-02 moves `Refusal` and `Decision` into the shared baseline module (`src/core/baseline/`).
- phase-03 lands holdline's reporter and the `knip-report` format, reached from the new package export.
- phase-04 lands `holdline knip init` with the read path every Knip command shares, `knip-baseline` and `knip-answer`.
- phase-05 adds `check`; phase-06 adds `prune` from the base.
- phase-07 runs the commands on real Knip reports end to end, completes the port of phax's tests, writes `docs/knip.md` and ticks the ROADMAP.

The plan declares no interactive stop: two tools already set the pattern. To review the knip module's shape before `check` and `prune` repeat it, hold phase-04 at run time (`phax run --hold`).

**Two defects of the spec, corrected here and not reopened.** §11's `phax.json` example uses keys phax does not read (`name`, `gates`) and bare `knip` / `holdline`. `docs/knip.md` takes its wiring's shape from `docs/oxlint.md`'s "In a phax run" section, which `phax validate` accepted: a before-gate step with `id`, a `command` list (pipe objects `{ "pipe": [producer, consumer], "exit": "last" }` and strings), `protectedWrites` and `runsFrom`; a gate step under `gateProfiles.<id>.steps` with `command`, `surface` and `firing`; every tool through `pnpm exec`. Some of §9b's option lines still show `|| true`: the requirements, the surface, the help and the docs use the shell-free forms of the planning note (`knip --no-exit-code`, Knip's `--output-file <file>`, `--report <file> --report -`).

**What the maintainer commits before `phax run`**, in one commit on the branch the run starts from:

1. `.oxlintrc.json` (protected). Knip loads a reporter through its module's default export (`imported.default ?? imported` in `node_modules/knip/dist/util/loader.js`), and `import/no-default-export` (category `restriction`) refuses one everywhere but `*.config.ts`. In `overrides`, right after the `*.config.ts` entry, add:

```jsonc
    {
      // Knip loads a reporter through its default export: holdline/knip-reporter's entry has one.
      "files": ["src/cli/knipReporter.composition.ts"],
      "rules": {
        "import/no-default-export": "off"
      }
    },
```

2. phax's sources, as q-phax-source decides. Under `local-ref`, from holdline's root: `git fetch --no-tags /Volumes/Work/github/phax main:refs/sources/phax-main`, then `git update-ref refs/sources/phax "$(git rev-parse --verify 'a5bbcf4^{commit}')"`, then `git update-ref -d refs/sources/phax-main` (fetch the phax branch that holds `a5bbcf4` if `main` does not). Then add `git show refs/sources/phax` and `git ls-tree refs/sources/phax` to `security.agentCommands` in `phax.json`. Under `outside-path`, grant `git -C /Volumes/Work/github/phax show a5bbcf4` instead and revise this plan's Required commands to match. Under `no-source`, remove the two `git` lines from Required commands.

3. Knip 6.53.0, as q-knip-versions decides. Upgrade holdline's Knip to 6.53.0, the newest release: `package.json`'s `knip` to `^6.53.0` and the lockfile, committed with the other pre-run changes (`pnpm check:full` passes on 6.53.0). The installed Knip is then the newest at landing, and holdline's lockfile and the newest are the same release, so the maintainer records nothing: phase-03 records the installed Knip's reporter input itself, from a recorder and a fixture project that live in its tests.

4. Nothing else changes.
   - No new dependency: Knip stays a dev dependency (6.53.0 in the lockfile after item 3), Effect decodes what Knip hands the reporter, and the reporter imports nothing of `knip`.
   - No change to `knip.json`. Knip reads the package's `exports` and maps `./dist/cli/knipReporter.composition.js` to its source, as it already does for `./schemas`, so the reporter is an entry of both runs. If phase-03's `pnpm knip` reports `src/cli/knipReporter.composition.ts` as unused all the same, the run cannot pass that phase without the maintainer adding `"src/cli/knipReporter.composition.ts!"` to `knip.json`'s `entry`.
   - No change to `standard/**`: the reporter's entry is a `.composition.ts`, a place the standard already gives (see Technical arbitrations).
   - Every fixture `knip-baseline.json` is written in a temporary folder. `history.lock.json` stays `{ "formats": {} }`: nothing is released.

No file is deleted or renamed in this run, because a phase cannot write the git index: code that moves is edited in place.

## Gate profile

`standard`

## Required commands

- `pnpm gen:json-schemas`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`
- `git show refs/sources/phax`
- `git ls-tree refs/sources/phax`

The three generators are already granted in `security.agentCommands`. The two `git` commands read phax `a5bbcf4` from the local ref `refs/sources/phax` and assume q-phax-source is decided `local-ref`: a decision of `outside-path` replaces them with `git -C /Volumes/Work/github/phax show a5bbcf4`, and `no-source` removes them, which the maintainer applies to this list before approving. The gates come from the `standard` profile. The installed Knip (`node_modules/.bin/knip`, 6.53.0 once the maintainer has upgraded it) and `tsc` run only inside the tests, on fixture folders in temporary directories; no phase runs `knip`, `pnpm dlx` or `phax`.

## Technical arbitrations

- **Repeatable flags in the command library (phase-01).** `--report <file>` is normative and repeatable, and the library's options are `Record<string, string | boolean>` filled by Commander, which keeps only the last value of an option given twice. A flag whose field is an array of strings becomes repeatable: Commander collects each value in order, help and the usage spec (`var=#true`) show it, and a check on the array (at most one `-`) fails the flag's decode, so `--report -` twice is the call's refusal, 64, as §10 asks. Positional reports or a comma-separated value would break the normative surface, so this is the only option. Loss accepted: the copied library carries one more gain of its own until it is imported from upstream.
- **What moves into `src/core/baseline/` (phase-02).** The generic `Refusal<R extends string>` (`{ reason, message }`) and `Decision<A>` (`{ answer, write: string | null }`) move into a new `src/core/baseline/decision.logic.ts`, exported by the baseline facade. Oxlint's `Refusal` and `Decision` and tsconfig's `Refusal` become aliases of them; tsconfig keeps its own `Decision` with `writes`, because `init` writes both the configuration and the baseline. These stay in each tool's module: `tool` (each answer format's literal), `refused` (it builds each format's own empty body) and `BASELINE_FILE` (one constant per module, `<tool>-baseline.json`). Loss accepted: three `refused` functions that look alike but build different bodies.
- **Knip's entries keep their own logic in `src/core/knip/`.** Today's shared entries are counted and keyed by file, rule and kind. Knip's entries are keyed by file, issue type and name, with no count (one issue per type, file and name), and are ordered by code point. Mapping them onto counted entries would put a name in a field called `kind` and report counts and lowerings that Knip has none of. So the knip module ports phax's `knipBaseline.ts` as sets: merge, compare, prune and the initial entries. From the shared module it takes `DEBT`, `isUnreasoned`, `Stdin`, `BaselineAtBase`, `counted`, `Refusal` and `Decision`, as the tsconfig module does. phase-02 updates the baseline facade's comment, which named Knip as a future user of the counted entries. Loss accepted: a second comparison and pruning beside the counted ones.
- **Where holdline's reporter lives (phase-03).** The reporter is an entry another program loads. Its default export is `src/cli/knipReporter.composition.ts`, a cli composition like `main.ts`, which the standard lets import core facades, adapters, contracts and Effect. Package export: `"./knip-reporter": "./dist/cli/knipReporter.composition.js"`. Its pure part, from what Knip hands it to the report's text or the message naming the field that moved, is `src/core/knip/reporter.logic.ts`, behind the knip facade. The schema of Knip's reporter input is `src/contracts/knipReporterInput.ts`. It is not a registered format, because Knip hands an object in memory, not a document. The message goes to stderr through `writeStderr` of `src/adapters/system/stdout.ts`, and the report goes only through the `write` function Knip passes. So `standard/**` needs no change. Loss accepted: a file of `src/cli/` that is not part of the command line, and the `.oxlintrc.json` override for its default export.
- **The reporter imports nothing of `knip`, not even types.** The brief asked whether Knip's `--production --strict` run accepts a type-only import of a dev dependency from production code. It does: `node_modules/knip/dist/graph/build.js` sets `skipTypeOnly: options.isStrict`, and the default run accepts any dev dependency. But no scope of `standard/steme.standard.json` may import `npm:knip`. So the reporter takes `options: unknown` and decodes it with Effect Schema, which also lets it name a field that moved (§5.8). Loss accepted: the compiler does not check the reporter against Knip's `Reporter` type. The recorded input and the real-Knip tests check it instead.
- **What `knip-report` holds (keys indicative):** `reported` (the issue types Knip's `report` marks `true`, ordered); `findings` (`{ file, type, name }`, ordered by file, type and name, by code point); `hints` (`{ type, identifier }`, ordered).
  - A finding is every issue of severity `error` of a reported type. Its file and name are the keys Knip files the issue under, in `issues.<type>[file][name]`, with `\` read as `/`. No line, column or position is kept.
  - A hint's identifier is its text, or a regular expression's `source`. Hints are `[]` when `isDisableConfigHints` is true.
  - Each finding and each hint is listed once.
  - The run's mode (`isProduction`) and `hasConfigLoadErrors`, which the spec left open, are not recorded. A later guard adds a key (before the first release the shape may change in place). Loss accepted: a guard on the run's mode needs that key added first.
- **What Knip's reporter input must hold.** `report` (issue type to boolean), `issues`, `configurationHints` (a list of `{ type, identifier: string | RegExp }`), `isDisableConfigHints` and `write` (a function).
  - `issues` must hold the fourteen issue types the spec names (`files`, `dependencies`, `devDependencies`, `optionalPeerDependencies`, `unlisted`, `binaries`, `unresolved`, `exports`, `types`, `nsExports`, `nsTypes`, `enumMembers`, `namespaceMembers`, `duplicates`). Each is a record of files, each a record of names, each an issue with its `severity` (`error`, `warn` or `off`). Any other issue type Knip adds is read the same way.
  - Every other key is ignored.
  - A mismatch prints no report and names, on stderr, the field's path and the Knip versions the reporter accepts (`KNIP_ACCEPTS`, which names 6.53.0, the release phase-03 records).
  - If Knip 6.53.0 leaves `severity` off some issue type (`node_modules/knip/dist/IssueCollector.js` says which), an absent severity reads as `error`, and the phase says so in its handoff.
- **What `knip-answer` holds (keys indicative):** `tool: "knip"`; `command` (`check`, `prune` or `init`); `ok` (true exactly when the exit is 0); the optional `refused`, `{ reason, message }`; `past` (`{ file, type, name }`); `stale` (`{ file, type, name, reason }`); `unreasoned` (`{ file, type, name }`); `hints` (`{ type, identifier }`); then the optional keys `baseline` (`{ entries, debt }`), `written` (`{ file, entries, debt }`) and `pruned` (`{ base, dropped: [{ file, type, name, reason }] }`).
  - The refusal reasons are `stdin-terminal`, `report-empty`, `not-json`, `not-knip-report`, `report-invalid`, `report-missing`, `report-unreadable`, `config-hints`, `uncovered-type`, `no-baseline`, `baseline-unreadable`, `duplicate-entries`, `baseline-exists` and `base-unresolved`.
  - A refused answer lists nothing, except `config-hints`, whose `hints` lists the hints it refuses on, so the renderer can align them.
  - phase-04 declares the whole format, every reason included, as oxlint-baseline's first phase did.
- **The read path and the refusal order, the same for the three commands.**
  - With no `--report`, stdin is the one report. Otherwise each `--report` is read in the order given, `-` meaning stdin, and stdin is read only then, at most once.
  - Every report is read and decoded before anything is compared. The first that cannot be read or decoded refuses the run, naming its source (stdin or the file) and what is wrong. A terminal, an empty text, text that is not JSON, JSON that is not a `knip-report` (Knip's own JSON reporter, an object with an `issues` list, is named as such), a newer stamp (`newer-release`, asking to upgrade holdline) and a field that moved (`invalid`, with its path) are each refused, each message naming `knip --no-exit-code --reporter holdline/knip-reporter`. A missing or unreadable file is refused by name.
  - Then come the hints, for `init` and `prune` only.
  - Then the baseline or baselines: missing, unreadable, two entries for a file, type and name.
  - Then the uncovered-type guard (`check`, `prune`): an entry whose type no report reports.
  - Every refusal exits 2 and writes nothing. `--report -` twice is refused by the flag's check, exit 64, before any report is read.
- **The text answer's layout.** `check` passes with `✓ knip: nothing past the baseline (<n> entries, <d> debt)`. A failing `check` lists rows `file  type  name` aligned together under `✗ past the baseline`, `✗ no longer found — run \`holdline knip prune\`` and `✗ without a reason`, then `type  identifier` rows aligned under `✗ a configuration hint — fix Knip's configuration`. `init` prints `✓ wrote knip-baseline.json: <n> entries, each with the reason \`debt\``. `prune` prints `✓ pruned knip-baseline.json from <base>: <n> dropped`, then the dropped entries' rows. A refusal goes to stderr as `✗ <message>`, with the hint rows of a `config-hints` refusal and its closing line `Fix Knip's configuration, then run \`holdline knip <command>\` again.` Each grouping goes through `columns` of `src/cli/lines.contract.ts`.
- **What `prune` writes (§5.19 to §5.21).** It reads the baseline committed at the base (`HEAD` unless `--base <ref>` names another commit) and the one committed at `HEAD`, never the working copy. It keeps the base's entries that `HEAD` also holds (by file, type and name), with the base's reasons. Of those, it drops the stale ones: their type is reported, and no finding matches them. It overwrites the file and exits 0. `pruned.dropped` lists the stale entries it dropped. An entry `HEAD` holds and the base does not is erased without being listed, as `holdline oxlint prune` and `holdline tsconfig prune` do (the ROADMAP's `prune`'s report item reworks this later). The uncovered-type guard runs on the entries prune would keep or drop. `--base` reaches git only through the existing `baselineAt` of `src/adapters/system/git.ts`.
- **phax's tests.** phax's `tests/unit/knipBaseline.test.ts` at `a5bbcf4` is ported across `src/core/knip/phaxMerge.test.ts` (naming, merge, the initial baseline; phase-04), `phaxCompare.test.ts` (phase-05) and `phaxPrune.test.ts` (phase-06), one file each to stay under `max-lines`. phase-07 checks that every case has its port, or names the spec section that replaces it (a case about spawning Knip moves to the reports given). Where phax's tests and the spec disagree on a behaviour ported unchanged, phax's tests win, and the phase names the difference in its handoff. These behaviours are the spec's own, not phax's: `prune`'s base, overwrite and exit, the uncovered-type guard, and the refusal of a hint at `init` and `prune`.
- **Real Knip only inside the tests, through a built package.** `--reporter holdline/knip-reporter` resolves through the package's `exports` to `dist/`, which only a build holds. A test builds holdline with `tsc -p tsconfig.build.json` into a temporary folder, as `src/contracts/door.test.ts` does. That builder moves into `src/contracts/testing/builtPackage.ts` in phase-03, so the door test and the Knip tests share it. The test links the build as `node_modules/holdline` of a fixture folder and runs `node_modules/.bin/knip` there, with no shell. Knip loads the reporter through jiti created at its working folder (`node_modules/knip/dist/util/jiti.js`), so the link resolves. Loss accepted: each such test file pays one build in its `beforeAll`.

## Arbitrated questions

### q-phax-source — How does a phase read phax's dead-code baseline at a5bbcf4 (`scripts/knipBaseline.ts`, `scripts/knip-baseline.ts`, `scripts/knip-reporter.ts`, `tests/unit/knipBaseline.test.ts`), which phase-03 to phase-07 port and §5.29 requires the port to pass? The ref `refs/sources/phax` the earlier runs used is no longer in holdline, and `phax.json` grants no `git` command.

- local-ref — Before the run, the maintainer fetches phax into holdline's object store, points `refs/sources/phax` at a5bbcf4 and grants `git show refs/sources/phax` and `git ls-tree refs/sources/phax`, as the command-contracts and oxlint-baseline runs did — abandons: a session that runs no command beyond the gates and generators: every phase can run `git show` and `git ls-tree` on that ref with any arguments after it. It can read any file of phax's tree at a5bbcf4, and through `git show --output=<file>` write that output to a file of its choosing within its sandbox's write scope. The maintainer also adds a ref and two grants before the run.
- outside-path — Grant `git -C /Volumes/Work/github/phax show a5bbcf4`, reading phax's checkout in place — abandons: a session confined to its worktree: the sandbox must also let the session read `/Volumes/Work/github/phax`, a repository outside it. Through arguments appended after the grant (another `a5bbcf4:` path, `--output=<file>`), the session can read any file of phax at that commit and write the output to a file of its choosing. The grant also writes the maintainer's folder layout into `phax.json`.
- no-source — Grant nothing: the phases port phax's behaviour from the spec's and the brief's account of it, and write phax's cases from that account — abandons: §5.29 and the ROADMAP's rule that the port passes phax's tests: no phase reads them, so nothing shows the port passes them. A behaviour phax's tests pin and the spec does not state is guessed.

Recommendation: local-ref — Any read of phax is a grant to the session, so this needs the operator's decision. `local-ref` is the narrowest grant that keeps §5.29: the session reads holdline's own object store, not a folder outside its worktree, and the two earlier ports ran on exactly this grant. `outside-path` widens the sandbox's read scope to another repository for the same files. `no-source` gives up a requirement the spec and the ROADMAP settle. Under `outside-path` the Required commands become `git -C /Volumes/Work/github/phax show a5bbcf4`. Under `no-source` they lose both `git` lines, and each phase replaces "read phax through the ref" with the spec's account.

Decision: local-ref — by operator (Rémy Loubradou), 2026-12-07
Why: Any read of phax is a grant to the session, so this needs the operator's decision. `local-ref` is the narrowest grant that keeps §5.29: the session reads holdline's own object store, not a folder outside its worktree, and the two earlier ports ran on exactly this grant. `outside-path` widens the sandbox's read scope to another repository for the same files. `no-source` gives up a requirement the spec and the ROADMAP settle. Under `outside-path` the Required commands become `git -C /Volumes/Work/github/phax show a5bbcf4`. Under `no-source` they lose both `git` lines, and each phase replaces "read phax through the ref" with the spec's account. Advocate: The strongest case for no-source: it grants the session nothing beyond the gates and generators, so no session can read or write anything through a git command, and no ref or grant has to be added to phax.json before the run. Principles: C1, C2, E0. Reversibility: cheap. Revised: none. Phase: phase-03.

### q-knip-versions — The spec settles that the reporter accepts the Knip releases whose reporter input holdline's tests record, from 6.48.0 to the newest at landing. A phase can run only the installed Knip 6.48.0, and only inside a test. Who records the inputs, and which releases does `KNIP_ACCEPTS` name?

- maintainer-recorded — Before the run, the maintainer records the reporter input of every Knip release from 6.48.0 to the newest, with the recorder and fixture project the preamble gives byte for byte, into `src/contracts/testing/knipReporterInput/<version>.json`. phase-03 decodes each, and `KNIP_ACCEPTS` names the lowest to the highest. — abandons: a run that starts from the plan alone: the maintainer runs one `pnpm dlx knip@<version>` per release before `phax run`, and a recording made from another project than the one given fails phase-03's expected-report test
- installed-only — phase-03 records Knip 6.48.0's reporter input itself: a test runs the installed Knip with the recorder on the fixture project, and the phase writes the recording from the failing diff. `KNIP_ACCEPTS` names Knip 6.48.0; a later change records newer releases. — abandons: the spec's range when a Knip release newer than 6.48.0 exists at landing: holdline reads its input as long as the fields hold, but the reporter does not name it, and nothing proves it

Recommendation: maintainer-recorded — It keeps the range the spec settles, as Oxlint's q-reports decision kept q-versions: a release is named because a recording proves it. The cost is one command per release on a project the preamble gives byte for byte, and only one command if 6.48.0 is still the newest. `installed-only` quietly narrows a promise the spec makes.

Decision: other — by operator (Rémy Loubradou), 2026-12-07
Why: The maintainer upgrades holdline's Knip to 6.53.0, the newest release, before the run (package.json `^6.53.0` and the lockfile, committed with the other pre-run changes). The installed Knip is then the newest at landing, so phase-03 records the installed Knip's reporter input itself, as installed-only describes, and `KNIP_ACCEPTS` names 6.53.0: the spec's range runs from holdline's lockfile to the newest, and both are 6.53.0. The preamble's recording step (the fixture folder, `recorder.mjs`, one `pnpm dlx knip@V` per release) goes; the recorder and the fixture project move into phase-03's tests. Every mention of 6.48.0 as the installed Knip becomes 6.53.0. The Knip internals the plan cites hold on 6.53.0, checked: `imported.default ?? imported` in `dist/util/loader.js`, `skipTypeOnly: options.isStrict` in `dist/graph/build.js`, `dist/util/jiti.js`, and the issue's `severity` set from the rules in `dist/IssueCollector.js`; holdline's `pnpm check:full` passes on 6.53.0. Advocate: The strongest case for maintainer-recorded: it keeps the spec's range as a promise proven by recordings of every release from the lockfile's to the newest, made on a project given byte for byte, so no release is named without a recording behind it. Principles: C1, C3, E0. Reversibility: cheap. Revised: preamble.summary, preamble.requiredCommandsNote, preamble.technicalArbitrations, phase-03, phase-07. Phase: phase-03.

## Decision log

- 2026-12-07 q-phax-source decided local-ref — operator (Rémy Loubradou)
- 2026-12-07 q-knip-versions decided other — operator (Rémy Loubradou) — revised 5 sections

---

## phase-01 — Repeatable flags in the command library {#phase-01-repeatable-flags}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The phase extends the command library's parsing, Commander declaration, option types and usage spec, across five files, with a kind of flag no command has yet. Every call of every command goes through that code, so the default medium effort is too little care for its reach.

A command of the command library can declare a flag that may be given any number of times: its values reach `run` in the order given, help and the usage spec show the flag, and a check its values fail refuses the call with 64. `holdline knip`'s `--report <file>` needs this, and today Commander keeps only an option's last value.

### Detailed instructions

- This is a gain the library carries for upstream. Comment it where it is made, as the library comments its other gains: `Gain carried for upstream (repeatable flags): …`. Nothing under `src/commands/` may name another project than holdline: `src/cli/onlyHoldlineNamed.test.ts` searches every file there.
- `src/commands/contract/shapes.ts`: `FlagShape` gains `readonly repeatable: boolean`. A flag is repeatable when its field's encoded type, `undefined` aside, is an array node (`SchemaAST.isArrays`) whose rest element is a string. For example `Schema.Array(Schema.String)`, made optional with `Schema.withDecodingDefaultKey(Effect.succeed([]))` or `Schema.optionalKey`. A repeatable flag is never a switch, always takes a value and shows no default; `defaultOf` already shows none for an array. Set `repeatable: false` everywhere else.
- `src/commands/commander/commanderAdapter.ts`: the `CommandSpec` flags gain `readonly repeatable?: boolean | undefined`. Declare a repeatable flag with Commander's argument parser that appends, `(value: string, previous: readonly string[] | undefined) => [...(previous ?? []), value]`, typed without `as`. `Matched.options` becomes `Readonly<Record<string, string | boolean | readonly string[]>>`. In the action, keep an array value only when `Array.isArray` holds and every element is a string, with no cast. A repeatable flag not given stays absent, so the field's default applies; given once, it is a one-element list.
- `src/commands/commander/run.ts`: pass `repeatable` from `flagShapes` into the command spec wherever flags are mapped for Commander. Widen the options type through `backedOptions`, which leaves a list value unchanged: a variable never backs a repeatable flag. Thread the type through `parseCall`'s callers.
- `src/commands/commander/undeclared.ts`: check that `readWords` keeps every occurrence of a value-taking option (`--report a --report b`, `--report=a`) and refuses none of them as undeclared. Change it only if it does not.
- `src/commands/contract/usage.ts`: a repeatable flag's node writes `var=#true`, usage's property for a flag that may be repeated, after its usage (`flag "--report <file>" var=#true …`), keeping the order of the other properties.
- A check on the array, for example at most one `-`, runs when the flags contract decodes. Its failure is the call's refusal, as any flag decode's is: exit 64, the field named in the refusal's details, the check's message in the refusal text. Make the message the check's own words, not Effect's generic one, so a command can name `--report -` in it.
- Tests in a new `src/commands/commander/repeatableFlags.test.ts`, on a sample program declared in the test (no holdline command), run through `src/commands/commander/testing/memoryIo.ts`:
  - given zero times, the default list;
  - once;
  - three times, mixing `--report a`, `--report=b` and `--report c`, in order;
  - a check refusing two `-`, giving 64 with its message on stderr and the field under `--json`;
  - the command's help shows `--report <file>`;
  - the usage spec's line for it holds `var=#true`;
  - `--json-schema` shows the flag as a list of strings.
- Run every existing test of the library: no existing command's behaviour, help or usage spec changes. `holdline.usage.kdl` must not change, because no holdline command uses the gain yet. If it does change, find out why before regenerating anything.
- Guardrails: no `as`, `!`, `any`, `oxlint-disable` or `@ts-*` comment, and no overload looser than its signature. `src/commands/**` is held to the rules `.oxlintrc.json`'s override names for the copy; the type escapes stay closed there too.

### Planned files to create

- `src/commands/commander/repeatableFlags.test.ts`

### Planned files to edit

- `src/commands/contract/shapes.ts`
- `src/commands/commander/commanderAdapter.ts`
- `src/commands/commander/run.ts`
- `src/commands/contract/usage.ts`

### Optional files that may be edited

- `src/commands/commander/undeclared.ts`
- `src/commands/contract/catalogue.ts`
- `src/commands/contract/index.ts`
- `src/commands/commander/index.ts`
- `src/commands/contract/conformance/cases.ts`
- `src/commands/commander/usage.test.ts`
- `src/commands/commander/help.test.ts`
- `src/commands/commander/catalogue.test.ts`
- `src/commands/commander/undeclared.test.ts`

### Boundary contracts

Producer: the command library (`src/commands/`). Consumer: `src/cli/knip.command.ts` (phase-04), which declares `report: Schema.Array(Schema.String)` with a default of `[]` and a check refusing two `-`. Contract: a flag whose field is an array of strings is repeatable; `run` receives its values in the order given, or the default when it is absent; a failing check is the call's refusal, 64, carrying the check's message; help shows `--<option> <value>`, and the usage spec adds `var=#true`.

### Test strategy

- a repeatable flag given zero, one or several times, in either spelling, decodes to its values in the order given — small · table · the decoded flags record run receives · in-phase
- a check on a repeatable flag's values refuses the call with 64, naming the field and carrying the check's message — small · example · exit code, stderr text and the refusal's details under --json · in-phase
- help, the usage spec and the command's JSON Schema show a repeatable flag, the usage spec with var=#true — small · example · expected help line, KDL line and schema · in-phase
- every existing command, its help and its usage spec behave as before — small · example · the library's existing suites, unchanged · in-phase

### Implementation order

1. `FlagShape.repeatable` in `shapes.ts`.
2. The Commander declaration and the widened `Matched.options` in `commanderAdapter.ts`.
3. The runner's mapping and option types in `run.ts`, and `undeclared.ts` if needed.
4. The usage spec's `var=#true` in `usage.ts`.
5. `repeatableFlags.test.ts`, then the existing suites.

### Excluded scope

- Any holdline command using the gain: `holdline knip` declares `--report` in phase-04.
- Repeatable switches, repeatable positional arguments, and a repeatable flag backed by a variable.
- Regenerating `holdline.usage.kdl` or `docs/cli/reference.md`: nothing in holdline's program changes.

### Verification

The new test file shows `--report a --report=b --report c` reaching `run` as `["a", "b", "c"]` and two `-` refused with 64 and the check's message. `pnpm gen:usage-spec` would leave `holdline.usage.kdl` byte-identical, because no holdline command declares a repeatable flag yet.

### Expected handoff content

- The exact field shape that makes a flag repeatable, and how a check's message reaches the refusal text (for `src/cli/knip.command.ts` in phase-04), with a code example.
- The usage spec line the gain writes.
- Every file created or edited beyond the planned files, and every change to code the phase did not plan to touch, with the reason.

### Commit subject

`feat(commands): repeatable flags`

### Commit body

A flag whose field is a list of strings may now be given any number of times: Commander collects each value in order, help shows the flag, the usage spec marks it var=#true, and a check on the list refuses the call with 64 and its own message. holdline knip's --report <file> needs it; until now Commander kept only the last value of an option given twice. A gain carried for upstream, tested on a sample program.

---

## phase-02 — Refusal and Decision shared by the baseline module {#phase-02-shared-decision}

**Recommended model:** claude-haiku-5-5
**Recommended effort:** medium
**Assignment reason:** The phase only moves two types and aliases them, a move the strictest-tsconfig run already made for Stdin and BaselineAtBase. typecheck, the existing tests and steme check it, so the lighter model the policy names for reproducing a pattern suffices.

The shared baseline module gives every tool's core module the shape of a refusal and of a use case's decision. Oxlint and TypeScript use them now and Knip will next, with no change of behaviour.

### Detailed instructions

- Create `src/core/baseline/decision.logic.ts`, holding two exported types with doc comments. `interface Refusal<R extends string> { readonly reason: R; readonly message: string }`: why a run gives no verdict, its reason and the sentence a person reads. `interface Decision<A> { readonly answer: A; readonly write: string | null }`: what a use case decides, the answer and the baseline's text to write, `null` to write nothing.
- `src/core/baseline/index.ts`: export both types. Rewrite the header comment. The shared module now also gives a refusal's and a decision's shapes. Its counted entries (per file, rule and kind) serve Oxlint. Entries keyed otherwise with no count, the tsconfig module's by configuration and option and the knip module's by file, issue type and name, keep their own comparison in their module and share the ports, the words, the reason rule, `Refusal` and `Decision`. `src/core/baseline/entries.logic.ts`'s header names `(Oxlint's, Knip's)` as the counted entries' users: make it Oxlint's alone.
- `src/core/oxlint/answer.logic.ts`: replace the `Refusal` interface with `export type Refusal = SharedRefusal<RefusalReasonName>` (import `Refusal as SharedRefusal` from `../baseline/index.js`), keeping its doc comment. Every importer keeps importing `Refusal` from where it does.
- `src/core/oxlint/baseline.reader.ts`: replace the `Decision` interface with `export type Decision = SharedDecision<CheckAnswer>`, keeping its doc comment.
- `src/core/tsconfig/answer.logic.ts`: the same for its `Refusal` (`SharedRefusal<TsconfigRefusalReasonName>`). The tsconfig module's `Decision` in `config.reader.ts` stays as it is, with `writes`, because `init` writes both the configuration and the baseline.
- Nothing else changes: no behaviour, no answer, no test expectation. `tool`, `refused` and `BASELINE_FILE` stay in each module, as the preamble settles.
- Guardrails: no `as`, `!`, `any`, `oxlint-disable` or `@ts-*` comment.

### Planned files to create

- `src/core/baseline/decision.logic.ts`

### Planned files to edit

- `src/core/baseline/index.ts`
- `src/core/baseline/entries.logic.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/core/oxlint/baseline.reader.ts`
- `src/core/tsconfig/answer.logic.ts`

### Optional files that may be edited

- `src/core/oxlint/index.ts`
- `src/core/tsconfig/index.ts`
- `src/core/tsconfig/config.reader.ts`

### Boundary contracts

Producer: the baseline facade (`src/core/baseline/index.ts`). Consumers: the oxlint and tsconfig modules now, the knip module from phase-04. Contract: `Refusal<R>` is `{ reason: R; message: string }` and `Decision<A>` is `{ answer: A; write: string | null }`, both read-only, both types only.

### Test strategy

- the Oxlint and tsconfig commands answer exactly as before the move — small · example · the existing core and cli suites, unchanged · in-phase

### Implementation order

1. `decision.logic.ts` and the facade's exports.
2. The oxlint aliases, then the tsconfig alias.
3. The header comments.

### Excluded scope

- Moving `tool`, `refused` or a baseline file's name: each stays in its module.
- Changing tsconfig's `Decision` from `writes` to `write`.
- Anything of the knip module.

### Verification

`git diff` touches only types and comments. Every existing test passes with no expectation changed, and steme finds nothing new: core.logic and core.readers already import the baseline facade.

### Expected handoff content

- The exact exports `Refusal` and `Decision` of `src/core/baseline/index.ts`, and the aliases `src/core/oxlint/answer.logic.ts`, `src/core/oxlint/baseline.reader.ts` and `src/core/tsconfig/answer.logic.ts` now declare.
- Every file created or edited beyond the planned files, and every change to code the phase did not plan to touch, with the reason.

### Commit subject

`refactor(core): share Refusal and Decision in the baseline module`

### Commit body

The shapes of a refusal and of a use case's decision move into src/core/baseline/decision.logic.ts as generic types, and the Oxlint and tsconfig modules alias them, so the knip module can share them. tool, refused and each baseline file's name stay in their modules; tsconfig keeps its Decision with writes. The baseline facade's comment no longer names Knip as a user of the counted entries: Knip's are keyed by file, type and name with no count. No behaviour changes.

---

## phase-03 — holdline/knip-reporter and the knip-report format {#phase-03-knip-reporter}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** The phase designs what no code in holdline shows yet. Code runs inside another program and decodes that program's interface; a package export leads to a composition with a default export; and a test installs a build into a fixture for a real Knip to load. It crosses contracts, core, cli and the adapters, the case the policy names for a stronger model.

Knip loads holdline's reporter by its package name (`knip --no-exit-code --reporter holdline/knip-reporter`) and prints one stamped `knip-report` through the `write` function Knip passes: the findings of severity `error` of the reported types by file, issue type and name, the reported types, and the configuration hints. So with `--output-file <file>` the report goes to the file and nothing to stdout. An input from Knip that moved prints no report and names the field and the Knip versions accepted on stderr. `knip-report` is exposed through `holdline/schemas` with its JSON Schema.

### Detailed instructions

- Read the preamble's Technical arbitrations and the decisions of q-phax-source and q-knip-versions first. The installed Knip is 6.53.0, the newest release, after the maintainer's upgrade. Read phax's reporter through the ref: `git show refs/sources/phax:scripts/knip-reporter.ts` (and `scripts/knipBaseline.ts` for the naming). Take its behaviour, not its layout. Unlike phax's, holdline's reporter writes only through Knip's `write`, never `process.stdout`.
- `src/contracts/knipReport.ts`: the written format `knip-report` at stamp `0.1.0`, `comment: null`, `frozen: []`, its header comment in the style of `tsconfigAnswer.ts`. Body: `{ reported: Array<string>, findings: Array<{ file: string, type: string, name: string }>, hints: Array<{ type: string, identifier: string }> }`. Register it under `written` in `src/contracts/holdline.ts`, and rewrite that file's header comment (knip-report now, knip-baseline and knip-answer next). Run `pnpm gen:json-schemas` to write `json/knip-report.schema.json`; never write it by hand. `history.lock.json` stays `{ "formats": {} }`.
- `src/contracts/knipReporterInput.ts`: the Effect Schema of Knip's reporter input as the preamble's arbitration states it, and `export const KNIP_ACCEPTS`, the sentence naming the accepted release: `Knip 6.53.0`. Decode `identifier` as a string or a `RegExp` (`Schema.instanceOf(RegExp)`). Decode `write` as a function with `Schema.declare((input) => typeof input === "function")`, an inferred predicate: write no `x is T` of your own. Ignore every key the reporter does not read. It is not registered in `holdline.ts`: Knip hands an object, not a document.
- The fixture project and the recorder, in `src/cli/testing/knipFixture.ts` byte for byte, as a record of path to text with a function that writes it into a folder, and the recorder's text exported as `RECORDER`. The project holds: `package.json`: `{ "name": "knip-fixture", "version": "1.0.0", "private": true, "type": "module", "dependencies": { "left-pad": "1.3.0" } }`; `knip.json`: `{ "entry": ["src/index.ts", "src/nope.ts"], "project": ["src/**/*.ts"], "rules": { "types": "warn" } }`; `src/index.ts`: `import { used } from "./a.js";`, `import { usedB } from "./b.js";`, `import { a } from "./dup.js";`, `import { Color } from "./shapes.js";`, `import type { Kept } from "./types.js";`, an empty line, then ``export const main = (kept: Kept): string => `${used}${String(usedB)}${String(a)}${Color.Red}${kept}`;``; `src/a.ts`: `import pad from "lodash";`, `import { missing } from "./missing.js";`, an empty line, then ``export const used = `${String(pad)}${String(missing)}`;``; `src/b.ts`: `export const usedB = 1;` and `export const unusedB = 2;`; `src/dup.ts`: `export const a = 1;` and `export { a as b };`; `src/shapes.ts`: `export enum Color {`, `  Red = "red",`, `  Teal = "teal",`, `}`; `src/types.ts`: `export type Kept = string;` and `export type UnusedType = number;`; `src/orphan.ts`: `export const orphan = 1;`. Every file ends with a newline. The recorder module is `export default (options) => { const { cwd } = options; const relative = (key, value) => (typeof value === "string" ? value.replaceAll(cwd, "<cwd>") : value); options.write(JSON.stringify(options, relative, 2)); };`, written on several lines. It replaces the folder's absolute path with `<cwd>`, so no path of any machine is committed.
- The recording, from a test: `src/cli/knipRecording.test.ts` writes the fixture and the recorder into a temporary folder, runs `node_modules/.bin/knip --no-exit-code --reporter ./recorder.mjs --output-file <tmp>/input.json` there with no shell, and compares the file with the committed `src/contracts/testing/knipReporterInput/6.53.0.json`. Write the recording from the failing diff. `JSON.stringify` drops the `write` function, so the tests that decode the recording add a recording `write` to it first. The Knip release the recording names is the one `KNIP_ACCEPTS` names.
- `src/core/knip/reporter.logic.ts`, exported by a new facade `src/core/knip/index.ts`: `reporterOutput(options: unknown)` answers `{ ok: true; text: string }` or `{ ok: false; message: string }`.
  - On success, `text` is `holdline.write("knip-report", body)`, the body built as the preamble's `knip-report` arbitration says. Findings are ordered by file, then type, then name, each compared by code point (write a comparison over `codePointAt`, not `<`). Each finding and each hint is kept once, and the types are ordered too.
  - On failure, the message names the path of the field that does not match (`issues.exports`, `configurationHints`), what it should hold, and `KNIP_ACCEPTS`. For example: `holdline's Knip reporter cannot read issues.exports from what Knip gave it (expected …). It reads the reporter input of Knip 6.53.0: upgrade holdline, or run a Knip it reads.` Build the path from the decode failure's issue path, as `src/contracts/decode.ts` does for `invalid`.
- `src/cli/knipReporter.composition.ts`: `export default async function knipReporter(options: unknown): Promise<void>`, named (`import/no-anonymous-default-export`), allowed by the `.oxlintrc.json` override the maintainer commits before the run. It calls `reporterOutput`.
  - On success, it reads `write` with `Reflect.get`, checks `typeof write === "function"` and calls it through `Reflect.apply(write, undefined, [text])`: no cast, no predicate of its own.
  - On failure, it awaits `writeStderr(`${message}\n`)` from `src/adapters/system/stdout.ts` and calls nothing else.
  - It never touches `process.stdout`.
  - Its header comment says what it is: the package export `holdline/knip-reporter`, the entry Knip loads, wired as `main.ts` wires the bin.
- `package.json`: add `"./knip-reporter": "./dist/cli/knipReporter.composition.js"` to `exports`, after `./json/*`. Change nothing else (the Knip upgrade is the maintainer's, before the run). Knip maps the export to its source and reads it as an entry in both runs. If `pnpm knip` reports the file as unused all the same, stop and say so: `knip.json` is the maintainer's.
- Move `buildPackage` (and what it needs) out of `src/contracts/door.test.ts` into `src/contracts/testing/builtPackage.ts`, exporting only what the two test files use, and import it back in the door test. Extend the door test: `FORMATS` and the listed formats gain `written knip-report`, in `holdline.ts`'s order.
- Tests: one beside each module, as the Test strategy lists.
  - `src/contracts/knipFormats.test.ts`: `knip-report` written then read back by `parseDocument` (format and stamp); a document stamped `https://unpkg.com/holdline@0.5.0/json/knip-report.schema.json` gives `newer-release`; a `findings[0].name` that is a number gives `invalid` at `findings[0].name`; the recording decodes with the reporter input's schema.
  - `src/core/knip/reporter.logic.test.ts`, on the recording: the expected body. The fixture's findings by file, type and name are `src/orphan.ts files src/orphan.ts`, `src/b.ts exports unusedB`, `src/shapes.ts enumMembers Color.Teal`, `package.json dependencies left-pad`, `src/a.ts unlisted lodash`, `src/a.ts unresolved ./missing.js` and `src/dup.ts duplicates a|b`, with whatever else Knip reports there, and never `UnusedType`. The hints include `entry-empty`; the reported types are the run's. Then hand-written inputs: a `warn` or `off` issue dropped; an issue of an unreported type dropped; `isDisableConfigHints` giving no hint; a `RegExp` identifier written as its source; a finding or hint given twice kept once; a `\` path read with `/`; a recording without `issues.exports` and one whose `configurationHints` is not a list, each giving a message that names the path and `KNIP_ACCEPTS`; and no `line`, `col` or `pos` anywhere in a text.
  - `src/cli/knipReporterRealKnip.test.ts`, in a `beforeAll`: build the package into a temporary folder, write the fixture into another, and link `node_modules/holdline` to the build. Then: `knip --no-exit-code --reporter holdline/knip-reporter` prints one document that `holdline.parse["knip-report"]` reads, its `$schema` `https://unpkg.com/holdline@0.1.0/json/knip-report.schema.json`, with the findings above and the `entry-empty` hint. Again with `--no-config-hints`: the same with no hint. With `--output-file reports/knip-default.json`: the file holds the report, stdout is empty. A child Node process in the fixture imports `holdline/knip-reporter` and calls it with a recording missing `issues.exports` and a `write` that records its calls: stdout is empty, `write` is never called, and stderr names `issues.exports` and `KNIP_ACCEPTS`.
- `docs/formats.md`: add `knip-report` (written by holdline's reporter, stamped 0.1.0, read by `holdline knip`), with its schema reachable as `holdline/json/knip-report.schema.json`.
- Guardrails: no `as`, `!`, `any`, `oxlint-disable` or `@ts-*` comment, no overload looser than its signature, no `process.env`, and no `new RegExp` built from a variable. Every parameter is read-only. Keep each file under `max-lines`; split a module rather than loosen anything.

### Planned files to create

- `src/contracts/knipReport.ts`
- `src/contracts/knipReporterInput.ts`
- `src/contracts/knipFormats.test.ts`
- `src/contracts/testing/builtPackage.ts`
- `src/contracts/testing/knipReporterInput/6.53.0.json`
- `json/knip-report.schema.json`
- `src/core/knip/index.ts`
- `src/core/knip/reporter.logic.ts`
- `src/core/knip/reporter.logic.test.ts`
- `src/cli/knipReporter.composition.ts`
- `src/cli/knipReporterRealKnip.test.ts`
- `src/cli/knipRecording.test.ts`
- `src/cli/testing/knipFixture.ts`

### Planned files to edit

- `src/contracts/holdline.ts`
- `src/contracts/door.test.ts`
- `package.json`
- `docs/formats.md`

### Optional files that may be edited

- `src/contracts/jsonSchemas.test.ts`
- `src/contracts/formats.test.ts`
- `src/contracts/testing/jsonSchemaFiles.ts`
- `src/adapters/system/stdout.ts`

### Boundary contracts

Knip, the consumer, calls the default export of `holdline/knip-reporter` with its reporter input and a `write` function, and awaits it. holdline, the producer, prints one `knip-report` through `write` or names the field that moved on stderr. Inside holdline, the composition is the consumer of the knip facade's `reporterOutput(options: unknown)`, which answers `{ ok: true, text }` or `{ ok: false, message }`, and of the stdout adapter's `writeStderr`. The `knip-report` shape is the contract every `holdline knip` command reads from phase-04: stamped, `reported`, `findings` by file, type and name, and `hints` by type and identifier.

### Test strategy

- a knip-report written by holdline reads back, a newer stamp is newer-release and a name that is a number is invalid at its path — small · example · parseDocument's format, stamp and failure kind with its path · in-phase
- the recorded Knip reporter input decodes and gives the fixture's expected knip-report — small · example · the expected findings, reported types and hints for the recording · in-phase
- the installed Knip's reporter input, recorded with the recorder on the fixture, equals the committed recording — medium · smoke · the committed 6.53.0.json · in-phase
- only errors of reported types become findings, hints follow isDisableConfigHints, a regular expression is its source, each finding and hint once, paths with / — small · example · hand-written reporter inputs and their expected bodies · in-phase
- an input without issues.exports or whose configurationHints is not a list gives no report and a message naming the path and the accepted Knip versions — small · example · the message text · in-phase
- the real Knip 6.53.0 loads holdline/knip-reporter from a built install and prints one stamped knip-report naming each finding by file, type and name, with no line or position — medium · smoke · the fixture's expected findings and the knip-report parse · in-phase
- with --no-config-hints the report holds no hint, and with --output-file the file holds the report and stdout is empty — medium · smoke · the first run's report and an empty stdout · in-phase
- the built reporter called with a moved input writes nothing through write or stdout and names the field on stderr — medium · example · the child process's stdout, stderr and recorded write calls · in-phase
- the door lists knip-report and resolves its JSON Schema by name — medium · smoke · the door test's format list and resolved files · in-phase

### Implementation order

1. The contracts: `knipReport.ts`, registered, `pnpm gen:json-schemas`; then `knipReporterInput.ts`.
2. The fixture, the recorder, and the recording of the installed Knip, then `KNIP_ACCEPTS`.
3. `src/core/knip/reporter.logic.ts` and the facade, test-first against hand-written inputs and the recording.
4. The composition and the `package.json` export.
5. `builtPackage.ts`, the door test, then the real-Knip test.
6. `docs/formats.md`.

### Excluded scope

- Any `holdline knip` command, `knip-baseline` or `knip-answer` (phase-04 onward).
- Recording the run's mode or `hasConfigLoadErrors` in the report.
- Knip's tag hints.
- Recording any Knip release but the installed one, and upgrading Knip: the maintainer did that before the run.
- Running Knip outside a test, or any `pnpm dlx`.

### Verification

In the real-Knip test, Knip 6.53.0 resolves `holdline/knip-reporter` from a fixture folder whose `node_modules/holdline` links to a fresh build. Its stdout is one `knip-report` holding `src/dup.ts duplicates a|b` and `src/shapes.ts enumMembers Color.Teal` and no `UnusedType`. The same run with `--output-file` leaves stdout empty. `pnpm knip` passes in both modes with the new export and no change to `knip.json`.

### Expected handoff content

- The exact exports of `src/core/knip/index.ts`, `src/contracts/knipReport.ts`, `src/contracts/knipReporterInput.ts` (`KNIP_ACCEPTS`'s text) and `src/contracts/testing/builtPackage.ts`, and `knipFixture.ts`'s shape.
- The recording made, the Knip release it names, and how the reporter treats an absent `severity`.
- Whether Knip saw the new export as an entry with no change to `knip.json`.
- Any behaviour of phax's reporter left out, with the reason.
- Every file created or edited beyond the planned files, and every change to code the phase did not plan to touch, with the reason.

### Commit subject

`feat(knip): holdline/knip-reporter and the knip-report format`

### Commit body

Knip loads holdline's reporter by its package name and it prints one stamped knip-report through the write function Knip passes, so --output-file sends it to a file: the issues of severity error of the reported types, each named by file, issue type and name and never by line, the reported types, and the configuration hints. What Knip hands it is decoded with Effect, and a field that moved prints no report and is named on stderr with the Knip version accepted. The reporter imports nothing of knip. Covered by the recorded reporter input of Knip 6.53.0 and by the real Knip loading the reporter from a built install.

---

## phase-04 — holdline knip init, with the knip formats and the reports' read path {#phase-04-knip-init}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** The phase sets the knip module's shape that check and prune repeat: several reports from stdin and files read in one pass, a fourth answer format, the merge and naming port. It lands them end to end across contracts, core, adapters and cli in the run's largest phase, the case the policy names for a stronger model.

A project gives Knip's reports to `holdline knip init` on stdin, with `--report <file>`, or both with `--report -`, and gets `knip-baseline.json`: one entry per finding of all the reports, each counted once, each with the reason `debt`, ordered by file, type and name by code point. The command refuses, with 2, a report it cannot trust, a report holding a configuration hint, and an existing baseline, writing nothing. `--report -` given twice is a refused call, 64. `--json` prints a stamped `knip-answer`. `knip-baseline` and `knip-answer` are exposed through `holdline/schemas`.

### Detailed instructions

- Read the preamble's Technical arbitrations first: the read path, the refusal order, `knip-answer`'s body and the text layout are settled there. Read phax through the ref: `git show refs/sources/phax:scripts/knipBaseline.ts` and `git show refs/sources/phax:tests/unit/knipBaseline.test.ts`.
- Contracts. `src/contracts/knipBaseline.ts`: the written format `knip-baseline` at `0.1.0`, `frozen: []`, body `{ entries: Array<{ file: string, type: string, name: string, reason: string }> }`. Its `comment` is the spec's `$comment`, exactly: "Written by holdline: the dead code Knip finds that this repository accepts, each with its reason. Remove the code and run `holdline knip prune` to remove an entry; only the maintainer adds one, by hand, with its reason." `src/contracts/knipAnswer.ts`: the written format `knip-answer` at `0.1.0`, `comment: null`, with the body and every refusal reason of the preamble, and the exported types `KnipAnswer` and `KnipRefusalReasonName`. Register both in `holdline.ts` (`knip-baseline`, `knip-answer` after `knip-report`) and update its header comment. Run `pnpm gen:json-schemas`. Extend `door.test.ts`'s `FORMATS` and the listed formats, and `knipFormats.test.ts`.
- `src/core/knip/answer.logic.ts`: `KnipCommand`; `Refusal` (an alias of the shared `Refusal<KnipRefusalReasonName>`); `answerWith(body)`, deriving `ok` (not refused, and `past`, `stale`, `unreasoned` and `hints` all empty); `refused(command, refusal, hints = [])`, the decision of a refused run with every list empty but `hints` and `write: null`; `pipeInto(command)`, which reads `pipe \`knip --no-exit-code --reporter holdline/knip-reporter\` into \`holdline knip <command>\``.
- `src/core/knip/baseline.reader.ts`: `BASELINE_FILE = "knip-baseline.json"`, and `Decision`, an alias of the shared `Decision<KnipAnswer>`.
- `src/core/knip/report.logic.ts`: `readReport(source, piped)`, where `source` names stdin or a file and `piped` is the `Stdin` or the file read. It answers the report or a refusal.
  - A terminal is `stdin-terminal`. A missing or unreadable file is `report-missing` or `report-unreadable`, naming the file. Empty text is `report-empty`. Text that is not JSON is `not-json`.
  - JSON not meant as a `knip-report` is `not-knip-report`. A report is meant when its `$schema` names `knip-report.schema.json`, or it holds `findings`, `reported` or `hints`. An object holding an `issues` list is named as Knip's JSON reporter, which leaves the hints out, as §6 shows.
  - A `holdline.parse["knip-report"]` failure is `report-invalid`, naming its kind, `newer-release` asking to upgrade holdline, and an `invalid` field's path.
  - Every message names its source and `knip --no-exit-code --reporter holdline/knip-reporter`.
- `src/core/knip/findings.logic.ts`, porting phax's naming and merge:
  - the key `{ file, type, name }` and its code-point order, file, then type, then name;
  - `merged(reports)`: findings, hints and reported types, each once;
  - `repeatedKeys(entries)`;
  - `initialEntries(findings)`, one `debt` entry per finding, ordered.
- `src/core/knip/reports.reader.ts`:
  - the port type `ReportFile` (`{ kind: "missing" } | { kind: "unreadable"; message } | { kind: "text"; text }`);
  - `ReportsInputs`: `reports: readonly string[]`, the call's `--report` values; `stdin: () => Effect<Stdin>`; `reportFile: (file) => Effect<ReportFile>`;
  - `readReports(inputs, command)`. With no report, stdin alone. Otherwise each report in the order given, `-` read through `stdin`, which is called at most once and only then. It answers the merged reports, or the first refusal met; every report is read before any comparison.
- `src/core/knip/init.command.ts`: `InitInputs extends ReportsInputs` with `baselineExists`. The order:
  1. The reports.
  2. A hint in any report: `config-hints`, the hints listed. The message reads: "Knip gave a configuration hint, so it is not reading the project as configured; holdline writes no baseline from it."
  3. The baseline exists: `baseline-exists`, the message reading "knip-baseline.json exists; `init` writes it once. Run `holdline knip prune` to lower it."
  4. The entries and `holdline.write("knip-baseline", { entries })`, with `written: { file, entries, debt }`.
  Export `init`, `InitInputs`, `ReportFile`, `ReportsInputs` and `BASELINE_FILE` from the facade, only what is used.
- `src/adapters/system/reportFile.ts`: `readReportFile(file, cwd = process.cwd())` answers the `ReportFile`. A path that does not exist is `missing`. One that cannot be read, a folder among them, is `unreadable` with the error's message. Otherwise the text, as UTF-8. Synchronous reads inside `Effect.sync`, as `baselineFile.ts` does.
- `src/cli/verdicts.contract.ts`: `KnipAnswerOutput` (`$schema` then `knipAnswer`'s fields) and `stampedKnip`, beside the other two, and the header comment.
- `src/cli/knip.command.ts`:
  - the group `knip`, summary "Holds Knip's findings against knip-baseline.json", holding `init` in this phase (`check` and `prune` come later; keep the commands' order check, prune, init, as the oxlint group does);
  - `ReportFlags`: `report: Schema.Array(Schema.String)`, default `[]`, `identifier: "file"`, with a description saying what it is (a report holdline's reporter wrote, by its path; `-` names stdin; repeatable, the reports compared as one; without it, stdin holds the one report), and a check refusing two `-` with the message "`--report -` is given twice; stdin holds one report";
  - `init`: summary "Write knip-baseline.json from Knip's reports, once", a help stating its reads, writes and exits as the oxlint commands' helps do, and shell-free examples: `knip --no-exit-code --reporter holdline/knip-reporter | holdline knip init`, and the two-mode form with `--report reports/knip-default.json --report -`;
  - `KnipInputs` with `init: (reports) => InitInputs` and `writeBaseline`.
  The commands import no adapter.
- `src/cli/knip.render.ts`: `renderKnipAnswer` (the written line, as the preamble's layout says) and `knipRefusalNote` (`✗ <message>`; for `config-hints`, the hint rows through `columns`, then `Fix Knip's configuration, then run \`holdline knip <command>\` again.`).
- `src/cli/knip.composition.ts`: `readStdin`, `readReportFile`, `baselineExists(BASELINE_FILE)` and `writeBaseline(BASELINE_FILE, text)`. `src/cli/main.ts`: register `knip` after `tsconfig`, and update the header comment. Then `pnpm gen:usage-spec` and `pnpm gen:reference`; never edit their outputs by hand.
- Tests, one beside each module, as the Test strategy lists. `src/core/knip/phaxMerge.test.ts` ports every case of phax's `knipBaseline.test.ts` about naming, merging and the initial baseline, adapted only where the reports move from a spawned Knip to the reports given. `src/cli/testing/knipReports.ts` builds report texts with `holdline.write("knip-report", …)`. `src/cli/knipInit.test.ts` runs holdline through `src/cli/testing/runHoldline.ts` in a `fixtureRepository()`.
- `docs/formats.md`: add `knip-baseline` (written, 0.1.0, with its `$comment`) and `knip-answer` (written, 0.1.0).
- Guardrails: as in every phase; no `process.env`; no `new RegExp` from a variable; every parameter read-only; split rather than loosen.

### Planned files to create

- `src/contracts/knipBaseline.ts`
- `src/contracts/knipAnswer.ts`
- `json/knip-baseline.schema.json`
- `json/knip-answer.schema.json`
- `src/core/knip/answer.logic.ts`
- `src/core/knip/baseline.reader.ts`
- `src/core/knip/report.logic.ts`
- `src/core/knip/report.logic.test.ts`
- `src/core/knip/findings.logic.ts`
- `src/core/knip/findings.logic.test.ts`
- `src/core/knip/reports.reader.ts`
- `src/core/knip/reports.reader.test.ts`
- `src/core/knip/init.command.ts`
- `src/core/knip/init.command.test.ts`
- `src/core/knip/phaxMerge.test.ts`
- `src/adapters/system/reportFile.ts`
- `src/adapters/system/reportFile.test.ts`
- `src/cli/knip.command.ts`
- `src/cli/knip.render.ts`
- `src/cli/knip.render.test.ts`
- `src/cli/knip.composition.ts`
- `src/cli/knipInit.test.ts`
- `src/cli/testing/knipReports.ts`

### Planned files to edit

- `src/contracts/holdline.ts`
- `src/contracts/door.test.ts`
- `src/contracts/knipFormats.test.ts`
- `src/core/knip/index.ts`
- `src/cli/verdicts.contract.ts`
- `src/cli/main.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`
- `docs/formats.md`

### Optional files that may be edited

- `src/cli/verdicts.contract.test.ts`
- `src/cli/main.test.ts`
- `src/adapters/system/baselineFile.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/cli/testing/runHoldline.ts`
- `src/core/baseline/index.ts`

### Boundary contracts

The command `init` (cli) consumes the knip facade's `init(inputs)`, which answers `{ answer: KnipAnswer, write: string | null }`; the command writes `write` through the composition's `writeBaseline` and answers with the stamped `knip-answer`. The core reads through ports the composition fills with adapters:
- `stdin` (`readStdin`), called at most once and only when the call has no `--report` or names `-`;
- `reportFile(file)` (`readReportFile`), answering missing, unreadable or text;
- `baselineExists`.
phase-05 and phase-06 reuse `ReportsInputs` and `readReports` unchanged.

### Test strategy

- each kind of report (terminal, empty, not JSON, Knip's JSON reporter, other JSON, newer stamp, field moved, missing or unreadable file) is refused with its reason, naming its source and the reporter invocation — small · table · refusal reason and message per input · in-phase
- merging reports counts each finding and hint once and a type as reported when any report reports it, whatever the order or repetition — small · property · merge is idempotent and order-independent, on a fixed seed · in-phase
- entries are ordered by file, type and name by code point — small · example · package.json, then src/B.ts, then src/a.ts · in-phase
- stdin is read only with no --report or with --report -, at most once, and the reports are read in the order given — small · example · fake ports recording each read · in-phase
- init writes one debt entry per finding, and refuses a hint and an existing baseline writing nothing — small · example · the decision against fake ports · in-phase
- phax's naming, merge and initial-baseline cases pass on the port — small · example · phax's own expectations at a5bbcf4 · in-phase
- holdline knip init end to end: two reports give three entries with unusedB once, --report - twice is 64, a missing or broken second report is 2, a hint or an existing baseline is 2, and the bytes stay unchanged — medium · smoke · exit codes, stderr and file bytes · in-phase
- init with --json prints one knip-answer whose first key is $schema, which parseDocument reads, with the same exit — medium · smoke · parseDocument's format and the exit code · in-phase
- the report file adapter answers missing, unreadable for a folder, and the text — medium · example · temporary files and folders · in-phase
- the init line and the hint refusal's rows are written as the layout says — small · example · expected text · in-phase

### Implementation order

1. The contracts, registered, `pnpm gen:json-schemas`, and the door test.
2. `answer.logic.ts` and `baseline.reader.ts`.
3. `report.logic.ts`, then `findings.logic.ts` with phax's cases, then `reports.reader.ts`.
4. `init.command.ts` and the facade.
5. `reportFile.ts`.
6. `verdicts.contract.ts`, `knip.render.ts`, `knip.command.ts`, `knip.composition.ts`, `main.ts`, then the generators.
7. The process tests, then `docs/formats.md`.

### Excluded scope

- `holdline knip check` (phase-05) and `prune` (phase-06), the uncovered-type guard and reading `knip-baseline.json`.
- Real Knip end to end beyond phase-03's reporter test (phase-07).
- `docs/knip.md` (phase-07).

### Verification

In a temporary repository, `holdline knip init --report default.json --report production.json`, given the AC's two reports, writes a `knip-baseline.json` with `$schema` first, `$comment` second and exactly three entries. `holdline knip init --report - --report -` exits 64 naming `--report -`, with no file written. `holdline --help` lists `knip` after `tsconfig`.

### Expected handoff content

- The exact exports of `src/core/knip/index.ts`, `ReportsInputs`, `readReports` and `KnipInputs`, the refusal reasons used and their messages.
- The flag schema of `--report`.
- The phax cases ported and any disagreement between phax's tests and the spec, named for the maintainer.
- Every file created or edited beyond the planned files, and every change to code the phase did not plan to touch, with the reason.

### Commit subject

`feat(knip): holdline knip init and the knip formats`

### Commit body

holdline knip init reads Knip's reports from stdin, --report <file>, or both with --report -, merges them so each finding and hint counts once, and writes knip-baseline.json once: one entry per finding with the reason debt, ordered by file, type and name by code point. A report it cannot trust, a configuration hint or an existing baseline is refused with 2 and nothing is written; --report - twice is a refused call, 64. Adds knip-baseline and knip-answer, written and stamped 0.1.0, with their JSON Schemas. Ports phax's naming and merge cases.

---

## phase-05 — holdline knip check {#phase-05-knip-check}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

Giving Knip's reports to `holdline knip check` fails the build, in one answer, on every finding the baseline does not hold, every entry no finding matches (naming `holdline knip prune`), every entry without a reason, and every configuration hint (exit 1). It passes with the entries and their `debt` count (exit 0), and never writes. A missing or unreadable baseline, two entries for one file, type and name, and an entry whose issue type no report reports are refused with 2.

### Detailed instructions

- Read the preamble's Technical arbitrations. Read phax's compare through the ref (`git show refs/sources/phax:scripts/knipBaseline.ts`, and its test).
- `src/core/knip/baseline.logic.ts`:
  - `entriesOf(text, named)`: reads `knip-baseline` with `holdline.parse["knip-baseline"]`. A failure is `baseline-unreadable`, naming the failure's kind and message: `newer-release` asks to upgrade holdline, `invalid` names its path (e.g. `entries[1].name`). Two entries for one key are `duplicate-entries`, naming each repeated file, type and name.
  - `sizeOf(entries)`: `{ entries, debt }`.
  - `uncovered(entries, reported)`: an `uncovered-type` refusal naming each uncovered type and its number of entries, in the spec's words: "knip-baseline.json holds 3 devDependencies entries, and no report given reports devDependencies. Give the default run's report too."
- `src/core/knip/compare.logic.ts`, porting phax's compare: `past` (findings no entry holds), `stale` (entries of a reported type that no finding matches, with their reasons), `unreasoned` (entries whose reason `isUnreasoned`), each ordered by code point.
- `src/core/knip/check.query.ts`: `CheckInputs extends ReportsInputs` with `baselineText`. The order:
  1. The reports (phase-04's `readReports`).
  2. No baseline: `no-baseline`, naming `holdline knip init` and `pipeInto("init")`.
  3. `entriesOf`.
  4. `uncovered`.
  5. The comparison, `hints` the merged hints, `baseline: sizeOf(entries)`, `write: null`.
  A hint does not refuse `check`: it fails it, whatever the baseline holds and whatever Knip's configuration says. Export `check` and `CheckInputs` from the facade.
- `src/cli/knip.command.ts`: add `check` first in the group, with summary "Compare Knip's reports with knip-baseline.json; write nothing", a help in the oxlint commands' style naming its reads and exits, shell-free examples, and `ReportFlags`. `src/cli/knip.render.ts`: the pass line and the four sections of the preamble's layout. The entries' rows of `past`, `stale` and `unreasoned` are aligned together through `columns`; the hints' rows are aligned on their own. `src/cli/knip.composition.ts`: `check` with `readBaseline(BASELINE_FILE)`. Then `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Tests, as the Test strategy lists. `src/core/knip/phaxCompare.test.ts` ports every compare case of phax's `knipBaseline.test.ts`. `src/cli/knipCheck.test.ts` runs, in a `fixtureRepository()`:
  - a baseline holding exactly two reports' findings, passing with its counts, its bytes unchanged;
  - the stdin-or-reports case: the report piped in, then the same report given with `--report` while stdin holds `{oops`, both exiting 0;
  - a new finding past the baseline;
  - an entry no longer found, naming `holdline knip prune`;
  - a reason of `"  "`;
  - two reports with hints `entry-empty src/nope.ts` (in both) and `entry-redundant src/index.ts`, failing once per hint;
  - every failure in one `--json` answer under `past`, `stale`, `unreasoned` and `hints`;
  - the uncovered-type guard on a report lacking `devDependencies`, alone (2, naming `devDependencies` and 1 entry) and then with a report that covers it (0);
  - no baseline;
  - a baseline stamped 0.5.0, one whose `entries[1].name` is a number, and one with a repeated entry;
  - passing, failing and refused runs with and without `--json`, with the same exits.
- Guardrails: as in every phase.

### Planned files to create

- `src/core/knip/baseline.logic.ts`
- `src/core/knip/baseline.logic.test.ts`
- `src/core/knip/compare.logic.ts`
- `src/core/knip/compare.logic.test.ts`
- `src/core/knip/check.query.ts`
- `src/core/knip/check.query.test.ts`
- `src/core/knip/phaxCompare.test.ts`
- `src/cli/knipCheck.test.ts`

### Planned files to edit

- `src/core/knip/index.ts`
- `src/cli/knip.command.ts`
- `src/cli/knip.render.ts`
- `src/cli/knip.render.test.ts`
- `src/cli/knip.composition.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/cli/testing/knipReports.ts`
- `src/core/knip/findings.logic.ts`
- `src/core/knip/answer.logic.ts`
- `src/core/knip/reports.reader.ts`

### Boundary contracts

The command `check` consumes the knip facade's `check(inputs)`, which answers a `Decision` whose `write` is always `null`. `CheckInputs` is `ReportsInputs` plus `baselineText: () => Effect<string | null>`, which the composition fills with `readBaseline(BASELINE_FILE)`. phase-06 reuses `entriesOf`, `sizeOf` and `uncovered` from `src/core/knip/baseline.logic.ts`.

### Test strategy

- past, stale and unreasoned are computed as phax computes them, with stale limited to reported types — small · table · expected lists per findings and entries · in-phase
- an entry whose type no report reports refuses check, naming each type and its number of entries — small · example · refusal reason and message · in-phase
- a baseline that does not parse, is newer, or repeats a key is refused naming its kind, path or key — small · table · refusal reason and message per baseline · in-phase
- phax's compare cases pass on the port — small · example · phax's own expectations at a5bbcf4 · in-phase
- holdline knip check end to end: passes with its counts, fails with every group in one answer, a hint fails whatever the baseline, refusals give 2, and no file's bytes change — medium · smoke · exit codes, stdout, stderr and file bytes · in-phase
- a passing, a failing and a refused check exit the same with and without --json, the JSON a knip-answer parseDocument reads — medium · smoke · exit codes and parseDocument's format · in-phase
- the check lines are aligned in columns under their headings — small · example · expected text · in-phase

### Implementation order

1. `baseline.logic.ts`, then `compare.logic.ts` with phax's cases.
2. `check.query.ts` and the facade.
3. The command, the renderer, the composition, then the generators.
4. The process tests.

### Excluded scope

- `prune` (phase-06).
- Real Knip end to end (phase-07).
- Comparing the baseline with the git base (`shrink-against-base`).

### Verification

In a temporary repository, with reports and a baseline holding one finding past, one stale entry, one entry without a reason and one hint, `holdline knip check --json` exits 1 with all four listed. The baseline's bytes are unchanged. A report lacking `devDependencies` given alone exits 2 naming `devDependencies` and 1 entry.

### Expected handoff content

- The exact exports of `src/core/knip/baseline.logic.ts` and the facade's `check` and `CheckInputs`.
- The phax compare cases ported and any disagreement with the spec, named for the maintainer.
- Every file created or edited beyond the planned files, and every change to code the phase did not plan to touch, with the reason.

### Commit subject

`feat(knip): holdline knip check`

### Commit body

holdline knip check compares the findings of the reports given with knip-baseline.json and lists, in one answer, every finding past the baseline, every entry no longer found (naming holdline knip prune), every entry without a reason and every configuration hint, which fails whatever the baseline holds. It exits 0, 1 or 2 and never writes. An entry whose issue type no report reports is refused rather than read as dead code removed. Ports phax's compare cases.

---

## phase-06 — holdline knip prune from the base {#phase-06-knip-prune}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

After removing dead code, `holdline knip prune` rewrites `knip-baseline.json` from the baseline committed at the base (`HEAD`, or `--base <ref>`), capped by `HEAD`'s. It drops the entries no finding matches any more, keeps every other entry with its reason, adds nothing, never reads the working copy, and exits 0 whatever is still past. It refuses, with 2 and nothing written, a report it cannot trust, a report with a hint, a base or `HEAD` without a readable baseline, and an entry whose type no report reports.

### Detailed instructions

- Read the preamble's Technical arbitrations (`prune` and the refusal order). Read phax's prune through the ref.
- `src/core/knip/prune.logic.ts`: `pruned(baseEntries, headEntries, merged)` answers `{ entries, dropped }`. `entries` are the base's entries that `HEAD` also holds (same file, type and name), with the base's reasons, without the stale ones, ordered by code point. `dropped` are the stale ones, with their reasons. It never adds an entry.
- `src/core/knip/prune.command.ts`: `PruneInputs extends ReportsInputs` with `base`, `baselineAtBase` and `baselineAtHead` (`BaselineAtBase`). The order:
  1. The reports.
  2. A hint (`config-hints`, as in `init`).
  3. The base: `unresolved` is `base-unresolved`; `missing` is `no-baseline`, naming `holdline knip init`.
  4. `entriesOf` at the base.
  5. `HEAD`'s baseline, its absence `no-baseline`, then `entriesOf` there.
  6. `uncovered` on the base's entries that `HEAD` also holds.
  7. `pruned`, answered with `past`, `stale`, `unreasoned` and `hints` empty, `baseline: sizeOf(base's entries)` and `pruned: { base, dropped }`, and `write: holdline.write("knip-baseline", { entries })`.
  Write the refusals' messages as `holdline oxlint prune` writes them. Export `prune` and `PruneInputs`.
- `src/cli/knip.command.ts`: `prune` between `check` and `init`, with `ReportFlags` plus `base` (default `HEAD`, `identifier: "ref"`, described as `holdline oxlint prune`'s is), a help naming its reads, writes and exits, and shell-free examples, among them `holdline knip prune --base origin/main --report reports/knip-default.json --report -`. `src/cli/knip.render.ts`: the pruned line and the dropped rows. `src/cli/knip.composition.ts`: `prune: (reports, base) => …` with `baselineAt(base, BASELINE_FILE)` and `baselineAt("HEAD", BASELINE_FILE)`. Then `pnpm gen:usage-spec` and `pnpm gen:reference`.
- Tests, as the Test strategy lists. `src/core/knip/phaxPrune.test.ts` ports every prune case of phax's `knipBaseline.test.ts`; `prune`'s base, overwrite and exit are the spec's. `src/cli/knipPrune.test.ts` runs, in a `fixtureRepository()` with commits:
  - the drop: one stale entry dropped, two kept with their reasons, a new finding not added; then `check` exits 1 naming only that finding;
  - an entry added by hand in the working copy and not committed is erased;
  - a branch `main` lacking an entry `HEAD` holds: `--base main` writes `HEAD`'s entries without it, and none `HEAD` lacks;
  - the file written with `$schema` and `$comment` first;
  - a report holding a hint, on a baseline with a stale entry: 2, nothing changed;
  - a production-only report against a `devDependencies` entry: 2;
  - no baseline at `HEAD`, and `--base no-such-ref`: each 2, naming `holdline knip init`;
  - unreadable, newer and duplicated baselines committed at `HEAD`: each 2;
  - `--report - --report -`: 64;
  - each exits the same with `--json`.
- Guardrails: as in every phase.

### Planned files to create

- `src/core/knip/prune.logic.ts`
- `src/core/knip/prune.logic.test.ts`
- `src/core/knip/prune.command.ts`
- `src/core/knip/prune.command.test.ts`
- `src/core/knip/phaxPrune.test.ts`
- `src/cli/knipPrune.test.ts`

### Planned files to edit

- `src/core/knip/index.ts`
- `src/cli/knip.command.ts`
- `src/cli/knip.render.ts`
- `src/cli/knip.render.test.ts`
- `src/cli/knip.composition.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/knip/baseline.logic.ts`
- `src/cli/testing/knipReports.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/core/knip/answer.logic.ts`

### Boundary contracts

The command `prune` consumes the knip facade's `prune(inputs)`. `PruneInputs` is `ReportsInputs` plus `base: string`, `baselineAtBase` and `baselineAtHead`, both `() => Effect<BaselineAtBase>` from the shared baseline facade. The composition fills them with the existing `baselineAt(ref, file)` of `src/adapters/system/git.ts`, which reaches git only by `rev-parse --verify --quiet --end-of-options <ref>^{commit}` and `show <sha>:./<file>`.

### Test strategy

- prune keeps the base's entries HEAD also holds, with the base's reasons, drops the stale ones and adds none — small · table · expected entries and dropped lists · in-phase
- a pruned baseline never holds an entry absent from the base or from HEAD, nor one no finding matches of a reported type — small · property · subset invariants on generated entries and findings, on a fixed seed · in-phase
- prune refuses, in order, a report, a hint, an unresolved or missing base, an unreadable baseline, a missing HEAD and an uncovered type, writing nothing — small · table · refusal reason per input and write null · in-phase
- phax's prune cases pass on the port — small · example · phax's own expectations at a5bbcf4 · in-phase
- holdline knip prune end to end: from HEAD and from --base main, the working copy never read, exit 0, then check naming only the new finding — medium · smoke · written file bytes and exit codes · in-phase
- prune's refusals end to end exit 2 or 64 and leave every file's bytes unchanged — medium · smoke · exit codes and file bytes · in-phase

### Implementation order

1. `prune.logic.ts` with phax's cases.
2. `prune.command.ts` and the facade.
3. The command, the renderer, the composition, then the generators.
4. The process tests.

### Excluded scope

- Reworking what `pruned` reports against the written-over file (the ROADMAP's `prune`'s report item).
- Real Knip end to end and `docs/knip.md` (phase-07).

### Verification

In a temporary repository whose `HEAD` commits a baseline with one stale entry, `holdline knip prune` exits 0 naming it as dropped, and the file holds the other two entries with their reasons and nothing else. An entry added by hand to the working copy before the run is gone afterwards.

### Expected handoff content

- The exact exports of `prune.logic.ts`, `prune.command.ts` and the facade.
- The phax prune cases ported and any disagreement with the spec, named for the maintainer.
- Every file created or edited beyond the planned files, and every change to code the phase did not plan to touch, with the reason.

### Commit subject

`feat(knip): holdline knip prune from the base`

### Commit body

holdline knip prune rewrites knip-baseline.json from the baseline committed at the base (HEAD, or --base <ref>), capped by HEAD's: it drops the entries no finding matches, keeps every other entry with its reason, adds nothing, never reads the working copy, and exits 0. A report with a configuration hint, a report that does not cover the baseline's issue types, or a base without a readable baseline is refused with 2 and nothing is written. Ports phax's prune cases.

---

## phase-07 — Real Knip end to end, phax's tests mapped, and docs/knip.md {#phase-07-knip-end-to-end}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

Real Knip 6.53.0 reports, through holdline's reporter from a built install, reach `holdline knip init`, `check` and `prune` in the forms the docs show: both modes in one pipe, a report written by `--output-file`, a moved line that changes nothing. Every case of phax's `knipBaseline.test.ts` has its port or names the section that replaces it. `docs/knip.md` tells a maintainer how to run it in a shell, in CI and as phax steps, and the ROADMAP's `knip-baseline` item is ticked.

### Detailed instructions

- `src/cli/testing/knipFixture.ts`: add a second fixture project. A function `onlyTested` in `src/c.ts` is used only by `src/c.test.ts`. `knip.json` has `"entry": ["src/index.ts!", "src/**/*.test.ts"]` and `"project": ["src/**/*.ts!"]`, so that only the production run (`--production --strict`) reports `src/c.ts exports onlyTested`. Keep phase-03's fixture byte for byte.
- `src/cli/knipRealKnip.test.ts`. In a `beforeAll`, build the package with `src/contracts/testing/builtPackage.ts` and link it into each fixture folder as `node_modules/holdline`. Run `node_modules/.bin/knip` with an argument list and no shell, never reading its exit, and pipe its stdout into holdline with `runHoldline` (`input`). Cases:
  - `knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json`, then the production run piped into `holdline knip init --report reports/knip-default.json --report -` and into `check` the same way: exit 0. With the `onlyTested` entry removed from the baseline: exit 1, naming `src/c.ts`, `exports` and `onlyTested`.
  - A baseline holding `src/core/parse.ts exports parseLegacy`: Knip's report before and after ten lines are inserted above the export is byte-identical, and `check` exits 0 on both.
  - The report written with `--output-file` is read by `holdline knip check --report reports/knip-default.json`.
  - The built reporter called with a recorded input missing `issues.exports`, its stdout piped into `holdline knip check`: stdout empty, stderr naming `issues.exports`, check exiting 2 naming an empty input.
  - In the built install, `formats` from `holdline/schemas` lists `knip-baseline`, `knip-answer` and `knip-report`, each `holdline/json/<format>.schema.json` resolves to a file, and `parseDocument` reads the baseline `init` wrote as `knip-baseline` at 0.1.0.
- phax's tests. Read `git show refs/sources/phax:tests/unit/knipBaseline.test.ts` and list its cases (`describe` and `test` titles). Every case must have a passing port in `src/core/knip/phaxMerge.test.ts`, `phaxCompare.test.ts` or `phaxPrune.test.ts`. A case about spawning Knip or choosing its flags is instead named, in the handoff, with the spec section that replaces it (§5.1, the reports given). Port any case still missing. Name each disagreement between phax's tests and the spec for the maintainer.
- `docs/knip.md`, for the reader §11 names, in `docs/oxlint.md`'s structure and voice:
  - Running Knip in both modes with `--no-exit-code --reporter holdline/knip-reporter`: the default run to `--output-file reports/knip-default.json`, the production run piped with `--report reports/knip-default.json --report -`. Say these work in a shell and as phax steps alike, and that `reports/` belongs in `.gitignore`.
  - Writing the baseline once with `init`; checking it in CI; pruning it after removing dead code, from `HEAD` (commit an entry added by hand first) or `--base <ref>`.
  - Accepting a finding by hand with its reason, and the file's shape.
  - What a configuration hint means and why it fails `check` and refuses `init` and `prune`.
  - Why the same reports go to every command: a finding only the production run gives counts as removed when its report is left out, and a report that does not cover a type the baseline holds is refused. The warning against `--no-config-hints`.
  - The exit codes.
  - "In a phax run": the JSON of the next instruction.
  - Knip versions: the reporter accepts `KNIP_ACCEPTS`'s release (Knip 6.53.0), and a field that moved is named.
  - What holdline does not do: run Knip, guard Knip's configuration, compare with the git base.
  - See also.
- The JSON of "In a phax run" follows `docs/oxlint.md`'s shape exactly. Under `gateProfiles.standard`:
  - `protectedPaths: []`;
  - `beforeGate`, one step: `id: "prune-dead-code"`, and a `command` list of three. First the string `pnpm exec knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json`. Then `{ "pipe": ["pnpm exec knip --production --strict --no-exit-code --reporter holdline/knip-reporter", "pnpm exec holdline knip prune --report reports/knip-default.json --report -"], "exit": "last" }`. Then the string `pnpm exec oxfmt knip-baseline.json`. The step's `protectedWrites` is `["knip-baseline.json"]` and its `runsFrom` is `["knip.json"]`;
  - `steps`, one gate step: `command` the pipe `{ "pipe": ["pnpm exec knip --production --strict --no-exit-code --reporter holdline/knip-reporter", "pnpm exec holdline knip check --report reports/knip-default.json --report -"], "exit": "last" }`, with `surface: "structural"` and `firing: "every-phase"`.
  Below it, say that the gate reads the default report the before-gate step wrote, because a gate step holds one command. Say, as `docs/oxlint.md` does, that `HEAD` is the phase's base while the before-gate steps run, and that holdline and Knip run from `node_modules`, which no `runsFrom` can name, as every gate command's tools already do. The maintainer checks the wiring with `phax validate` after the run.
- `ROADMAP.md`: tick `knip-baseline` (`- [x]`) and add a "Landed" sentence in the style of the items above it, saying what landed (the three commands, the reporter, the three formats, `docs/knip.md`), without a pull request number, which the maintainer adds. `docs/oxlint.md` and `docs/tsconfig.md` may gain a See also link to `docs/knip.md`.
- Guardrails: as in every phase.

### Planned files to create

- `src/cli/knipRealKnip.test.ts`
- `docs/knip.md`

### Planned files to edit

- `src/cli/testing/knipFixture.ts`
- `ROADMAP.md`

### Optional files that may be edited

- `src/core/knip/phaxMerge.test.ts`
- `src/core/knip/phaxCompare.test.ts`
- `src/core/knip/phaxPrune.test.ts`
- `src/contracts/testing/builtPackage.ts`
- `src/cli/testing/runHoldline.ts`
- `docs/oxlint.md`
- `docs/tsconfig.md`

### Test strategy

- both modes reach one check through one pipe, the default report from a file and the production one on stdin, and a production-only finding is compared — medium · smoke · exit 0, then exit 1 naming src/c.ts exports onlyTested · in-phase
- inserting lines above an export changes neither Knip's report through the reporter nor check's verdict — medium · metamorphic · byte-identical reports before and after, and exit 0 on both · in-phase
- a report Knip writes with --output-file is read by holdline knip check --report — medium · smoke · exit code and an empty Knip stdout · in-phase
- a moved reporter input gives check nothing to read, and check exits 2 naming an empty input — medium · smoke · reporter stderr and check's exit and message · in-phase
- a built install lists the three Knip formats, resolves their schemas and reads init's baseline as knip-baseline 0.1.0 — medium · smoke · formats list, resolved files and parseDocument's format and stamp · in-phase
- every case of phax's knipBaseline.test.ts has a passing port or is named with the spec section that replaces it — small · table · phax's test titles at a5bbcf4 · in-phase

### Implementation order

1. The second fixture in `knipFixture.ts`.
2. `knipRealKnip.test.ts`, case by case.
3. phax's cases mapped and any missing port added.
4. `docs/knip.md`, then `ROADMAP.md`.

### Excluded scope

- holdline holding its own dead code through `holdline knip` (a later ROADMAP item).
- Any change to `phax.json`, `knip.json` or another protected path: the wiring is documented, not applied.
- Running `phax validate`: the maintainer checks the docs page's wiring after the run.

### Verification

The real-Knip test passes on the installed Knip 6.53.0: two modes through one pipe, a moved line, `--output-file`, a moved reporter input and the built install, each as its test line says. The handoff's table maps every case title of phax's test to its port or to a spec section. `docs/knip.md`'s phax wiring uses only the keys `docs/oxlint.md`'s does.

### Expected handoff content

- The table of phax's test cases at a5bbcf4: each with its port's file and title, or the spec section replacing it, and each disagreement with the spec named for the maintainer.
- A note asking the maintainer to run `phax validate` on `docs/knip.md`'s wiring and to add the pull request number to the ROADMAP's landed sentence.
- Every file created or edited beyond the planned files, and every change to code the phase did not plan to touch, with the reason.

### Commit subject

`test(knip): real Knip end to end, and docs/knip.md`

### Commit body

Real Knip 6.53.0 reports, through holdline/knip-reporter from a built install, reach holdline knip init, check and prune as the docs show them: both modes in one pipe with --report <file> --report -, a report written by --output-file, a moved line that changes nothing, a moved reporter input refused as an empty input. Every case of phax's knipBaseline tests is ported or named with the section that replaces it. docs/knip.md shows the shell and phax wiring, and the ROADMAP's knip-baseline item is ticked.
