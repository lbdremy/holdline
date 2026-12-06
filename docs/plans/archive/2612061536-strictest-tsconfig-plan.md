---
status: Completed
source-spec: docs/specs/2612041354-strictest-tsconfig.md
completes-spec: true
approved:
  date: 2026-12-06
  baseline: aa683e1
---
# strictest-tsconfig

This plan adds `holdline tsconfig check`, `init` and `prune`. Each reads the configuration TypeScript resolves (`tsc --showConfig -p <config>`) on stdin. It holds that configuration against the strictest set of compiler options for the running TypeScript, and against `tsconfig-baseline.json`, whose accepted exceptions can only be removed. The run adds the formats `tsconfig-baseline` (written, stamped 0.1.0) and `tsconfig-resolved` (read, accepting tsc 7.0.2). It adds the `--json` answer's format as q-answer decides, and `docs/tsconfig.md`. It implements the whole of docs/specs/2612041354-strictest-tsconfig.md and follows the pattern `holdline oxlint` set: each use case takes readers and returns its answer and its writes, and verdicts pick the exit; text lines are aligned in columns, and a composition wires the adapters.

**Why phase-01 is large.** Knip runs in both modes with its hints as errors. In production mode it fails on any dependency, file or export that the bin or the `holdline/schemas` door does not reach. The JSON-with-comments package `jsonc-parser` must be in `package.json` before the run, because a phase cannot add a dependency. So the first phase must already use it from the bin. `check` reads the configuration named by `--project` (spec §5.4, §5.5) through it, so phase-01 lands `check` end to end. It carries the formats, the moves into the shared baseline module, the strictest set and the adapters with it. phase-02 adds `init` and phase-03 adds `prune` and the docs page. All three repeat phase-01's shape. phase-01 sets the shape of the `tsconfig` module that the later phases repeat. To review it before they run, hold that phase at run time (`phax run --hold`); the plan declares no interactive stop, because the Oxlint run already reviewed the pattern.

**What the maintainer commits before `phax run`**, in one commit on the branch the run starts from. Do not push it to `main` alone: Knip reports `jsonc-parser` as unused until phase-01 lands.

1. Add the runtime dependency: `pnpm add jsonc-parser@^3.3.1`. This is Microsoft's JSON-with-comments scanner, parser and editor, the one VS Code uses, maintained and with no dependency of its own. Its `modify` and `applyEdits` insert a property and leave every other byte alone, which is what `init` needs (§5.20). Then check from the repository root that Node loads its named exports from ESM: `node --input-type=module -e "import { parse, parseTree, modify, applyEdits } from 'jsonc-parser'; console.log(typeof parse, typeof parseTree, typeof modify, typeof applyEdits)"` must print `function function function function`. If it does not, the package's build cannot be imported by name from ESM. Decide on another package, or on an import form `.oxlintrc.json` accepts, before running: the plan assumes named imports.
2. In the protected `standard/steme.standard.json`, allow the adapters' engines to import it. In `vocabulary.scopes.adapters.imports`, add `"npm:jsonc-parser"` right after `"npm:oxc-parser"`. In `vocabulary.concepts["adapters.engines"]`, set `"what"` to `"The libraries driven in process: the parser that reads comments, and the editor of JSON with comments."`, and add `"npm:jsonc-parser"` to its `only` list right after `"npm:oxc-parser"`. Nothing else in the file changes.
3. No other protected path changes. The tsconfigs, `.oxlintrc.json`, `knip.json`, `vitest.config.ts`, `guardrails.test.ts`, the history lock and `phax.json` stay as they are. `history.lock.json` stays `{ "formats": {} }`, because nothing is released. Every fixture `tsconfig.json` and `tsconfig-baseline.json` is written in a temporary folder, never in the repository. The recorded `tsc` outputs are stored under other names.

No file is deleted or renamed in this run, because a phase cannot write the git index: a module that moves keeps its file, and the code that moves is edited in place.

## Gate profile

`standard`

## Required commands

- `pnpm gen:json-schemas`
- `pnpm gen:usage-spec`
- `pnpm gen:reference`

The three generators are already granted in `security.agentCommands`, and the gates come from the `standard` profile. No phase needs any other command. The installed `tsc` (`node_modules/.bin/tsc`) runs only inside the tests, on fixture folders in temporary directories.

## Technical arbitrations

