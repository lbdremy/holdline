---
status: Completed
source-spec: docs/specs/2612141305-tsconfig-erasable-and-lib-check.md
completes-spec: true
approved:
  date: 2026-12-17
  baseline: 6c7415c
---
# tsconfig erasable and lib check

Pay off two of holdline's three compiler-option debts. Turn on `erasableSyntaxOnly` and set `skipLibCheck: false` in `tsconfig.json`; `tsconfig.test.json` extends it and sets neither, so it inherits both. Fix in the code what each option reveals, in the same phase that turns it on, so the `standard` gate stays green at every phase.

holdline 0.3.0 gives each configuration its own baseline (holdline#59):
- `tsconfig-baseline.json` belongs to `tsconfig.json`.
- `tsconfig.test-baseline.json` belongs to `tsconfig.test.json`.
- `tsconfig.site-baseline.json` belongs to `tsconfig.site.json`.
Each file holds a `config` and its `entries` of `{option, reason}`; there is no `configs` list any more. phax's prune-tsconfig before-gate step prunes the three configurations one after another, then formats the three files. After it runs, `tsconfig-baseline.json` and `tsconfig.test-baseline.json` each keep only `{ "option": "isolatedDeclarations", "reason": "debt" }`, and `tsconfig.site-baseline.json` keeps no entry.

Already on main and not planned again (holdline#55, ec1165b4f; holdline#59): `tsconfig.site.json` (DOM lib, no declarations, explicit `skipLibCheck: false` and `erasableSyntaxOnly: true`) and its baseline `tsconfig.site-baseline.json`, with no entry. The site's files have also left `tsconfig.test.json`. `pnpm typecheck`, `tsconfig:check`, `tsconfig:prune`, phax.json's prune step and gate, `guardrails.test.ts` and `wirings.test.ts` all already cover it. Leave `tsconfig.site.json` exactly as it is.

Protected paths lifted for this run (q-protected, maintainer-then-lift; holdline#56, #57): before the run, a maintainer commit lifts exactly `tsconfig.json` and `tsconfig.test.json`, from `protectedPaths` and from the prune-tsconfig step's `runsFrom` (now `["tsconfig.site.json"]`). The protection is restored after the merge.
- `tsconfig.json`: the run turns the two options on here.
- `tsconfig.test.json`: lifted as the spec decided, but this plan expects it unchanged, because it inherits both options from `tsconfig.json`. Editing it is a deviation to explain.

No other protected path may be edited: not `tsconfig.site.json`, any `*-baseline.json`, `guardrails.test.ts`, `wirings.test.ts`, `.oxlintrc.json`, `knip.json`, `vitest.config.ts`, `phax.json` or `.github/**`. No phase edits any `*-baseline.json` by hand: only phax's prune-tsconfig before-gate step (`pnpm tsconfig:prune`) writes `tsconfig-baseline.json` and `tsconfig.test-baseline.json`, and it leaves `tsconfig.site-baseline.json` with no entry. No phase adds a dependency, writes the git index, commits, pushes or tags.

The brief's measurements of 2026-12-14 are re-measured in each phase, not trusted. With `erasableSyntaxOnly` on, the only error expected is TS1294 on `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareEnum.ts`. With `skipLibCheck: false`, no error is expected now that the site's files have left `tsconfig.test.json`.

Execution caveat: two acceptance criteria can only be fully proved after the merge, from the main checkout.
- ac-site-builds: `pnpm site:build` is not a command granted to a phase.
- ac-tsconfig-check-green's exact output against the merged `origin/main`.
The phases prove everything else through the gate and the tests, and the maintainer runs these two after the merge.

## Gate profile

`standard`

## Required commands

- `pnpm gen:type-escapes-docs`

`pnpm gen:type-escapes-docs` is already in `security.agentCommands` of phax.json. The other commands the phases run (`pnpm typecheck`, `pnpm test`, the `tsc --showConfig` pipes) are steps of the `standard` gate profile. No change to the phax security configuration is needed.

## Technical arbitrations

- Two phases, one per option. Each turns its option on in `tsconfig.json` and fixes what that option reveals in the same commit, so every phase's gate is green. Loss accepted: tsconfig.json is edited in both phases.
- `tsconfig.test.json` is not edited: it extends `tsconfig.json` and sets neither option, so it inherits both at their strictest. Loss accepted: no explicit value in that file. The protection lift on it stays unused.
- The module-defined enum case (q-enum-sample, temp-file) is tested from a temporary file in `src/cli/typeEscapes.test.ts`, run with and without `--type-aware`. The same run holds a sibling `declare enum` control file, so an empty report on the enum cannot pass because Oxlint skipped the file. Loss accepted, as the spec decided: the rule page no longer shows a module-defined enum.
- The existing test that every sample is in `tsconfig.test.json`'s program is extended to assert that this program resolves `erasableSyntaxOnly` to true (phase-01) and `skipLibCheck` to false (phase-02). This makes ac-samples-in-a-checked-program a committed check. Loss accepted: the test reads one more `tsc --showConfig` output.
- ac-dom-global-refused is proved in phase-02 by a scratch file under src/ that reads `document.title`. `pnpm typecheck` must fail on it, and the file is deleted before the commit. Loss accepted: no committed regression test, because adding one would mean editing protected guardrail files. The guarantee rests on `tsconfig.test.json` and `tsconfig.json` keeping `lib` at ES2023.
- AGENTS.md's sentence on the compiler-option debt is updated in phase-02, once both options are paid off. ROADMAP.md is the maintainer's and is not touched.

---

## phase-01 — erasableSyntaxOnly on, with an erasable enum sample {#phase-01-erasable-syntax}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

holdline's own configurations admit only erasable syntax, as holdline asks of every project. The no-ambient-value rule page now pairs a declared enum with a form the strictest set accepts, and the suite still shows that a module-defined enum is not reported.

### Detailed instructions

- In `tsconfig.json`, change `"erasableSyntaxOnly": false` to `"erasableSyntaxOnly": true`. Change nothing else in that file: `skipLibCheck` stays `true` until phase-02. Do not edit `tsconfig.test.json` (it inherits the option) or `tsconfig.site.json` (it already sets the option to true).
- Re-measure: run `pnpm typecheck`. The only error expected is TS1294 on `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareEnum.ts`. If another error appears, fix it in the code. Never fix it with `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck`, `oxlint-disable`, `as`, `!` or `any`. Record it in the handoff.
- Rewrite `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareEnum.ts` as an erasable form of the enum: a frozen object and its union type. Keep a leading `//` comment block whose first line is the form's title, e.g. `// A frozen object and its union type.`, optionally followed by a second comment line saying it defines the values at run time. Then write the code: `export const Level = Object.freeze({ Low: "low", High: "high" });` and `export type Level = (typeof Level)[keyof typeof Level];`. If the repository's lint refuses a type and a value sharing the name `Level`, name the type `LevelValue` (`export type LevelValue = (typeof Level)[keyof typeof Level];`), as the previous run of this plan did. The file must stay free of the `enum` keyword, of triple backticks (the page generator refuses them) and of any construct the four type-escapes rules report. It must also pass the repository's own Oxlint lint, which checks the samples with every category except the four type-escapes rules. If a lint rule refuses this exact shape, adjust the naming or formatting, never the meaning (a frozen object plus its union type), and say so in the handoff.
- Leave `src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declareEnum.ts` and `noAmbientValue/expected.ts` unchanged: the passing sample keeps its path and its empty expectation, and the failing one stays reported at line 3.
- In `src/cli/typeEscapes.test.ts`, add a describe block next to `a declaration file of any extension TypeScript reads as one`, e.g. `describe("an enum the module defines", …)`. It follows the existing temporary-file pattern: `mkdtempSync` under `os.tmpdir()`, `writeFileSync`, `runPlugin`, and `rmSync` in `finally`.
- That block writes two files into one temporary directory. `enum.ts` holds `export enum Level {\n  Low = "low",\n  High = "high",\n}\n`, and `declared.ts`, the control, holds `export declare enum Level {\n  Low = "low",\n  High = "high",\n}\n`. It runs `runPlugin([enumFile, declaredFile], { typeAware })` once with `typeAware: false` and once with `typeAware: true` (e.g. `test.each([false, true])`). In each run it asserts two things: no diagnostic names the enum file, and the control file gets exactly `[["no-ambient-value", 1]]` (rule, line). Compare diagnostics to the temporary files through `runPlugin`'s `file` field, which `fromRoot` makes relative to the root (it will start with `../`). Normalise both sides the same way, e.g. `path.resolve(ROOT, diagnostic.file)` against the real path of the temporary file (`realpathSync`, since macOS's tmpdir is a symbolic link).
- If Oxlint's `--type-aware` run needs a TypeScript configuration to load a file outside the repository, write a minimal `tsconfig.json` into the same temporary directory, e.g. `{"compilerOptions":{"strict":true},"include":["*.ts"]}`. It is a scratch file, not a held configuration. The control assertion proves that both runs really read the files.
- Extend the existing test `each is in the program pnpm typecheck checks`, in `describe("the samples")`, so it also asserts that `tsconfig.test.json` resolves `erasableSyntaxOnly` to true. Run `tsc --showConfig -p tsconfig.test.json` the same way the test runs `--listFilesOnly` (`spawnSync`, `cwd: ROOT`, `encoding: "utf8"`). Decode its stdout with effect's `Schema` (`Schema.fromJsonString` of a struct whose `compilerOptions` holds `erasableSyntaxOnly: Schema.Boolean`), following the decoding style of `src/cli/testing/typeEscapes/samples.ts`. Use no `as`, no `!` and no `any`. Write the decoded options so phase-02 can add `skipLibCheck: false` to the same assertion with one more key; a small local helper, e.g. `resolvedOptions(project)`, is welcome.
- Optionally, add `["no-ambient-value", "a declared enum", "fails/declareEnum.ts"]` to the forms table `test.each` in the same file.
- Regenerate the rule pages with `pnpm gen:type-escapes-docs`; never edit `docs/type-escapes/*.md` by hand. Only `docs/type-escapes/no-ambient-value.md` should change: under `## A declared enum`, 'Written without the escape:' now shows the frozen object and its union type, with no `enum` keyword. If any other page changes, find out why before going on.
- Do not edit any `*-baseline.json` by hand. The prune-tsconfig before-gate step removes the now-stale `erasableSyntaxOnly` entry from `tsconfig-baseline.json` and from `tsconfig.test-baseline.json`. After the step, those two files should each hold the `isolatedDeclarations` and `skipLibCheck` entries and no `erasableSyntaxOnly` entry, and `tsconfig.site-baseline.json` should still have no entry.

### Planned files to create

- (none)

### Planned files to edit

- `tsconfig.json`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareEnum.ts`
- `src/cli/typeEscapes.test.ts`
- `docs/type-escapes/no-ambient-value.md`

### Optional files that may be edited

- `tsconfig-baseline.json`
- `tsconfig.test-baseline.json`

### Boundary contracts

The rule-page generator (`src/cli/testing/typeEscapes/rulePages.ts`, consumer) reads each passing namesake sample (producer). It prints the code after the leading `//` block as 'Written without the escape', and refuses a triple backtick. The sample's contract is a leading `//` title line, then erasable code that no type-escapes rule reports, and its expectation in `noAmbientValue/expected.ts` stays `[]`.

### Test strategy

- a module that defines `export enum Level` gets no diagnostic from any type-escapes rule, with and without --type-aware, while a sibling `declare enum` file in the same run is reported by no-ambient-value at line 1 — medium · example · no diagnostic on the enum file and exactly [no-ambient-value, 1] on the control file · in-phase · ac-module-enum-unreported
- noAmbientValue/fails/declareEnum.ts is reported by no-ambient-value at line 3 and by no other rule — medium · example · noAmbientValue/expected.ts through sampleProblems · in-phase · ac-declared-enum-reported
- the rewritten passes/declareEnum.ts is reported by no rule and still pairs as the namesake of fails/declareEnum.ts — medium · example · its empty expectation and the counterpart check of samples.ts · in-phase
- every sample is in tsconfig.test.json's program, and that program resolves erasableSyntaxOnly to true — medium · example · tsc --listFilesOnly and the decoded tsc --showConfig of tsconfig.test.json · in-phase · ac-samples-in-a-checked-program
- the committed no-ambient-value page is what the generator writes, and its escape-free form under 'A declared enum' holds no enum keyword — medium · example · freshRulePages in src/cli/typeEscapesPages.test.ts and the page's text · in-phase · ac-pages-fresh
- pnpm typecheck exits 0 with erasableSyntaxOnly on, with no TS1294 error — medium · smoke · the gate's typecheck exit code and output · in-phase · ac-typecheck-green

### Implementation order

1. Turn `erasableSyntaxOnly` on in `tsconfig.json` and run `pnpm typecheck` to re-measure.
2. Add the temporary-file enum test and extend the program test with the resolved-option assertion.
3. Rewrite `passes/declareEnum.ts` as the frozen object and its union type.
4. Run `pnpm gen:type-escapes-docs` and check that only the no-ambient-value page changed.
5. Run the tests and let the gate's before-gate prune write the baselines.

### Excluded scope

- `skipLibCheck` (phase-02).
- `isolatedDeclarations`, its two debt entries, and `src/contracts/frozen/`.
- Any change to the type-escapes plugin's rules or messages.
- Editing `tsconfig.test.json`, `tsconfig.site.json`, any `*-baseline.json` by hand, or any other protected path.
- AGENTS.md and ROADMAP.md.

### Verification

`pnpm typecheck` exits 0 with `erasableSyntaxOnly: true` in `tsconfig.json`, and its output holds no TS1294. The new describe block passes in both modes, and its control file is reported in each run. `git diff` of `docs/type-escapes/` after `pnpm gen:type-escapes-docs` shows only the no-ambient-value page's 'A declared enum' escape-free block changing, to the frozen object and its union type. After the before-gate prune, `tsconfig-baseline.json` and `tsconfig.test-baseline.json` each hold `isolatedDeclarations` and `skipLibCheck` and no `erasableSyntaxOnly` entry, and `tsconfig.site-baseline.json` has no entry.

### Expected handoff content

- The re-measured `pnpm typecheck` errors before the fix: expected only TS1294 on passes/declareEnum.ts, plus anything else found and how it was fixed.
- The exact name of the new describe block in `src/cli/typeEscapes.test.ts`, and whether `--type-aware` needed a scratch tsconfig in the temporary directory.
- The name and signature of the helper that decodes `tsc --showConfig` (if one was added), and where phase-02 adds `skipLibCheck: false` to its assertion.
- The final text of passes/declareEnum.ts (including whether the type is named `Level` or `LevelValue`), and any lint-driven change.
- The entries that `tsconfig-baseline.json`, `tsconfig.test-baseline.json` and `tsconfig.site-baseline.json` hold after the prune.
- Any deviation from the planned file lists, with the reason. If `tsconfig-baseline.json` or `tsconfig.test-baseline.json` appears in the diff, the before-gate prune step wrote it.

### Commit subject

`chore(tsconfig): turn on erasableSyntaxOnly and write the enum sample erasably`

### Commit body

holdline asks every project for erasableSyntaxOnly, and its own configurations held it as debt. Turn it on in tsconfig.json; tsconfig.test.json inherits it.

The one error it revealed was TS1294 on the no-ambient-value sample that defines an enum. That sample becomes a frozen object and its union type, the escape-free form the regenerated rule page now prints for a declared enum. The case the rule must leave alone, a module-defined enum, is tested from a temporary file, with and without --type-aware, beside a declared-enum control. The sample program test also asserts that tsconfig.test.json resolves erasableSyntaxOnly to true.

The prune-tsconfig step removes the erasableSyntaxOnly debt entry from tsconfig-baseline.json and from tsconfig.test-baseline.json.

---

## phase-02 — The library check on, and the debt line updated {#phase-02-lib-check}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

holdline's own configurations type-check their dependencies' declarations (`skipLibCheck: false`), as holdline asks of every project. `tsconfig-baseline.json` and `tsconfig.test-baseline.json` keep only the `isolatedDeclarations` debt, and AGENTS.md says so.

### Detailed instructions

- In `tsconfig.json`, change `"skipLibCheck": true` to `"skipLibCheck": false`. Change nothing else: `erasableSyntaxOnly` is already true (phase-01), and `isolatedDeclarations` stays false. Do not edit `tsconfig.test.json` (it inherits) or `tsconfig.site.json` (it already sets `skipLibCheck: false` and keeps its DOM lib).
- Re-measure: run `pnpm typecheck`. Once the site's files left `tsconfig.test.json`, no error is expected. Note that the `.d.ts` samples under `src/cli/testing/typeEscapes/samples/` (`noAmbientValue/fails/declarationFile.d.ts`, `noAmbientValue/passes/typesOnly.d.ts`) are now type-checked too.
- If an error appears in holdline's own files, a sample `.d.ts` included, fix it in the code without changing what the plugin reports on that sample. If it changes, regenerate the pages with `pnpm gen:type-escapes-docs`.
- If an error appears in a dependency's declarations under node_modules, do not silence it. That rules out `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck`, a baseline entry, a hand-written `.d.ts` or `declare global` naming a DOM or WebAssembly global, a dependency change, and adding `DOM` to `lib` of `tsconfig.json` or `tsconfig.test.json`. Stop and record the exact errors in the handoff: the spec forbids each of those ways out, so the decision is the maintainer's.
- In `src/cli/typeEscapes.test.ts`, extend the assertion phase-01 added to `each is in the program pnpm typecheck checks`. The decoded `tsc --showConfig -p tsconfig.test.json` must now also resolve `skipLibCheck` to false, beside `erasableSyntaxOnly: true`. Add `skipLibCheck: Schema.Boolean` to the decoded struct, and update the file's header comment if it describes that test.
- In `AGENTS.md`, under `## The guardrails are the maintainer's`, rewrite the sentence that names the compiler-option debt. Read its current wording on main first, since holdline#59 may have changed it. It should end up saying that the only debt is the compiler option `isolatedDeclarations`, which `tsconfig-baseline.json` and `tsconfig.test-baseline.json` hold, to be paid off by a later change. Keep the paragraph's style and its line width (about 120 columns), and change nothing else in AGENTS.md. Do not touch ROADMAP.md.
- Prove that a browser global in the CLI's code still fails the type check (ac-dom-global-refused). Create a scratch file, e.g. `src/domProbe.ts`, holding `export const title: string = document.title;`. Run `pnpm typecheck` and confirm it exits non-zero with an error naming `document` in that file, then delete the scratch file before the commit. Record the error line in the handoff.
- Check that the site's files are type-checked with the library check (ac-site-lib-checked). `pnpm exec tsc --showConfig -p tsconfig.site.json` must list `site/rspress.config.ts` and `site/terminal.ts` under `files`, with `"skipLibCheck": false` and `"erasableSyntaxOnly": true`, and `pnpm typecheck` (which runs `tsc --noEmit -p tsconfig.site.json` second) must exit 0.
- Check that nothing is silenced (ac-no-silencer). Search the run's added lines against origin/main, e.g. `git diff origin/main --unified=0`: none may hold `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck` or `oxlint-disable`. No added `.d.ts` file or `declare global` block may name `WebAssembly`, `BodyInit`, `HeadersInit` or `BeforeUnloadEvent`.
- Do not edit any `*-baseline.json` by hand. The prune-tsconfig before-gate step removes the stale `skipLibCheck` entry from `tsconfig-baseline.json` and from `tsconfig.test-baseline.json`. Afterwards each of those two files must hold exactly one entry, `{ "option": "isolatedDeclarations", "reason": "debt" }`, and `tsconfig.site-baseline.json` must still have no entry.

### Planned files to create

- (none)

### Planned files to edit

- `tsconfig.json`
- `src/cli/typeEscapes.test.ts`
- `AGENTS.md`

### Optional files that may be edited

- `tsconfig-baseline.json`
- `tsconfig.test-baseline.json`
- `docs/type-escapes/no-ambient-value.md`

### Test strategy

- tsconfig.json and tsconfig.test.json each resolve erasableSyntaxOnly to true and skipLibCheck to false — medium · smoke · tsc --showConfig of each configuration, as the gate's tsconfig steps pipe it · in-phase · ac-options-resolved
- every sample is in tsconfig.test.json's program, which now also resolves skipLibCheck to false — medium · example · tsc --listFilesOnly and the decoded tsc --showConfig of tsconfig.test.json · in-phase · ac-samples-in-a-checked-program
- pnpm typecheck exits 0 with both options on, with no error located in node_modules — medium · smoke · the gate's typecheck exit code and output · in-phase · ac-typecheck-green
- after the prune, tsconfig-baseline.json and tsconfig.test-baseline.json each hold exactly the one isolatedDeclarations debt entry — small · example · the entries read from the two files against { option: isolatedDeclarations, reason: debt } · in-phase · ac-baseline-two-entries
- the configuration check exits 0 reporting 1 exception and 1 debt for tsconfig.json and tsconfig.test.json, nothing grown since origin/main — medium · smoke · the gate's holdline tsconfig check output, and pnpm tsconfig:check by the maintainer after the merge · in-phase · ac-tsconfig-check-green
- tsconfig.site-baseline.json still has no entry, and tsconfig.site.json is reported at the strictest with 0 exceptions and 0 debt — medium · smoke · the entries read from tsconfig.site-baseline.json and the gate's tsconfig check of tsconfig.site.json · in-phase · ac-site-config-held
- the site's files are in tsconfig.site.json's program, which resolves skipLibCheck to false and erasableSyntaxOnly to true, and pnpm typecheck checks it — medium · smoke · tsc --showConfig of tsconfig.site.json and pnpm typecheck's exit code · in-phase · ac-site-lib-checked
- a scratch file under src/ that reads document.title makes pnpm typecheck fail with an error naming document — medium · smoke · pnpm typecheck's non-zero exit and its error on the scratch file, which is deleted before the commit · in-phase · ac-dom-global-refused
- no added line of the run silences a checker or declares a DOM or WebAssembly global — small · example · a search of the run's added lines against origin/main · in-phase · ac-no-silencer
- the docs site still builds — medium · smoke · pnpm site:build's exit code, run by the maintainer after the merge · in-phase · ac-site-builds

### Implementation order

1. Turn `skipLibCheck` off in `tsconfig.json` and run `pnpm typecheck` to re-measure.
2. Extend the resolved-option assertion in `src/cli/typeEscapes.test.ts` with `skipLibCheck: false`.
3. Run the DOM-global scratch check and delete the scratch file.
4. Check `tsconfig.site.json`'s resolved program and search the added lines for silencers.
5. Update the debt sentence of AGENTS.md.
6. Let the gate's before-gate prune write the baselines, then confirm their entries.

### Excluded scope

- `isolatedDeclarations`, its two debt entries, and `src/contracts/frozen/`.
- Adding `DOM` or any lib to `tsconfig.json` or `tsconfig.test.json`; editing `tsconfig.site.json`, `tsconfig.build.json`, any `*-baseline.json` by hand, or any other protected path.
- Changing, patching or pinning a dependency, or writing ambient declarations for DOM or WebAssembly types.
- ROADMAP.md, docs/tsconfig.md's examples, and the docs site's content or build configuration.

### Verification

`pnpm typecheck` exits 0 with `skipLibCheck: false`, and no error is located in node_modules. The scratch `document.title` file made it fail, naming `document`, and the file is gone from the commit. `tsc --showConfig -p tsconfig.site.json` lists the two site files with both options at their strictest. After the before-gate prune, `tsconfig-baseline.json` and `tsconfig.test-baseline.json` each hold exactly `{ "option": "isolatedDeclarations", "reason": "debt" }`, and `tsconfig.site-baseline.json` still has no entry. The search of the run's added lines finds no silencer and no DOM or WebAssembly declaration. AGENTS.md's guardrails paragraph names `isolatedDeclarations`, held in `tsconfig-baseline.json` and `tsconfig.test-baseline.json`, as the only debt.

### Expected handoff content

- The re-measured `pnpm typecheck` result with `skipLibCheck: false` (expected: no error). If any dependency error appeared, its exact text and the fact that the phase stopped without silencing it.
- The scratch-file check's error line naming `document`.
- The resolved `files`, `skipLibCheck` and `erasableSyntaxOnly` of `tsconfig.site.json`.
- The final entries of `tsconfig-baseline.json`, `tsconfig.test-baseline.json` and `tsconfig.site-baseline.json` after the prune.
- The new AGENTS.md sentence.
- A note for the maintainer: after the merge, run `pnpm site:build` (ac-site-builds) and `pnpm tsconfig:check` (ac-tsconfig-check-green: 1 exception, 1 debt for tsconfig.json and tsconfig.test.json; 0 exceptions, 0 debt for tsconfig.site.json) from the main checkout. Then restore the protection of `tsconfig.json` and `tsconfig.test.json`, in `protectedPaths` and in the prune-tsconfig step's `runsFrom`.
- Any deviation from the planned file lists, with the reason. If `tsconfig-baseline.json` or `tsconfig.test-baseline.json` appears in the diff, the before-gate prune step wrote it.

### Commit subject

`chore(tsconfig): type-check dependencies' declarations (skipLibCheck: false)`

### Commit body

holdline asks every project for skipLibCheck: false, and its own configurations held it as debt. Turn it off in tsconfig.json; tsconfig.test.json inherits it. The eleven errors it once revealed all came from the docs site's files, which now have their own configuration with the DOM lib, so the CLI's code is still checked against Node's globals alone.

The sample program test also asserts that tsconfig.test.json resolves skipLibCheck to false. The prune-tsconfig step removes the skipLibCheck debt entry from tsconfig-baseline.json and from tsconfig.test-baseline.json, so each keeps only isolatedDeclarations. AGENTS.md now names isolatedDeclarations as the only debt.