- **Slices, not layers, with the dependency first.** Knip in production mode, and `jsonc-parser` added before the run, force phase-01 to land `check` end to end, reading the named configuration through `jsonc-parser`. Loss accepted: phase-01 is large, which is why it runs on a stronger model and can be held for review.
- **What moves into the shared baseline module (`src/core/baseline/`).** These move from `src/core/oxlint/`, edited in place: the port types every tool reads through, `Stdin` and `BaselineAtBase`, into a new `src/core/baseline/inputs.reader.ts`; `counted`, into a new `src/core/baseline/words.logic.ts`; and the rule that a reason is empty or only whitespace, as an exported predicate of `entries.logic.ts` that `compare.logic.ts` uses. The baseline facade exports them, and the Oxlint facade stops exporting what moved. The counted comparison and pruning (`compare`, `prune`, `cappedBy`) stay for Oxlint and Knip. A tsconfig entry is keyed by configuration and option and has no count, so the `tsconfig` module keeps its own keyed entries, staleness and pruning. Loss accepted: the shared module holds two ideas of an entry side by side, counted for the tools and keyed for the configuration.
- **Adapters take the file they read.** `src/adapters/system/baselineFile.ts` and `git.ts`'s `baselineAt` take the baseline's file name as a parameter instead of importing Oxlint's `BASELINE_FILE`. `stdin.ts` imports `Stdin` from the baseline facade. A new `configFile.ts` reads and writes the named configuration, a new `installedTypescript.ts` finds the installed TypeScript's version, and a new `src/adapters/engines/jsonc.ts` is the only importer of `jsonc-parser`. Each composition passes its tool's file names.
- **`columns` moves to `src/cli/lines.contract.ts`.** A renderer may import contracts, cli contracts, core facades and logic, but never another renderer. So the column layout both renderers share becomes the text output's contract, which both renderers import. Loss accepted: a layout helper sits beside the output contracts.
- **Effective values are the spec's rule, exactly (§4).** An option the resolved configuration sets keeps its value. A member of the `strict` family it does not set takes `strict`'s effective value. Any other option takes the running TypeScript's default. A table of defaults per release holds those defaults: `strict` and `noUncheckedSideEffectImports` default to true from 6.0 if the release notes and the installed tsc confirm it; `forceConsistentCasingInFileNames` defaults to true from 5.0; `allowUnreachableCode` and `allowUnusedLabels` have no boolean default and are `null`, which is looser. A contract test proves the 7.0.2 defaults of `strict` and `noUncheckedSideEffectImports` on the installed tsc. No forced value is special-cased, `alwaysStrict` included. Loss accepted: the defaults of older releases rest on the release notes alone.
- **The running TypeScript.** `--typescript X.Y.Z` (optionally `-prerelease`, compared on its three numbers) wins. Otherwise holdline reads `node_modules/typescript/package.json` in the working folder or the nearest folder above it, as Node finds a package, and exits 2 naming `--typescript` when there is none (§5.6). A flag value of another form is a refused call, 64, from the command's flag schema. A release above 7.0 is held to 7.0's set and defaults, the newest holdline ships, and the answer names both releases. Loss accepted: a `tsc` other than the installed one is judged by the installed one's set unless the flag says otherwise (decided in the spec's q-versions).
- **A configuration or not.** JSON that is not an object, or an object with none of the top-level keys `tsc --showConfig` prints (`compilerOptions`, `files`, `include`, `exclude`, `references`, `compileOnSave`, `watchOptions`, `typeAcquisition`), is `not-resolved-config` (§5.2): an Oxlint report is one. Any other object that `tsconfig-resolved` does not decode is `resolved-invalid` (§5.3), naming the `invalid` path and the format's `accepts`. Text that is not JSON, including tsc's error text, is `not-json`.
- **The pipe guard (§5.5).** It reads the named configuration's own `compilerOptions`, not its `extends`, and compares every boolean option set there with the piped value. When the pipe does not set the option, its effective value stands in: the defaults table's value for an option in the set, or `false` for any other. A difference refuses with `pipe-mismatch`, naming the option, both values and the file.
- **Refusal order, the same for the three commands:** stdin, then the named configuration (missing, not JSON with comments), then the pipe guard, then the TypeScript version, then the baseline (missing, unreadable, two entries for one configuration and option), then the configuration's listing. Each refusal exits 2 and writes nothing.
- **The tsc recordings come from the tests, not from a granted command.** phase-01 stores `tsc --showConfig` outputs of fixture projects under `src/contracts/testing/tsconfigResolved/7.0.2/`. A real-tsc contract test runs the installed tsc on the same projects and checks agreement. The phase writes each recording from that test's failing diff. Loss accepted: the phase copies tsc's output through a test loop rather than running `tsc` itself, so no session is granted a new command.
- **Where `init` writes (§5.18, §5.20).** The added options go after the last property of the named configuration's `compilerOptions`, one per line at that object's indentation, in the order of the strictest set's table, through `jsonc-parser`'s `modify` and `applyEdits` with the indentation and end of line detected from the file. A trailing comma the file has stays after the last option. `compilerOptions` is created when the named file has none. When the resolved configuration sets no `strict`, `"strict": true` is written instead of the family's looser members. Only looser options are added, so under TypeScript 7 (if `strict` defaults to true there) an absent `strict` is not written. ac-init-strict's first case then runs with `--typescript 5.9.3`.
- **What `prune` writes (§5.23, §5.24).** It starts from the baseline committed at the base (`HEAD` by default). It keeps only the configurations and entries that the baseline committed at `HEAD` also has, with the base's reasons, and drops the checked configuration's stale entries. The checked configuration must be listed at both commits, or `prune` exits 2 naming `holdline tsconfig init`. `--base` reaches git only as `git rev-parse --verify --quiet --end-of-options <ref>^{commit}`, then `git show <sha>:./tsconfig-baseline.json`, as `holdline oxlint prune` does.
- **Configuration names.** `--project` defaults to `tsconfig.json`. It is normalised as a POSIX path (`./tsconfig.test.json` becomes `tsconfig.test.json`, `\` becomes `/`), and the normalised name keys the baseline's `configs` and entries.

## Arbitrated questions

### q-answer — Is the `--json` answer of `holdline tsconfig` a member of `check-answer` (`tool: "tsconfig"`, as the spec's indicative example shows), or a written format of its own, `tsconfig-answer`?

- own-format — A written format `tsconfig-answer` at 0.1.0 (`tool: "tsconfig"`, `command`, `ok`, `refused`, `config`, `typescript`, `newestSet`, `looser`, `stale`, `unreasoned`, `baseline`, then `written` and `pruned`). `check-answer` and the Oxlint code stay as they are. — abandons: one answer format for every tool, which the spec's indicative `--json` example shows: a reader of holdline's answers learns a second format, the door lists `tsconfig-answer` beside the two formats §5.28 names, and the verdicts and the stamping in `verdicts.contract.ts` serve two formats
- union — `check-answer` becomes a union discriminated by `tool`: the Oxlint member as it is, and a `tsconfig` member with the fields above. — abandons: a written format whose shape is an object with named properties: `writtenJsonSchema` (`src/contracts/jsonSchema.ts`) learns a root that is a union of objects, `check-answer`'s JSON Schema becomes an `anyOf`, and the Oxlint answer type, output contract and renderer are narrowed to their member, all inside phase-01, the largest phase

Recommendation: own-format — The spec leaves the answer's format open (§10). The two answers share no list: Oxlint's `stale` holds counts per file, rule and kind; the configuration's holds options and reasons. A union saves a format name, but changes the written-format mechanism and every Oxlint answer type in the phase that already carries the most. A format of its own changes nothing that exists, and costs a reader one more entry in `formats`. If union is decided, phase-01 does the union instead: `src/contracts/tsconfigAnswer.ts` is not created, `json/tsconfig-answer.schema.json` is not generated, `src/contracts/checkAnswer.ts` and `src/contracts/jsonSchema.ts` are edited, and the door lists the two new formats only.

Decision: own-format — by operator (Rémy Loubradou), 2026-12-06
Why: The spec leaves the answer's format open (§10). The two answers share no list: Oxlint's `stale` holds counts per file, rule and kind; the configuration's holds options and reasons. A union saves a format name, but changes the written-format mechanism and every Oxlint answer type in the phase that already carries the most. A format of its own changes nothing that exists, and costs a reader one more entry in `formats`. If union is decided, phase-01 does the union instead: `src/contracts/tsconfigAnswer.ts` is not created, `json/tsconfig-answer.schema.json` is not generated, `src/contracts/checkAnswer.ts` and `src/contracts/jsonSchema.ts` are edited, and the door lists the two new formats only. Advocate: The strongest case for union: one answer format serves every tool, as the spec's indicative `--json` example shows, so a reader of holdline's answers learns one format and the door lists no extra entry. Principles: C1, C5, P8. Reversibility: cheap. Revised: none. Phase: phase-01.

## Decision log

- 2026-12-06 q-answer decided own-format — operator (Rémy Loubradou)

---

## phase-01 — holdline tsconfig check, with its formats and the shared baseline ports {#phase-01-tsconfig-check}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** It designs what no code shows yet and what phase-02 and phase-03 repeat: the strictest set with its per-release defaults, effective values, a keyed baseline, the pipe guard, adapters to the installed TypeScript and to jsonc-parser, and a second answer format. It also moves shared code out of the Oxlint module, and it crosses every scope. The policy names this case for a stronger model.

A project pipes `tsc --showConfig -p <config>` into `holdline tsconfig check [--project <config>] [--typescript <version>]`. It learns every option looser than the strictest set of its TypeScript that `tsconfig-baseline.json` does not accept with a reason, every entry no longer needed and every entry without a reason, in one answer (exit 0 or 1). A configuration holdline cannot trust is refused with 2 and nothing is written. `tsconfig-baseline`, `tsconfig-resolved` and, under q-answer's recommendation, `tsconfig-answer` are exposed through `holdline/schemas` with their JSON Schemas.

### Detailed instructions

- Read the preamble's Technical arbitrations and q-answer's decision first. This phase is written for `own-format`. If q-answer is decided `union`, the preamble's q-answer rationale says which files change instead, and the fields below go into a `tool: "tsconfig"` member of `check-answer`.
- Shared moves first, with every Oxlint test still passing. Move `Stdin` (from `src/core/oxlint/code.reader.ts`) and `BaselineAtBase` (from `src/core/oxlint/baseline.reader.ts`) into a new `src/core/baseline/inputs.reader.ts`. Move `counted` (from `src/core/oxlint/answer.logic.ts`) into a new `src/core/baseline/words.logic.ts`. Add to `src/core/baseline/entries.logic.ts` an exported predicate that a reason is empty or only whitespace, and use it in `compare.logic.ts`. Export all four from `src/core/baseline/index.ts` and update its header comment. Remove what moved from `src/core/oxlint/index.ts`, and change every importer to the baseline facade: the Oxlint core files, `src/adapters/system/stdin.ts`, `git.ts`, `src/cli/oxlint.render.ts` and the tests. Move the private `columns` out of `src/cli/oxlint.render.ts` into a new `src/cli/lines.contract.ts`, exported, with its doc comment. A renderer may not import another renderer, but may import a cli contract.
- Adapters by file name: `src/adapters/system/baselineFile.ts`'s three functions take the baseline file's name (`baselineExists(file, cwd)`, `readBaseline(file, cwd)`, `writeBaseline(file, text, cwd)`, with `cwd` last and defaulting to `process.cwd()`). `git.ts`'s `baselineAt(ref, file, cwd)` shows `<sha>:./<file>`. Both stop importing `BASELINE_FILE`, and `src/cli/oxlint.composition.ts` passes Oxlint's. Update `src/adapters/system/git.test.ts` to the new signature. Delete no file.
- Formats, in `src/contracts/`, importing only `effect`. `tsconfigBaseline.ts`: the written format `tsconfig-baseline`, stamp `0.1.0`, no frozen shape. Its body is `{ configs: Array<string>, entries: Array<{ config: string, option: string, reason: string }> }`. Its `comment` is exactly the spec's: "Written by holdline: the compiler options this repository keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason."
- `tsconfigResolved.ts`: the read format `tsconfig-resolved`, never stamped, `accepts: "tsc 7.0.2"` (the lowest to the highest recorded release, like `oxlint-report`'s). Its shape is `{ compilerOptions }`. `compilerOptions` holds, as optional boolean keys, every option of the strictest set plus `strict`, `declaration` and `composite`, and keeps every other key as unknown (`Schema.StructWithRest` with a `Schema.Record(Schema.String, Schema.Unknown)` rest, or whatever Effect 4 offers for that). The core reads every boolean option the pipe sets this way. Other top-level fields are ignored. A non-boolean `strict` gives `invalid` at `compilerOptions.strict`, and a missing `compilerOptions` gives `invalid` at `compilerOptions`. Use `Schema.optionalKey`, never `Schema.optional`.
- `tsconfigAnswer.ts`: the written format `tsconfig-answer`, stamp `0.1.0`, `comment: null`. Its body: `tool` (literal `tsconfig`); `command` (`check | prune | init`); `ok` (true exactly when the exit is 0); `refused` (optional key: `{ reason, message }`); `config` (the normalised configuration name, always present); `typescript` (optional key: the running version); `newestSet` (optional key: present only when the running version is newer than holdline's newest set, holding that set's release, `7.0`); `looser` (array of `{ option, value: boolean | null, strictest: boolean }`, where `null` means not set and no boolean default); `stale` (array of `{ option, reason }`); `unreasoned` (array of `{ option }`); `baseline` (optional key: `{ entries, debt }`, counted over the checked configuration's entries). The refusal reasons of this phase are `stdin-terminal`, `stdin-empty`, `not-json`, `not-resolved-config`, `resolved-invalid`, `config-missing`, `config-unreadable`, `pipe-mismatch`, `typescript-unknown`, `typescript-unreadable`, `no-baseline`, `baseline-unreadable`, `duplicate-entries` and `not-listed`. phase-02 and phase-03 add `written`, `pruned` and their reasons.
- Register the three formats in `src/contracts/holdline.ts`: written `oxlint-baseline`, `check-answer`, `tsconfig-baseline`, `tsconfig-answer`; read `oxlint-report`, `tsconfig-resolved`. Update its header comment. Run `pnpm gen:json-schemas`, and never write `json/*.schema.json` by hand. In `src/contracts/door.test.ts`, extend `FORMATS` and the expected `formats` list with the new formats, in the order `formats` gives them. Update the exact-list test in `src/contracts/oxlintFormats.test.ts` the same way.
- Recordings. In `src/contracts/testing/tsconfigProjects.ts`, export the fixture projects as text: each a record from file path to content, with a `src/index.ts` holding `export const one = 1;` so that tsc finds an input. Three projects: `holdlineOwn` (a `tsconfig.json` that is byte for byte holdline's root `tsconfig.json` as committed now, its 3 December 2026 version); `strictest` (a `tsconfig.json` setting `strict: true` and every other option of the set at its strictest, with `declaration: true` and `isolatedDeclarations: true`); and `weakenedBeneath` (`strictest`'s `tsconfig.json` plus a `tsconfig.test.json` extending it with `noUnusedLocals: false`). Store what tsc 7.0.2 prints for each under `src/contracts/testing/tsconfigResolved/7.0.2/` as `holdlineOwn.json`, `strictest.json` and `weakenedBeneath.json` (the last for `-p tsconfig.test.json`). Never name a recording `tsconfig.json` or `*-baseline.json`. To get the exact text, write the real-tsc agreement test first (see Tests), run it, and copy tsc's output from its diff.
- The strictest set, in `src/core/tsconfig/strictest.logic.ts`, as data in the spec's §6 order. Each row holds the option, its strictest value, the release it is asked from (`null` for always), whether it is a `strict` family member, and whether it is asked only of a configuration that emits declarations. Rows, with the spec's indicative releases, each checked against TypeScript's release notes as far as you can: `noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization` (family, always); `strictBuiltinIteratorReturn` (family, 5.6); `useUnknownInCatchVariables` (family, 4.4); `alwaysStrict` (family, always); `noUncheckedIndexedAccess` 4.1; `exactOptionalPropertyTypes` 4.4; `noPropertyAccessFromIndexSignature` 4.2; `noImplicitOverride` 4.3; `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters` (always); `allowUnreachableCode: false`, `allowUnusedLabels: false` (always); `verbatimModuleSyntax` 5.0; `isolatedModules` (always); `erasableSyntaxOnly` 5.8; `noUncheckedSideEffectImports` 5.6; `forceConsistentCasingInFileNames` (always); `skipLibCheck: false` (always); `isolatedDeclarations` 5.5, only for a configuration that emits declarations. Beside the rows, keep TypeScript's default per option and release, as listed in the preamble's effective-value arbitration, with one comment per default naming its release, plus `strict`'s own default. Also here: parsing a version (`X.Y.Z` with an optional `-suffix`), comparing versions on their numbers, the newest set (`7.0`), and the set for a version and for whether declarations are emitted (`declaration` or `composite` true in the resolved configuration).
- `src/core/tsconfig/effective.logic.ts`: the effective value of each option of the set (preamble), and the looser options of a resolved configuration, in the table's order, each with its effective value (`null` when unset with no boolean default) and its strictest value. `src/core/tsconfig/resolved.logic.ts`: from `Stdin` to the decoded resolved configuration plus its raw boolean options, or a refusal. The refusals are `stdin-terminal`, `stdin-empty` (empty or only whitespace), `not-json`, `not-resolved-config` and `resolved-invalid`, as the preamble's arbitration settles, the last naming the `invalid` path and `accepts`. Every message names the pipe `tsc --showConfig -p <config>` into `holdline tsconfig <command>`.
- `src/core/tsconfig/baseline.logic.ts`: reads a baseline's text with `holdline.parse["tsconfig-baseline"]`. It refuses `baseline-unreadable`, naming the failure's kind (`newer-release`, `invalid` with its path, …) and message, and `duplicate-entries`, naming each repeated configuration and option. It also gives the checked configuration's entries, whether a configuration is listed, its stale entries (option not looser in it, or not in the set for this version and declarations), its unreasoned entries, and their size `{ entries, debt }`. Keep the entries ordered by configuration, then option.
- `src/core/tsconfig/answer.logic.ts`: `answerWith` (derives `ok`: not refused, and `looser`, `stale` and `unreasoned` empty), `refused(command, config, refusal)` and the `Refusal` type. `src/core/tsconfig/config.reader.ts`: the ports and the shared read. `NamedConfig` is `{ kind: "missing" } | { kind: "unreadable", message } | { kind: "read", options }`, where `options` is the named file's own `compilerOptions` as parsed. `InstalledTypescript` is `{ kind: "none" } | { kind: "version", version, file } | { kind: "unreadable", file, message }`. `Decision` is `{ answer, writes: readonly { file, text }[] }`, with `BASELINE_FILE = "tsconfig-baseline.json"`. Also `readConfig(inputs, command)`, which runs the refusals in order (stdin, named configuration, pipe guard, version) and returns the resolved configuration, the running version and its set, or the first refusal.
- `src/core/tsconfig/check.query.ts`: the `check` use case. Its inputs are the normalised `project`, `typescript` (`string | null`), `stdin`, `namedConfig`, `installedTypescript` and `baselineText` (each effectful). It runs `readConfig`, then the baseline refusals (`no-baseline` and `not-listed` naming `holdline tsconfig init`, then unreadable and duplicates), then the verdict, with `writes: []`. `src/core/tsconfig/index.ts` is the facade: it exports `check`, its inputs type, the port types and `BASELINE_FILE`, and only what the cli and adapters use.
- Adapters. `src/adapters/engines/jsonc.ts` is the only importer of `jsonc-parser`. It parses a configuration's text with comments and trailing commas allowed. It answers the root object's `compilerOptions` (an empty object when absent), or a message naming the first parse error (`printParseErrorCode`) and its offset when the text does not parse, the root is not an object, or `compilerOptions` is not an object. `src/adapters/system/configFile.ts` reads the named configuration's text relative to `cwd` (`null` when missing) and writes it whole; phase-02 uses the write. `src/adapters/system/installedTypescript.ts` walks from `cwd` up to the root, looking for `node_modules/typescript/package.json`. It decodes its `version` with Effect Schema and answers `none`, `version` with the file, or `unreadable`. No `process.env`, no `node:os`, no `node:module`.
- Command line. `src/cli/tsconfig.command.ts` declares the group `tsconfig`, summary "Holds the TypeScript compiler options against the strictest set and tsconfig-baseline.json". Its command `check` has the summary "Compare tsc --showConfig on stdin with the strictest set and tsconfig-baseline.json; write nothing", a help text stating its exits, the example `tsc --showConfig -p tsconfig.json | holdline tsconfig check`, and the flags `--project <path>` (default `tsconfig.json`) and `--typescript <version>` (optional, decoded as `X.Y.Z[-suffix]`, so another form is a refused call). It declares no runner `stdin` source. Its output is the stamped `tsconfig-answer`, and it uses the shared `verdicts`. `src/cli/verdicts.contract.ts` keeps `Answer` and `stamped` for `check-answer`, adds the output schema and stamping of `tsconfig-answer`, and makes `verdicts` read only `ok` and `refused`, so that it serves both answers.
- `src/cli/tsconfig.render.ts` gives the spec's lines through `columns` and `counted`. Passing: `✓ <config>: at the strictest for TypeScript <v> (<n> exception(s), <d> debt)`. Failing: `✗ looser than the strictest for TypeScript <v>`, with rows `<config>  <option>  <value|unset>  strictest: <value>`, and ` (declarations are emitted)` after `isolatedDeclarations`'s; then `✗ no longer needed — run `holdline tsconfig prune`` with rows `<config>  <option>`; then `✗ without a reason` with the same rows. All rows share one set of columns. When `newestSet` is present, the version reads `TypeScript <v> (the set of TypeScript <newestSet>, the newest holdline ships)`. A refusal's sentence goes to stderr through `notes`, and its stdout is empty. `src/cli/tsconfig.composition.ts` wires the adapters for the working directory. It builds `check`'s inputs from the call's flags and joins `configFile` and `jsonc` into the `namedConfig` port. Register the group after `oxlint` in `src/cli/main.ts`, and update its header comment.
- Run `pnpm gen:usage-spec`, then `pnpm gen:reference`, and commit both outputs. Never edit `holdline.usage.kdl` or `docs/cli/reference.md` by hand. In `docs/formats.md`, add the three formats to the table: `tsconfig-baseline` (written, 0.1.0, the compiler options a project keeps looser, a baseline with its `$comment`), `tsconfig-answer` (written, 0.1.0, what `holdline tsconfig` answers under `--json`) and `tsconfig-resolved` (read, tsc 7.0.2, what `tsc --showConfig` prints, piped into `holdline tsconfig`). Say there that holdline's formats now come from Oxlint's and TypeScript's commands. In `docs/briefs/npm-release.md`, settled point 4: name `jsonc-parser` among the runtime dependencies, with its reason (the JSON-with-comments editor `holdline tsconfig init` writes a configuration with, keeping its comments and layout; Microsoft's, with no dependency of its own).
- Tests, each beside its code; helpers go in `testing/` folders, and every export of a helper must be used. `src/cli/testing/tsconfigProject.ts` writes a fixture project in a temporary folder (from `src/adapters/testing/fixtureRepository.ts`): the configurations' texts, a fake `node_modules/typescript/package.json` holding a given version (or none), and a baseline. It also builds a resolved configuration's JSON from a compilerOptions record. `src/cli/tsconfigCheck.test.ts` runs `runHoldline(["tsconfig", "check", …])` for the acceptance criteria this phase serves. `src/cli/tsconfigRealTsc.test.ts` spawns `node_modules/.bin/tsc` (resolved from the repository as `oxlintRealOxlint.test.ts` resolves oxlint, an argument list and no shell) on fixture folders. It checks three things: each recording equals the installed tsc's `--showConfig` output, parsed as JSON; `tsc --noEmit -p` on a project with empty `compilerOptions` agrees with the defaults table at 7.0.2 for `strict` (a parameter without a type) and `noUncheckedSideEffectImports` (`import "./missing.css";`); and `weakenedBeneath` piped from the real tsc fails under `tsconfig.test.json` only. Any randomised test runs on a fixed seed.
- Guardrails: no `as`, `!`, `any`, `oxlint-disable` or `@ts-*` comment, no overload looser than its signature, no `new RegExp` built from a variable, no `process.env`. Every parameter you write is readonly. Keep each file under Oxlint's `max-lines` and each non-test function under `max-lines-per-function`, and split a module rather than loosen anything. Change no protected path.

### Planned files to create

- `src/core/baseline/inputs.reader.ts`
- `src/core/baseline/words.logic.ts`
- `src/contracts/tsconfigBaseline.ts`
- `src/contracts/tsconfigResolved.ts`
- `src/contracts/tsconfigAnswer.ts`
- `src/contracts/tsconfigFormats.test.ts`
- `src/contracts/testing/tsconfigProjects.ts`
- `src/contracts/testing/tsconfigResolved/7.0.2/holdlineOwn.json`
- `src/contracts/testing/tsconfigResolved/7.0.2/strictest.json`
- `src/contracts/testing/tsconfigResolved/7.0.2/weakenedBeneath.json`
- `json/tsconfig-baseline.schema.json`
- `json/tsconfig-resolved.schema.json`
- `json/tsconfig-answer.schema.json`
- `src/core/tsconfig/index.ts`
- `src/core/tsconfig/strictest.logic.ts`
- `src/core/tsconfig/strictest.logic.test.ts`
- `src/core/tsconfig/effective.logic.ts`
- `src/core/tsconfig/effective.logic.test.ts`
- `src/core/tsconfig/resolved.logic.ts`
- `src/core/tsconfig/resolved.logic.test.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/core/tsconfig/answer.logic.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/config.reader.test.ts`
- `src/core/tsconfig/check.query.ts`
- `src/core/tsconfig/check.query.test.ts`
- `src/adapters/engines/jsonc.ts`
- `src/adapters/engines/jsonc.test.ts`
- `src/adapters/system/configFile.ts`
- `src/adapters/system/installedTypescript.ts`
- `src/adapters/system/installedTypescript.test.ts`
- `src/cli/lines.contract.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfigCheck.test.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `src/cli/testing/tsconfigProject.ts`

### Planned files to edit

- `src/core/baseline/index.ts`
- `src/core/baseline/entries.logic.ts`
- `src/core/baseline/compare.logic.ts`
- `src/core/oxlint/index.ts`
- `src/core/oxlint/answer.logic.ts`
- `src/core/oxlint/code.reader.ts`
- `src/core/oxlint/baseline.reader.ts`
- `src/core/oxlint/found.logic.ts`
- `src/adapters/system/stdin.ts`
- `src/adapters/system/git.ts`
- `src/adapters/system/git.test.ts`
- `src/adapters/system/baselineFile.ts`
- `src/contracts/holdline.ts`
- `src/contracts/door.test.ts`
- `src/contracts/oxlintFormats.test.ts`
- `src/cli/oxlint.composition.ts`
- `src/cli/oxlint.render.ts`
- `src/cli/verdicts.contract.ts`
- `src/cli/main.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`
- `docs/formats.md`
- `docs/briefs/npm-release.md`

### Optional files that may be edited

- `src/core/oxlint/check.query.ts`
- `src/core/oxlint/init.command.ts`
- `src/core/oxlint/prune.command.ts`
- `src/core/oxlint/report.logic.ts`
- `src/core/oxlint/directives.logic.ts`
- `src/core/oxlint/check.query.test.ts`
- `src/core/oxlint/init.command.test.ts`
- `src/core/oxlint/prune.command.test.ts`
- `src/core/oxlint/report.logic.test.ts`
- `src/core/oxlint/phaxInit.test.ts`
- `src/core/oxlint/phaxCompare.test.ts`
- `src/core/baseline/entries.logic.test.ts`
- `src/core/baseline/compare.logic.test.ts`
- `src/cli/oxlint.command.ts`
- `src/cli/oxlint.render.test.ts`
- `src/cli/verdicts.contract.test.ts`
- `src/cli/main.test.ts`
- `src/cli/usage.command.test.ts`
- `src/cli/testing/runHoldline.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `src/contracts/jsonSchemas.test.ts`
- `src/contracts/holdline.test.ts`
- `src/contracts/checkAnswer.ts`
- `src/contracts/jsonSchema.ts`
- `src/contracts/index.ts`

### Boundary contracts

cli command → core use case: `tsconfig.command.ts` calls `check(inputs)` from `src/core/tsconfig/index.ts` and gets `{ answer, writes }`. `answer` is a `tsconfig-answer` body, and `writes` is the files to write in order (empty for `check`). The command writes them through the composition's `writeFile(file, text)`, then succeeds with the stamped answer. Core → ports: the use case asks `stdin()`, `namedConfig(project)`, `installedTypescript()` and `baselineText()`, each an `Effect`, only when its refusal order reaches it, so the small tests pass plain functions. Adapters → core: adapters import port types from the core facades only (`Stdin` and `BaselineAtBase` from `src/core/baseline/index.ts`, `NamedConfig` and `InstalledTypescript` from `src/core/tsconfig/index.ts`), never a `.logic.ts`. Contracts → everyone: `holdline.parse["tsconfig-resolved"]`, `holdline.parse["tsconfig-baseline"]` and `holdline.write(...)` are the only way the core reads and writes these documents.

### Test strategy

- each option of the strictest set is asked from the release its row names, isolatedDeclarations only where declarations are emitted, and a release above 7.0 gets 7.0's set, named as newestSet — small · table · the spec's §6 table, one row per option and release · in-phase · ac-versions
- an unset strict-family member takes strict's effective value and any other unset option TypeScript's default, so strict: true covers its family unless a member is set false — small · table · the effective-value rule of the spec's §4 over every set and unset case · in-phase · ac-strict-family
- isolatedDeclarations is looser where declaration or composite is true and never asked where neither is — small · example · the expected looser lists of three resolved configurations · in-phase · ac-library
- check on fake ports answers 0 exceptions, names TypeScript 7.0.2 and writes nothing for a configuration at its strictest — small · example · the expected tsconfig-answer body and an empty writes list · in-phase · ac-strictest-passes
- an entry with a written reason accepts its looser option, counted as 1 exception and 0 debt — small · example · the expected answer body · in-phase · ac-exception-accepted
- an entry whose option is no longer looser, or is not asked at TypeScript 5.7.3, is stale and its message names holdline tsconfig prune — small · example · the expected stale list and rendered heading · in-phase · ac-stale
- an entry whose reason is only whitespace fails as without a reason — small · example · the expected unreasoned list · in-phase · ac-unreasoned
- the refusals come in the preamble's order, the first broken input deciding, and none writes — small · table · one expected refusal reason per combination of broken inputs · in-phase
- any JSON or text on stdin is answered with a resolved configuration or a typed refusal, never a crash — small · fuzz · resolved.logic's refusal union, on a fixed seed · in-phase
- holdline's own tsconfig.json of 3 December 2026, as tsc 7.0.2 resolves it, is looser on exactly erasableSyntaxOnly, isolatedDeclarations and skipLibCheck — medium · example · the recorded tsc 7.0.2 output and the three expected rows · in-phase · ac-holdline-own
- a configuration extending the strictest one with noUnusedLocals: false fails under its own name while the one it extends passes — medium · smoke · exit codes and rows of holdline run on the installed tsc's output · in-phase · ac-weakened-beneath
- a looser option, a stale entry and an unreasoned entry fail one check with and without --json, and the document's first key is $schema — medium · smoke · exit code 1 and the parsed document's keys and lists · in-phase · ac-all-in-one
- --typescript 5.7.3 passes, 9.0.0 names erasableSyntaxOnly and the newest set, an installed 7.0.2 is found, and none installed exits 2 naming --typescript — medium · smoke · exit codes and the answers' text · in-phase · ac-versions
- empty stdin, {oops, an Oxlint report, tsc's error text and a terminal each make check exit 2 with their reason and leave every file's bytes unchanged — medium · smoke · exit code, refusal reason, and the files' bytes before and after · in-phase · ac-no-input
- a resolved configuration whose strict is "yes", or with no compilerOptions, exits 2 naming the path and tsc 7.0.2 — medium · smoke · exit code and a refusal naming compilerOptions.strict or compilerOptions and the accepted versions · in-phase · ac-moved-field
- tsconfig.json's pipe named as tsconfig.test.json, a missing --project and a named file that is not JSON with comments each make check exit 2 and write nothing — medium · smoke · exit code, the option, values and file named, and the files' bytes · in-phase · ac-wrong-pipe
- a configuration the baseline does not list, and a missing baseline, make check exit 2 naming the configuration and holdline tsconfig init — medium · smoke · exit code and the refusal text · in-phase · ac-unlisted
- a baseline stamped by holdline 0.5.0, one whose first option is a number and one with a repeated entry make check exit 2 naming newer-release, invalid at entries[0].option, or the repeated entry — medium · smoke · exit code and the refusal text · in-phase · ac-baseline-unreadable
- the door lists tsconfig-baseline and tsconfig-answer as written and tsconfig-resolved as read, and resolves each one's JSON Schema by name to a shipped file — medium · smoke · the formats list and the resolved files in a fresh Node process · in-phase · ac-formats
- a tsconfig-baseline written by holdline starts with $schema then $comment and is read back by parseDocument at stamp 0.1.0 — small · property · parseDocument(write(value)) equals value, on a fixed seed · in-phase · ac-formats
- every recorded tsc 7.0.2 output equals what the installed tsc prints for its fixture project — medium · contract · the installed tsc's --showConfig output, parsed as JSON · in-phase
- the defaults the table gives TypeScript 7.0.2 for strict and noUncheckedSideEffectImports are the ones the installed tsc applies — medium · contract · the installed tsc's diagnostics on a project with empty compilerOptions · in-phase
- the JSONC reader answers compilerOptions of text with comments and trailing commas, and refuses broken text naming its first error — small · example · expected options or refusal message · in-phase
- the installed typescript version is found in the working folder or the nearest folder above it, and its absence or a malformed version is answered as such — medium · example · temporary folders holding a package at each level · in-phase
- the Oxlint commands answer exactly as before the shared moves — medium · smoke · the existing Oxlint tests, changed only in their imports · in-phase

### Implementation order

1. Shared moves (baseline ports, words, the reason predicate, columns) and the adapters taking a file name, with the Oxlint tests green.
2. Formats and their JSON Schemas, then the recordings through the real-tsc agreement test.
3. The strictest set and its defaults, effective values, the resolved reader, the baseline logic, the answer.
4. The shared read (config.reader.ts) and the check use case, against fake ports.
5. The adapters: jsonc, configFile, installedTypescript.
6. The command, render, composition and main.ts; generated usage spec and reference.
7. The command-line tests, docs/formats.md and the npm-release brief.

### Excluded scope

- `holdline tsconfig init`, its JSONC editing and the `written` key (phase-02).
- `holdline tsconfig prune`, `--base`, the `pruned` key and `base-unresolved` (phase-03).
- `docs/tsconfig.md` (phase-03).
- Any change to holdline's own `tsconfig*.json` or any other protected path.
- Options outside the strictest set, and comparing against the git base (spec non-goals).

### Verification

In a temporary project holding holdline's own `tsconfig.json` and a baseline listing it with no entry, `holdline tsconfig check` on the recorded tsc 7.0.2 output exits 1, naming exactly `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck`. The real-tsc test proves that the recordings match the installed tsc. Each refusal of the spec's ac-no-input, ac-moved-field, ac-wrong-pipe, ac-unlisted and ac-baseline-unreadable exits 2 and leaves the project's files byte for byte. The Oxlint command tests pass with only their imports changed.

### Expected handoff content

The exact paths and exported names the later phases use: `src/core/tsconfig/index.ts`'s exports (`check`, `CheckInputs`, `NamedConfig`, `InstalledTypescript`, `Decision`, `BASELINE_FILE`, and whatever else it exports), `readConfig`'s signature and result, the baseline helpers in `src/core/tsconfig/baseline.logic.ts`, the `tsconfig-answer` body as written, `src/adapters/engines/jsonc.ts`'s and `src/adapters/system/configFile.ts`'s functions, `baselineAt(ref, file, cwd)`, and `src/cli/testing/tsconfigProject.ts`'s helpers. Also record: the defaults table with what the installed tsc proved; whether tsc 7.0.2's `--showConfig` prints implied or default values (for example, family members when only `strict` is set); the recordings' paths; the import form used for `jsonc-parser`; and whether 7.0.2's `strict` default is true (which decides phase-02's `--typescript 5.9.3` case). List every file created or edited beyond the planned lists, and every change made to code the plan did not name, each with its reason.

### Commit subject

`feat(tsconfig): holdline tsconfig check, with its formats and the shared baseline ports`

### Commit body

`tsc --showConfig -p <config> | holdline tsconfig check` holds the resolved compiler options against the strictest set of the running TypeScript, read from `--typescript` or the installed package, and against `tsconfig-baseline.json`. Every looser option without an entry, every entry no longer needed and every entry without a reason fails in one answer. A configuration holdline cannot trust is refused with 2, as is a pipe of another file than `--project` names, a missing version or an unlisted configuration, and nothing is written.

This adds the formats `tsconfig-baseline`, `tsconfig-answer` and `tsconfig-resolved` (tsc 7.0.2, recorded), with their JSON Schemas behind `holdline/schemas`. It moves the port types, `counted` and the empty-reason rule into the shared baseline module. The baseline adapters now take the file they read, and `jsonc-parser` reads the named configuration.

---

## phase-02 — holdline tsconfig init writes the absent options and the debt {#phase-02-tsconfig-init}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Editing JSON with comments while keeping every other byte is new to holdline. It has edge cases (trailing commas, a comment after the last property, a missing `compilerOptions`, indentation) that the configured gates check only through the tests the phase writes. The extra effort goes to getting that insertion right; the use case itself repeats phase-01's shape.

A project adopting holdline pipes each configuration into `holdline tsconfig init [--project <config>]` once. The options the configuration lacks are added at their strictest, its comments and layout kept byte for byte. The configuration is listed in `tsconfig-baseline.json`, with one `debt` entry per option it sets looser. A configuration already listed is refused, naming `holdline tsconfig prune`.

### Detailed instructions

- Read phase-01's handoff first. It names the module paths, `readConfig`, the baseline helpers, the `tsconfig-answer` body, the jsonc and configFile adapters, and whether TypeScript 7.0.2's `strict` default is true.
- `src/contracts/tsconfigAnswer.ts`: add the optional key `written`: `{ file: string, added: Array<string>, entries: Count, debt: Count }`. `file` is the baseline written, `added` the options added to the configuration in the order written, and `entries` and `debt` count over the initialised configuration's entries. Add the refusal reason `already-listed`. Run `pnpm gen:json-schemas`.
- `src/adapters/engines/jsonc.ts`: add a function from a configuration's text and an ordered list of `{ option, value: boolean }` to the new text. It inserts each option as a property of `compilerOptions` with `jsonc-parser`'s `modify` and `applyEdits`, after the last property, in the order given. The formatting options are detected from the text: `insertSpaces` and `tabSize` from the indentation of `compilerOptions`' properties (or of the root's when it has none), and `eol` from the file's first line ending. It creates `compilerOptions` when the root has none. The text outside the inserted properties stays byte for byte: the original text must be a subsequence of the result, and a trailing comma the file had stays after the last property. If `modify`'s formatting rewrites a neighbouring line, compute the insertion edits yourself from `parseTree` instead.
- `src/core/tsconfig/init.command.ts`: the `init` use case. Its inputs are `check`'s, minus `baselineText`, plus `baselineText` read the same way, `configText()` (the named file's text, already known to exist after `readConfig`) and `addOptions(text, additions)` (the engine function, as a port). Order: `readConfig`, then the baseline refusals that apply (unreadable, duplicates), then `already-listed` when the baseline lists the configuration (message: `tsconfig-baseline.json already holds <config>; \`init\` runs once per configuration. Run \`holdline tsconfig prune\` to lower it.`). Then decide. Additions (§5.18): every option of the set for this version and for declarations that the resolved configuration does not set and whose effective value is looser, in the table's order. When the resolved configuration sets no `strict` and any family member is among them, `strict: true` replaces the family's members. Entries (§5.19): one `debt` entry for every option of the set that the resolved configuration sets to a looser value; a family member counts as set when `strict` is set (so `strict: false` gives one entry per family member the running TypeScript knows). The baseline written lists the configuration among the existing ones (ordered) and adds its entries beside every other configuration's, unchanged (§5.21), through `holdline.write("tsconfig-baseline", …)`. `writes` holds the configuration's new text first (only when something was added), then the baseline. The answer's `ok` is true, and its `looser`, `stale` and `unreasoned` are empty.
- Export `init` and its inputs from `src/core/tsconfig/index.ts`. Add to `src/core/tsconfig/baseline.logic.ts` what `init` needs (adding a configuration and its entries, ordered), with tests.
- Command line: add `init` to the `tsconfig` group, with the summary "Add the missing options to a configuration and list it in tsconfig-baseline.json, once", a help text stating its exits, the example `tsc --showConfig -p tsconfig.json | holdline tsconfig init` and the same two flags as `check`. Wire it in `src/cli/tsconfig.composition.ts`, writing each of `writes` in order through `configFile`'s and `baselineFile`'s writers. Its lines in `src/cli/tsconfig.render.ts`: `✓ <config>: added <option>, <option> (TypeScript <v>)`, or `✓ <config>: nothing to add (TypeScript <v>)`. Then `✓ wrote tsconfig-baseline.json: <config> with <n> exception(s), each with the reason \`debt\`` and one indented row per entry's option. Then, when something was added, `  Run \`tsc\` and fix what the added options reveal.`. Run `pnpm gen:usage-spec`, then `pnpm gen:reference`.
- Tests: `src/core/tsconfig/init.command.test.ts` on fake ports, and `src/adapters/engines/jsonc.test.ts` extended (including a property test on a fixed seed: an object with comments, trailing commas and indentation drawn from a small generator written by hand, plus additions; the original is a subsequence of the result, and the result parses to the original options and the added ones). Also `src/cli/tsconfigInit.test.ts` through `runHoldline`, and `src/cli/tsconfigRealTsc.test.ts` extended with init on the spec's commented `tsconfig.json`, then the installed tsc's `--showConfig` of the result piped into `check`, which exits 0. If 7.0.2's `strict` default is true, run ac-init-strict's first case (no `strict`, no family member) with `--typescript 5.9.3`, say why in the test's name, and run its second case with both releases. Read the baseline `init` writes with `holdline.parseDocument` in a test, expecting format `tsconfig-baseline` and stamp `0.1.0`.
- Guardrails as in every phase: no `as`, `!`, `any`, `oxlint-disable`, `@ts-*`, `process.env` or `new RegExp` from a variable; readonly parameters; split a module rather than loosen a rule; no protected path changed. No test writes a `tsconfig.json` or `tsconfig-baseline.json` inside the repository.

### Planned files to create

- `src/core/tsconfig/init.command.ts`
- `src/core/tsconfig/init.command.test.ts`
- `src/cli/tsconfigInit.test.ts`

### Planned files to edit

- `src/contracts/tsconfigAnswer.ts`
- `json/tsconfig-answer.schema.json`
- `src/core/tsconfig/index.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/adapters/engines/jsonc.ts`
- `src/adapters/engines/jsonc.test.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/answer.logic.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/core/tsconfig/effective.logic.ts`
- `src/core/tsconfig/strictest.logic.ts`
- `src/adapters/system/configFile.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/verdicts.contract.ts`
- `src/contracts/tsconfigFormats.test.ts`

### Boundary contracts

cli command → core use case: `init(inputs)` from `src/core/tsconfig/index.ts` returns `{ answer, writes }`, where `writes` lists `{ file, text }` in the order to write (the configuration, then `tsconfig-baseline.json`). The command writes them in that order before succeeding. Core → engine port: the use case needs a pure edit from a configuration's text and an ordered list of `{ option, value }` to the new text. The composition provides it from `src/adapters/engines/jsonc.ts`, and the small tests pass a plain function. The core never sees `jsonc-parser`.

### Test strategy

- init adds every absent looser option in the table's order, strict instead of its family when no strict is set, and records each option set looser as debt, a family member counting as set when strict is — small · table · the expected additions and entries per case of the spec's §5.18 and §5.19 · in-phase · ac-init-strict
- the editor keeps every byte outside the added options: the original is a subsequence of the result, which parses to the original options plus the added ones — small · property · a subsequence check and the parsed options, on a fixed seed · in-phase · ac-init-writes
- init on a commented configuration with a trailing comma, strict, skipLibCheck: true and declaration: true adds the set's other options, writes the stamped baseline with skipLibCheck as debt, and check then exits 0 on the installed tsc's output — medium · smoke · the written files' text, the original lines in order, and check's exit code · in-phase · ac-init-writes
- init without strict writes strict: true and no family member by name; init with strict: false keeps it and writes one debt entry per family member the running TypeScript knows — medium · smoke · the configuration's text and the baseline's entries · in-phase · ac-init-strict
- init for tsconfig.test.json lists it with its noUnusedParameters debt and keeps tsconfig.json's entry, and init again on tsconfig.json exits 2 naming holdline tsconfig prune with both files' bytes unchanged — medium · smoke · the baseline's value and both files' bytes before and after · in-phase · ac-init-second
- init refuses empty stdin, {oops, an Oxlint report, tsc's error text and a terminal with exit 2, writing neither file — medium · smoke · exit code, refusal reason and the files' bytes · in-phase · ac-no-input
- init with tsconfig.json's pipe named as tsconfig.test.json, a missing --project or a named file that is not JSON with comments exits 2 and writes nothing — medium · smoke · exit code, the names in the refusal and the files' bytes · in-phase · ac-wrong-pipe
- the baseline init writes is read by parseDocument as tsconfig-baseline at stamp 0.1.0 — medium · example · parseDocument's result on the written file · in-phase · ac-formats

### Implementation order

1. The `written` key and `already-listed` in the answer format; JSON Schemas regenerated.
2. The JSONC insertion in the engine adapter, with its tests.
3. The baseline helpers and the `init` use case, against fake ports.
4. The command, render and composition; usage spec and reference regenerated.
5. The command-line and real-tsc tests.

### Excluded scope

- `holdline tsconfig prune` and `docs/tsconfig.md` (phase-03).
- Writing an option into a file other than the one `--project` names, such as the one it extends (spec non-goal).
- An `accept` command, or any way to add an entry to a listed configuration (spec non-goal).
- Changing `check`'s behaviour beyond what sharing code with `init` requires.

### Verification

In a temporary project without a baseline, holding the spec's `tsconfig.json` (a comment, a trailing comma, `strict`, `skipLibCheck: true` and `declaration: true`), `init` on the installed tsc's output exits 0. Every original line is still there, in order, and the stamped baseline lists `tsconfig.json` with the one `debt` entry `skipLibCheck`. `check` on the installed tsc's output of the edited file then exits 0. A second `init` exits 2, and both files keep their bytes.

### Expected handoff content

The exports `init` and `InitInputs`, the engine function's name and signature, the `written` key as written, and the baseline helpers added. Say how the insertion behaves around a trailing comma, a last property followed by a comment, and a configuration with no `compilerOptions`. Say whether ac-init-strict's first case runs with `--typescript 5.9.3`, and why. List every file created or edited beyond the planned lists, and every change made to code the plan did not name, each with its reason.

### Commit subject

`feat(tsconfig): holdline tsconfig init writes the absent options and the debt`

### Commit body

`tsc --showConfig -p <config> | holdline tsconfig init` adds to the named configuration every option of the strictest set that it does not set and that is looser, writing `strict: true` instead of its family when no `strict` is set. It keeps every other byte, comments and trailing commas included. It lists the configuration in `tsconfig-baseline.json`, with one `debt` entry per option the configuration sets looser, beside the other configurations' entries. A configuration already listed is refused with 2, naming `holdline tsconfig prune`. The insertion goes through `jsonc-parser`'s `modify` in the engines adapter.

---

## phase-03 — holdline tsconfig prune from a base, and the tsconfig docs page {#phase-03-tsconfig-prune}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

After turning an option back on, a project pipes the configuration into `holdline tsconfig prune [--base <ref>]`. The exception no longer needed is dropped from the baseline committed at the base, capped by `HEAD`'s, the file is overwritten, and prune exits 0. `docs/tsconfig.md` tells a maintainer and their agent how to initialise, check, accept an exception and prune.

### Detailed instructions

- Read the handoffs of phase-01 and phase-02 first, for the module paths, `readConfig`, the baseline helpers, `baselineAt(ref, file, cwd)` and the answer's keys.
- `src/contracts/tsconfigAnswer.ts`: add the optional key `pruned`: `{ base: string, dropped: Array<{ option: string, reason: string }> }`, and the refusal reason `base-unresolved`. Run `pnpm gen:json-schemas`.
- `src/core/tsconfig/prune.command.ts`: the `prune` use case. Its inputs are `check`'s minus `baselineText`, plus `base` and `baselineAtBase()` and `baselineAtHead()` (each a `BaselineAtBase` from the shared baseline module). Order: `readConfig`. Then the base: `base-unresolved` when it names no commit, `no-baseline` when it holds none (naming `holdline tsconfig init` and committing it), then the base's baseline refusals (unreadable, duplicates, named `tsconfig-baseline.json at \`<base>\``). Then the same for `HEAD`: no baseline at `HEAD` refuses, since `HEAD` caps the result. Then `not-listed` when the base or `HEAD` does not list the checked configuration. Then decide, as the preamble settles. Configurations: the base's that `HEAD` also lists. Entries: the base's whose configuration and option `HEAD` also has, with the base's reasons, minus the checked configuration's stale entries (stale as `check` judges it). Nothing is added. `writes` holds the baseline written through `holdline.write`. The answer has `pruned: { base, dropped }` (the checked configuration's dropped entries, by option) and `baseline` (the base's size for the checked configuration). Its `looser`, `stale` and `unreasoned` are empty, and `ok` is true (§5.25). The working copy of the file is never read.
- Add to `src/core/tsconfig/baseline.logic.ts` the intersection with `HEAD`'s entries and configurations and the dropping of stale entries, with tests. Export `prune` and its inputs from `src/core/tsconfig/index.ts`.
- Command line: add `prune` to the `tsconfig` group with the summary "Rewrite tsconfig-baseline.json from the base's, without the exceptions no longer needed", a help text stating its exits and that the working copy is never read, the example `tsc --showConfig -p tsconfig.json | holdline tsconfig prune`, and the flags `--project`, `--typescript` and `--base <ref>` (default `HEAD`, described as the commit whose committed tsconfig-baseline.json is pruned, `HEAD`'s still capping the result). In `src/cli/tsconfig.composition.ts`, wire `baselineAt(base, BASELINE_FILE)` and `baselineAt("HEAD", BASELINE_FILE)`. Its lines in `src/cli/tsconfig.render.ts`: `✓ pruned tsconfig-baseline.json from <base>: <config>, <n> dropped`, then one row per dropped entry, `<config>  <option>`. Run `pnpm gen:usage-spec`, then `pnpm gen:reference`.
- Tests: `src/core/tsconfig/prune.command.test.ts` on fake ports. `src/cli/tsconfigPrune.test.ts` through `runHoldline` in fixture repositories with commits (`src/adapters/testing/fixtureRepository.ts`). It covers the spec's ac-prune (two configurations, `skipLibCheck` dropped, `isolatedDeclarations` and `tsconfig.test.json`'s entry kept, then `check` naming `erasableSyntaxOnly` only) and ac-prune-base (an uncommitted entry erased; `--base main` lacking an entry `HEAD` has). It also covers prune's refusals for ac-no-input, ac-wrong-pipe, ac-unlisted (a baseline listing only `tsconfig.json`, then `--project tsconfig.build.json`) and ac-baseline-unreadable, each leaving every file's bytes. Extend `src/cli/tsconfigRealTsc.test.ts` with the chain on the installed tsc: init, commit, turn an option on, prune, then check exits 0.
- `docs/tsconfig.md`, in the voice of `docs/oxlint.md`, for the reader §11 names: a maintainer holding a TypeScript project's compiler options to the strictest, and the agent working in it. It covers the strictest set as a table (option, strictest value, the TypeScript release it is asked from, why it is in the set and which of the four sources asks for it), and the running TypeScript (`--typescript`, the installed package, the newest set). It covers how to initialise each configuration with §11's example, and how to check in CI, one line per configuration: a configuration never piped is never checked, and one weakened beneath shows under its own name. It covers what each failure means and what to do, how the maintainer accepts an exception by hand with its reason (the entry's keys), prune from `HEAD` and `--base`, the exit codes with every refusal, `--json` with an example answer, and what holdline does not do (§7's non-goals that touch the reader). Link `formats.md` and `cli/reference.md`, and link `tsconfig.md` from `docs/formats.md`'s rows for the new formats if that table links pages.
- Guardrails as in every phase: no `as`, `!`, `any`, `oxlint-disable`, `@ts-*`, `process.env` or `new RegExp` from a variable; readonly parameters; split a module rather than loosen a rule; no protected path changed; every fixture repository in a temporary folder.

### Planned files to create

- `src/core/tsconfig/prune.command.ts`
- `src/core/tsconfig/prune.command.test.ts`
- `src/cli/tsconfigPrune.test.ts`
- `docs/tsconfig.md`

### Planned files to edit

- `src/contracts/tsconfigAnswer.ts`
- `json/tsconfig-answer.schema.json`
- `src/core/tsconfig/index.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/core/tsconfig/baseline.logic.test.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/tsconfig.render.test.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfigRealTsc.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/answer.logic.ts`
- `src/core/tsconfig/config.reader.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/adapters/testing/fixtureRepository.ts`
- `docs/formats.md`

### Boundary contracts

cli command → core use case: `prune(inputs)` from `src/core/tsconfig/index.ts` returns `{ answer, writes }` with the one baseline write. The command writes it and exits 0. Core → git port: the use case asks `baselineAtBase()` and `baselineAtHead()` for a `BaselineAtBase` (`text`, `missing` or `unresolved`), exported by `src/core/baseline/index.ts`. The composition provides both from `baselineAt(ref, BASELINE_FILE)` in `src/adapters/system/git.ts`, so the use case never names git.

### Test strategy

- prune drops the checked configuration's stale entries, keeps every other entry with its base reason and every listed configuration, adds none, and keeps only what HEAD also has — small · table · the expected configurations and entries for each case of base, HEAD and resolved configuration · in-phase · ac-prune
- prune from HEAD drops skipLibCheck only, exits 0 reporting nothing looser, and check then exits 1 naming erasableSyntaxOnly only — medium · smoke · exit codes, the written baseline and check's rows · in-phase · ac-prune
- prune erases an entry added by hand and not committed, and --base main writes HEAD's entries without the one main lacks and none HEAD lacks — medium · smoke · the written baseline against HEAD's and main's committed ones · in-phase · ac-prune-base
- prune refuses empty stdin, {oops, an Oxlint report, tsc's error text and a terminal with exit 2, writing nothing — medium · smoke · exit code, refusal reason and the baseline's bytes · in-phase · ac-no-input
- prune with tsconfig.json's pipe named as tsconfig.test.json, a missing --project or a named file that is not JSON with comments exits 2 and writes nothing — medium · smoke · exit code, the names in the refusal and the files' bytes · in-phase · ac-wrong-pipe
- prune for a configuration the committed baseline does not list exits 2 naming it and holdline tsconfig init, writing nothing — medium · smoke · exit code, the refusal text and the baseline's bytes · in-phase · ac-unlisted
- prune on a committed baseline stamped by holdline 0.5.0, one whose first option is a number and one with a repeated entry exits 2 naming newer-release, invalid at entries[0].option, or the repeated entry — medium · smoke · exit code and the refusal text · in-phase · ac-baseline-unreadable
- init, then prune after an option is turned on, then check, chained on the installed tsc's output, leave the project passing with the entry gone — medium · smoke · exit codes and the baseline's entries at each step · in-phase

### Implementation order

1. The `pruned` key and `base-unresolved` in the answer format; JSON Schemas regenerated.
2. The baseline intersection and stale dropping, then the `prune` use case, against fake ports.
3. The command, render and composition; usage spec and reference regenerated.
4. The command-line and real-tsc tests.
5. `docs/tsconfig.md`.

### Excluded scope

- Comparing the configuration or the baseline with the git base in `check` (`shrink-against-base`, spec q-base).
- Any change to `holdline oxlint prune` or to `docs/oxlint.md`.
- Ticking `ROADMAP.md`: the maintainer does it once the run has merged.

### Verification

In a fixture repository whose committed baseline lists `tsconfig.json` and `tsconfig.test.json`, with `skipLibCheck` turned back on in `tsconfig.json`, `prune` exits 0 and writes the baseline without `skipLibCheck`, keeping the two other entries and both configurations with their reasons. `check` then exits 1 naming `erasableSyntaxOnly` only. `prune --base main` never writes an entry that `HEAD` lacks. `docs/tsconfig.md` shows §11's example, each command's output, and every exit code.

### Expected handoff content

The exports `prune` and `PruneInputs`, the `pruned` key as written, and the baseline helpers added. Say where `docs/tsconfig.md` departs from the spec's indicative text, and which defaults or releases in its table differ from the spec's §6 column, and why. List every file created or edited beyond the planned lists, and every change made to code the plan did not name, each with its reason.

### Commit subject

`feat(tsconfig): holdline tsconfig prune from a base, and docs/tsconfig.md`

### Commit body

`tsc --showConfig -p <config> | holdline tsconfig prune [--base <ref>]` reads the `tsconfig-baseline.json` committed at the base (`HEAD` by default), keeps only what the one committed at `HEAD` also holds, and drops the checked configuration's exceptions that are no longer needed. It keeps every other entry with its reason, adds none, overwrites the file and exits 0. The working copy is never read, so an entry added since is erased.

`docs/tsconfig.md` explains the strictest set and where each option comes from, how to initialise and check each configuration, how to accept an exception and how to prune it.
