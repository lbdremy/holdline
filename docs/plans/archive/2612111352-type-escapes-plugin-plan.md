---
status: Completed
source-spec: docs/specs/2612111333-type-escapes-plugin.md
completes-spec: true
approved:
  date: 2026-12-11
  baseline: ccf94e0
---
# Type escapes plugin

This run builds the Oxlint JS plugin `type-escapes`. Its rules are `no-type-predicate`, `no-assertion-function`, `no-ambient-value` and `no-definite-assignment`. The run ships the plugin as the package export `@lbdremy/holdline/oxlint-plugin`, with its samples and the tests that hold them. It also adds the package verification of the installed plugin, the tests that show holdline counts its findings like any rule's, and the rule pages generated from the samples. Then come holdline's own fixes outside the phax copy, the wiring command `pnpm wire:type-escapes`, and the docs page. The run never turns the plugin on for holdline: no phase edits `.oxlintrc.json` or `oxlint-baseline.json` (spec §5.24).

The plugin is checked against Oxlint 1.95.0, the version installed by the lockfile (`package.json` pins `^1.93.0`). Oxlint's JS plugin API is alpha and not semver. Every test runs the real Oxlint.

Phases, inside-out:

1. phase-01: the plugin, its export and its samples, with the tests.
2. phase-02: the installed package's verification and holdline's counting.
3. phase-03: the generated rule pages.
4. phase-04: holdline's own predicates outside the copy.
5. phase-05: the wiring command, tested only in scratch repositories.
6. phase-06: the docs.

**Before the run, the maintainer** (see the open questions):

- Commits on `main` an `overrides` entry of `.oxlintrc.json` that turns `import/no-default-export` off for `src/cli/typeEscapes.composition.ts`, with its reason, as for the Knip reporter (q-default-export). Oxlint reads a plugin's default export, and without this entry phase-01 cannot pass the lint gate. This change's diff then still leaves `.oxlintrc.json` as at its base.
- Adds `pnpm gen:type-escapes-docs` to `security.agentCommands` in `phax.json` (q-gen-grant).

No protected path is lifted for the run if q-protected-predicates goes as recommended.

**What the run leaves for the maintainer's raise after the merge.** These are the occurrences in holdline's code today, found by reading it. The spec's count of 34 does not match this reading; the wiring's raise is the count of record.

- The phax copy, which is not rewritten (q-occurrences):
  - `src/commands/commander/commanderAdapter.ts:166`
  - `src/commands/commander/json.ts:158`
  - `src/commands/commander/run.ts:259, 391, 451, 458, 1570`
  - `src/commands/contract/catalogue.ts:60`
  - `src/commands/contract/conformance/cases.ts:258`
  - `src/commands/contract/define.ts:201, 259`
  - `src/commands/contract/usage.ts:217`
  - `src/commands/testing/boundedSpawn.ts:626, 721`
  - the ambient `rename` in `src/commands/testing/renameTodo.ts:34`
- The two protected tests' predicates: `wirings.test.ts:11` `isRecord` and `src/contracts/history.test.ts:73` `isShape` (q-protected-predicates).
- `src/contracts/formats.ts` `isOwnKey`, only if phase-04 finds no escape-free form for it.

`declare module "effect/Schema"` in `src/commands/contract/shapes.ts` holds only types, so it is not reported. Phase-04 rewrites `isUnknownFact` and `isOwnKey`.

**After the merge, the maintainer:**

1. Runs `pnpm wire:type-escapes`.
2. Reads the raised entries and gives reasons where `debt` is not the truth.
3. Rewrites or accepts the two protected tests' predicates.
4. Formats, then commits `.oxlintrc.json` and `oxlint-baseline.json`.

Caveats:

- `scripts/package/verify.sh` needs `pnpm build` and npm's registry, so no phase can run it. CI's package job runs it on the pull request. Phase-02 also adds an in-gate test that loads the compiled plugin by its package name.
- The spec's `.d.ts` forms assume that Oxlint lints `.d.ts` files. Phase-01 confirms this first.

## Gate profile

`standard`

## Required commands

- `pnpm gen:type-escapes-docs`

Add `pnpm gen:type-escapes-docs` to `security.agentCommands` in `phax.json` before running (q-gen-grant), so phase-03 writes the rule pages by running their generator. Without it the preflight fails before any agent starts. If q-gen-grant is decided `no-grant`, remove the command from this list, and phase-03 writes the pages by hand until its staleness test passes. Every other command the phases use is a gate command of the `standard` profile.

## Technical arbitrations

- The plugin is one self-contained module, `src/cli/typeEscapes.composition.ts`. It is the package's door, like the Knip reporter, with no runtime import of a relative module. Oxlint loads a plugin with Node's `import()`, and holdline's lint will load it from source through Node's type stripping, which does not map `./x.js` to `./x.ts`. Loss accepted: the four rules cannot be split into modules or reuse core code, and the module must fit `max-lines` (300).
- The plugin decodes the context and nodes Oxlint hands it from `unknown`, as the Knip reporter decodes Knip's options, and imports nothing from `oxlint`. Its location therefore needs no new boundary in steme's protected configuration, and its declarations name no devDependency. Loss accepted: the compiler does not check the plugin against Oxlint's declared plugin API. A moved node field is caught only by the tests, which run the pinned Oxlint, and by the package verification.
- The export `./oxlint-plugin` points to `./dist/cli/typeEscapes.composition.js`. It lands in phase-01 with the plugin, because Knip sees the file as an entry only through the export. `scripts/package/verify.sh`'s manifest check follows in phase-02. Loss accepted: between phase-01 and phase-02, verify.sh's manifest check (run by CI only on the pull request) would refuse the fourth export.
- The samples live under `src/cli/testing/typeEscapes/samples/<rule>/{fails,passes}/` with one `expected.json` per rule. The probe file is `samples/probe.ts`. Under `testing/`, the build does not ship them, Knip's project leaves them out in both modes, and steme holds them in its `tests` scope. Loss accepted: they sit under `testing/` rather than beside the plugin, as the spec's indicative tree shows.
- A sample's leading `//` comment block gives the form's title on its first line. When a failing sample has no namesake under `passes/`, a line `No escape-free form: <why>.` replaces it. The rule pages read both.
- The `.d.ts` samples are not type-checked while `skipLibCheck` stays on, which is tsconfig debt. Loss accepted: ac-samples-compile holds for the `.ts` samples, and the `.d.ts` samples are kept to plain declarations.
- The samples meet every rule `.oxlintrc.json` turns on today, which no phase edits. Where two spellings of a form exist, a sample takes the one today's rules accept (for example, `const` rather than `var` inside `declare global`).
- The rule pages take each message from Oxlint's report on the samples. A passing sample with no failing namesake appears under a `Not reported` section.
- The wiring command lives at `src/cli/testing/typeEscapes/wire.ts` as repository tooling, like the release scripts. Its JSONC edit is an `adapters.engines` module, the only scope allowed `jsonc-parser`. It runs the same Oxlint command as `pnpm lint:prune` and calls `raise` with no `--reason`, so added entries take `debt`. A configuration that holds only part of the wiring is refused with exit 2 (q-wire-partial). When `raise` fails without writing, `.oxlintrc.json` is put back byte for byte. Loss accepted: a half-done wiring needs a hand edit before a rerun.
- The wiring tests read a committed byte copy of holdline's `.oxlintrc.json` as at the run's base, so they still hold once the maintainer has wired holdline. Loss accepted: the fixture drifts from the live configuration as the maintainer changes it.

## Arbitrated questions

### q-default-export — Oxlint reads a plugin's default export, which `import/no-default-export` refuses in holdline's own lint. `.oxlintrc.json` is protected and must stay as at the change's base (§5.24, ac-unwired-change). How does the plugin's entry pass holdline's lint during the run?

- maintainer-override — Before the run, the maintainer commits on `main` an `overrides` entry of `.oxlintrc.json` that turns `import/no-default-export` off for `src/cli/typeEscapes.composition.ts`, with its reason, as for `src/cli/knipReporter.composition.ts` — abandons: a run that starts on today's `main`: the maintainer edits a protected checker configuration first, and the change's base then holds that entry
- lift-oxlintrc — Lift `.oxlintrc.json` for phase-01 only, which writes that one override — abandons: §5.24 and ac-unwired-change, because the change's diff touches `.oxlintrc.json` and the spec would need amending. During phase-01 the agent could also edit Oxlint's configuration and turn off any rule its own code breaks
- baseline-entry — Before the run, the maintainer commits an `oxlint-baseline.json` entry accepting `import/no-default-export` in that file, with its reason — abandons: the empty lint baseline: this becomes holdline's first accepted lint finding, for a case the configuration already names file by file for the Knip reporter

Recommendation: maintainer-override — The configuration already accepts a door's default export by name for the Knip reporter, so a second door takes the same entry. The maintainer writes it, as every loosening of a check is theirs, and the change's diff still leaves `.oxlintrc.json` alone. Lifting the file would hand the agent the lint configuration and break §5.24. A baseline entry would spend the empty baseline on something the configuration already says how to name.

Decision: maintainer-override — by operator (Rémy Loubradou), 2026-12-11
Why: The maintainer first chose baseline-entry, then the override once told that an entry for a file that does not exist yet fails check on main until the run merges. The configuration already names the Knip reporter's default export the same way. Advocate: The strongest case for baseline-entry: the exception is accepted by name with its reason in the file made to hold accepted findings, and the lint configuration is not loosened at all. Principles: C1, E0. Reversibility: cheap. Revised: none. Phase: phase-01.

### q-protected-predicates — Two written predicates outside the phax copy sit in protected files: `wirings.test.ts` (`isRecord`) and `src/contracts/history.test.ts` (`isShape`). Does a phase rewrite them?

- leave-to-maintainer — No lift: the run leaves both. After the merge the maintainer rewrites them by hand, or accepts them in the raise the wiring command writes — abandons: q-occurrences' 'phases rewrite what has an escape-free form' for these two: they reach the wiring's raise as `debt` until the maintainer acts
- lift-two-tests — A pre-run maintainer commit lifts exactly `wirings.test.ts` and `src/contracts/history.test.ts` for phase-04, which rewrites the one predicate in each — abandons: the guardrails' protection during phase-04: the agent could edit the tests that hold the gate's wiring and the history lock, and so loosen what they check

Recommendation: leave-to-maintainer — Two one-line predicates are cheap for the maintainer to rewrite in the commit that wires the plugin. Lifting would let an agent edit two guardrail tests for that gain, and every other edit to them is the maintainer's anyway.

Decision: leave-to-maintainer — by operator (Rémy Loubradou), 2026-12-11
Why: Two one-line predicates the maintainer rewrites or accepts after the merge. Advocate: The strongest case for lift-two-tests: both predicates have an escape-free form, and rewriting them in phase-04 meets q-occurrences in full, so the wiring's raise holds no avoidable entry. Principles: C2, P4. Reversibility: cheap. Revised: none. Phase: phase-04.

### q-gen-grant — Does the run grant the session `pnpm gen:type-escapes-docs`, so that phase-03 writes the rule pages by running their generator?

- grant — Add `pnpm gen:type-escapes-docs` to `security.agentCommands` in `phax.json` before the run — abandons: one more granted command whose action the session decides. The session writes that script's line in `package.json`, which is not protected, so it can run any command it writes there through the grant. The three `gen:` grants `phax.json` already holds give it the same reach
- no-grant — No new grant: phase-03 writes the four pages by hand, from the staleness test's diffs, until the test passes — abandons: pages written by running their generator during the run: the agent copies them page by page, and a page that is a byte off fails the gate until it matches

Recommendation: grant — The grant gives the session no reach beyond what the existing `gen:` grants give, since `package.json` is already writable. §5.22 asks for pages a generator writes, and the staleness test holds them to its output either way. Without the grant, the same result costs many gate iterations of hand-copying.

Decision: grant — by operator (Rémy Loubradou), 2026-12-11
Why: No reach beyond the existing gen: grants; the pages come from the generator. Advocate: The strongest case for no-grant: the session gets no further command whose script line it can write itself, and the staleness test still holds every page to the generator's exact output. Principles: C1, C4. Reversibility: cheap. Revised: none. Phase: phase-03.

## Decision log

- 2026-12-11 q-default-export decided maintainer-override — operator (Rémy Loubradou)
- 2026-12-11 q-protected-predicates decided leave-to-maintainer — operator (Rémy Loubradou)
- 2026-12-11 q-gen-grant decided grant — operator (Rémy Loubradou)

---

## phase-01 — The type-escapes plugin, its export and its samples {#phase-01-plugin}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** Stronger than the default: the phase designs an adapter to a system the code does not reach yet. That system is Oxlint's alpha JS plugin API, loaded from source and compiled, whose nodes are decoded without their types. The phase also builds the samples harness that phase-03 and phase-05 reuse.

Oxlint, given `jsPlugins` naming holdline's plugin (from source, or as `@lbdremy/holdline/oxlint-plugin`), reports every written type predicate, assertion function, ambient value and definite-assignment `!`. Each diagnostic comes under its rule, `type-escapes/no-type-predicate`, `no-assertion-function`, `no-ambient-value` or `no-definite-assignment`, with a message that says what to do. Each rule ships with its failing and passing samples, and with the tests that hold each sample to the diagnostics it expects.

### Detailed instructions

- Read Oxlint 1.95.0's plugin API first, as documentation only: the plugin imports nothing from `oxlint`.
  - `node_modules/oxlint/dist/plugins-dev.d.ts`: the `Rule` and `Context` interfaces and the AST nodes. Those are `TSTypePredicate` with `asserts`; `VariableDeclaration`, `PropertyDefinition`, `ClassDeclaration` and `TSEnumDeclaration` with `declare`; `VariableDeclarator` and `PropertyDefinition` with `definite`; `TSModuleDeclaration` with `kind` and `declare`; `TSDeclareFunction`; and every node's `parent`.
  - `node_modules/oxlint/dist/lint.js` around `registerPlugin`: the plugin is the module's `default` export, `meta.name` names it, and each rule's `create(context)` returns a visitor keyed by node type.
- Write `src/cli/typeEscapes.composition.ts`, one self-contained module. Declare the plugin as a named `const` and `export default` it (`import/no-anonymous-default-export`). Its shape is `{ meta: { name: "type-escapes" }, rules: { "no-type-predicate", "no-assertion-function", "no-ambient-value", "no-definite-assignment" } }`.
  - Oxlint loads it with Node's `import()`. Holdline's lint will load this `.ts` from source through Node's type stripping, which does not map `./x.js` to `./x.ts`. So the module has no runtime import of a relative module (an erased `import type` is fine) and uses only erasable syntax: no enum, no namespace, no parameter property.
  - The maintainer's pre-run commit (q-default-export) turns `import/no-default-export` off for this one file. Never add a directive.
  - Keep the module under 300 lines (`max-lines`), each function within `max-lines-per-function`, and write a header comment like the Knip reporter's.
- Decode, never trust. `create` takes `context: unknown` and each visitor function takes `node: unknown`, as `src/cli/knipReporter.composition.ts` takes Knip's options.
  - Narrow with the `type` discriminant and `in` checks. Call `context.report` through `Reflect.apply`, with the context as `this` and `{ node, message }` as the argument.
  - No `as`, no `!`, no `any`, no `@ts-` comment, no `oxlint-disable`.
  - A node that does not hold what a rule reads is skipped, never a crash.
  - Each rule's `meta` is `{ type: "problem", docs: { description }, schema: [] }`: no rule takes options, and no allow-list lives in the plugin.
- `no-type-predicate` and `no-assertion-function` both visit `TSTypePredicate`.
  - A predicate is written on a function with a body when its parent is a `TSTypeAnnotation` whose parent is a `FunctionDeclaration`, a `FunctionExpression` (a method's value) or an `ArrowFunctionExpression`, with a non-null `body`.
  - Skip everything without a body: overload, abstract and declared signatures (no body, `TSDeclareFunction`, `TSEmptyBodyFunctionExpression`), function types, method and call signatures, and interface and type-literal members.
  - `asserts: false` is reported by `no-type-predicate`, `asserts: true` by `no-assertion-function`. Each reports one diagnostic at the `TSTypePredicate` node (`value is Fact`, `asserts this`), and neither reports the other's form.
  - A predicate that is inferred, or returned by a library (`Schema.is(Fact)`), has no `TSTypePredicate` in the linted source, so it is never reported.
- `no-ambient-value` reports one diagnostic per declared value, at its declarator or name.
  - What it reports:
    - a `VariableDeclaration` with `declare: true`, once per declarator;
    - a `declare function`, a `declare class`, a `declare enum`;
    - a class field with `declare: true`;
    - every value declaration (variable declarator, function, class, enum) inside a `TSModuleDeclaration` that is `declare`d or is `declare global`, nested namespaces included;
    - every value declaration of a file whose name ends in `.d.ts`, with `declare` or without it (`export const id: string;`, `export function f(): void;`). Take the name from `context.filename`, decoded.
  - A value is reported once even when several of these cases apply.
  - What it does not report: type aliases, interfaces, type-only module or global augmentations, and the overload signatures of an implemented function in a `.ts` file.
- `no-definite-assignment` reports a `VariableDeclarator` with `definite: true` at its `id`, and a `PropertyDefinition` with `definite: true` at its key.
- Write each message as one text, in three parts:
  1. Name the construct with the source text of what is reported. Take it from `context.sourceCode.getText(node)` (decoded) or the node's range.
  2. Say how to remove it.
  3. End with 'an accepted one is an oxlint-baseline.json entry, not a directive.'

  The predicate's message, for example: '`value is Fact` is a type predicate the compiler takes on trust. Decode instead (`const isFact = Schema.is(Fact)`), or let the compiler infer it; an accepted one is an oxlint-baseline.json entry, not a directive.' Each message holds the words `type predicate`, `assertion function`, `ambient value` or `definite-assignment !`, and the file name `oxlint-baseline.json`.
- Add `"./oxlint-plugin": "./dist/cli/typeEscapes.composition.js"` to the `exports` of `package.json`, after `./knip-reporter`. Knip maps the export to its source, as it does the Knip reporter's, and the plugin would be an unused file without it. `files` already ships `dist`. Do not touch `scripts/package/verify.sh`: phase-02 updates its manifest check.
- The samples go under `src/cli/testing/typeEscapes/samples/`, with one folder per rule: `noTypePredicate`, `noAssertionFunction`, `noAmbientValue`, `noDefiniteAssignment`. Each folder holds `fails/`, `passes/` and an `expected.json`. `expected.json` maps each sample's path from the rule's folder (`"fails/arrow.ts"`) to the sorted, 1-based lines of the diagnostics that rule reports on it, `[]` for a passing sample. Create exactly the files listed under Planned files to create.
  - noTypePredicate:
    - fails: a function declaration, an arrow, a method returning `this is T`, and a filter callback `(id): id is number => …`.
    - passes: `functionDeclaration.ts` uses a decoder's own predicate (`export const isFact = Schema.is(Fact)`); `arrow.ts` and `callback.ts` use inferred predicates, including `ids.filter((id) => id !== undefined)`; `method.ts` narrows a union by its discriminant; `plainBoolean.ts` is a function returning `boolean`; `bodylessSignature.ts` holds a type alias `type Guard = (u: unknown) => u is Fact` and an interface member `is(u: unknown): u is Fact`.
  - noAssertionFunction:
    - fails: `function assertFact(u: unknown): asserts u is Fact { … }`, a method `check(): asserts this { … }`, and an arrow with a bare `asserts value`.
    - passes: a function returning the decoded value (`functionDeclaration.ts`), a method and an arrow written without the escape, and a bodyless signature.
  - noAmbientValue:
    - fails: `declare const rename: (from: string) => string`, `declare function spawn(): void`, a class field `declare readonly id: string`, a value inside `declare global { … }`, and a value in `declarationFile.d.ts`.
    - passes: the same four written with real values or initialised fields; `declarationFile.d.ts` holding only `export type Id = string` and an interface; `moduleAugmentation.ts` with `declare module "vitest" { interface Assertion { toBeFact(): void } }`, or another type-only augmentation of a package the sample imports.
  - noDefiniteAssignment:
    - fails: `let ready!: boolean` (`variable.ts`) and a class field `port!: number` (`field.ts`).
    - passes: `variable.ts` with the value set at its declaration, `field.ts` with the field set in the constructor, and `optionalField.ts` with `port?: number`.
- Every sample follows these rules:
  - It starts with a block of `//` line comments. The block's first line is the form's title as a page heading reads it (`// A function declaration.`). A failing sample with no namesake under `passes/` would carry `// No escape-free form: <why>.` in that block, but write the counterpart instead.
  - It is a module that exports what it declares (`noUnusedLocals`), imports at most `effect` and `vitest` types, and defines its own `Fact` (`const Fact = Schema.Struct({ id: Schema.String })`).
  - It compiles under `pnpm typecheck`.
  - It is written as `pnpm format` leaves it. The gate formats before it judges, and a line that moves breaks `expected.json`.
  - It passes every rule holdline's lint runs today. It is linted by today's `.oxlintrc.json`, which no phase edits, so pick the form today's rules accept: `const` rather than `var` inside `declare global`, and for `let x!: T` an assignment inside a function, so that `prefer-const` stays quiet.
  - Every global it declares has a name no other file declares (`typeEscapesSample…`).
  - A `.d.ts` sample is not type-checked while `skipLibCheck` stays on (tsconfig debt), so keep it to plain declarations.
- Write `src/cli/testing/typeEscapes/samples/probe.ts` with exactly one occurrence of each construct: a written predicate, an assertion function, a `declare const`, and a `let x!: T`. Each rule then reports it exactly once. It sits under `samples/` so that the override the wiring command writes covers it, and phase-02's package verification copies it into a scratch project. It is not a sample of a rule, so the samples check ignores it.
- Write the helper `src/cli/testing/typeEscapes/samples.ts`. Phase-03's generator and phase-05's tests reuse it, so keep its exports stable and name them in the handoff. It exports:
  - `RULES`: the four rule names with their folders.
  - The listing of each rule's samples and of its `expected.json`, decoded with Effect Schema.
  - The pure check `sampleProblems(…)`. It returns one named problem per defect:
    - a rule with fewer than two failing or fewer than two passing samples;
    - a failing sample with neither a counterpart nor a `No escape-free form:` line;
    - a sample without an expectation;
    - an expectation without a sample;
    - a failing sample whose own rule's lines differ from its expectation;
    - a passing sample that is reported;
    - a sample reported by another rule of the plugin.
  - `runPlugin(paths, { typeAware })`. It runs `node_modules/.bin/oxlint -f json` from the repository's root, with no shell, an argument list and a temporary configuration given with `-c`. That configuration loads the plugin from its absolute source path and sets only the four rules to `error`. It returns the plugin's diagnostics (file, rule, line, message) decoded from the report, and ignores every other code.
- Write the tests.
  - `src/cli/testing/typeEscapes/samples.test.ts` tests `sampleProblems` on hand-made listings and reports (small).
  - `src/cli/typeEscapes.test.ts` runs `runPlugin` in `beforeAll` over every sample and the probe, once without `--type-aware` and once with it. It then checks:
    - `sampleProblems` finds no problem;
    - the two runs report the same diagnostics;
    - the forms of §5.17 are covered, as a table from each form to its sample file;
    - the probe's four messages;
    - the plugin's default export: its name, its four rules, and an empty schema each;
    - every sample is in the program `node_modules/.bin/tsc --listFilesOnly -p tsconfig.test.json` lists.

  Each failure names its sample. Keep each test file under 300 lines. A test that runs Oxlint twice may take its own timeout, as vitest allows per test.
- First confirm that Oxlint 1.95 lints a `.d.ts` file. Holdline's lint counts `.d.ts` files, so if Oxlint skipped them the lint would exit 2 on a file count that differs. If Oxlint does not lint them, leave the two `.d.ts` samples out, keep the rule's `.d.ts` branch, and record it in the handoff: the spec's `.d.ts` forms then need the maintainer.

### Planned files to create

- `src/cli/typeEscapes.composition.ts`
- `src/cli/typeEscapes.test.ts`
- `src/cli/testing/typeEscapes/samples.ts`
- `src/cli/testing/typeEscapes/samples.test.ts`
- `src/cli/testing/typeEscapes/samples/probe.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/expected.json`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/fails/functionDeclaration.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/fails/arrow.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/fails/method.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/fails/callback.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/passes/functionDeclaration.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/passes/arrow.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/passes/method.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/passes/callback.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/passes/plainBoolean.ts`
- `src/cli/testing/typeEscapes/samples/noTypePredicate/passes/bodylessSignature.ts`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/expected.json`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/fails/functionDeclaration.ts`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/fails/method.ts`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/fails/arrow.ts`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/passes/functionDeclaration.ts`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/passes/method.ts`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/passes/arrow.ts`
- `src/cli/testing/typeEscapes/samples/noAssertionFunction/passes/bodylessSignature.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/expected.json`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declareConst.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declareFunction.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declareField.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declareGlobal.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declarationFile.d.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareConst.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareFunction.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareField.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareGlobal.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declarationFile.d.ts`
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/moduleAugmentation.ts`
- `src/cli/testing/typeEscapes/samples/noDefiniteAssignment/expected.json`
- `src/cli/testing/typeEscapes/samples/noDefiniteAssignment/fails/variable.ts`
- `src/cli/testing/typeEscapes/samples/noDefiniteAssignment/fails/field.ts`
- `src/cli/testing/typeEscapes/samples/noDefiniteAssignment/passes/variable.ts`
- `src/cli/testing/typeEscapes/samples/noDefiniteAssignment/passes/field.ts`
- `src/cli/testing/typeEscapes/samples/noDefiniteAssignment/passes/optionalField.ts`

### Planned files to edit

- `package.json`

### Optional files that may be edited

- (none)

### Boundary contracts

Producer: the plugin module. Consumer: Oxlint 1.95, which loads it through `jsPlugins`: from source in holdline's tests (and, once the maintainer wires it, holdline's lint), and compiled, through `@lbdremy/holdline/oxlint-plugin`, in a dependent project. The stable shape is a default export `{ meta: { name: "type-escapes" }, rules }` with four rules, each with `create(context)`, and every diagnostic coded `type-escapes(<rule>)` with a message naming its construct. As a consumer of Oxlint, the plugin decodes from `unknown` whatever context and nodes Oxlint hands it. Second producer: `src/cli/testing/typeEscapes/samples.ts`, for phase-03's generator and phase-05's tests. It provides the rules list, the samples listing and expectations, `sampleProblems` and `runPlugin`.

### Test strategy

- a written predicate on a function declaration, an arrow, a method (`this is T`) and a filter callback is reported once, at the predicate, by no-type-predicate and by no other rule of the plugin — medium · table · the sample's lines in noTypePredicate/expected.json · in-phase · ac-predicate-written
- an inferred predicate, a decoder's own predicate, a plain boolean function and bodyless signatures (a function type alias, an interface member) are not reported — medium · table · the empty lines of noTypePredicate/expected.json · in-phase · ac-predicate-unwritten
- an assertion function declaration, a method with `asserts this` and an arrow with a bare `asserts x` are reported once each by no-assertion-function and never by no-type-predicate; a function returning the decoded value and a bodyless signature are not reported — medium · table · the lines of noAssertionFunction/expected.json · in-phase · ac-asserts
- a `declare const`, a `declare function`, a `declare` class field, a value in `declare global` and a value of a `.d.ts` file are each reported once per declared value — medium · table · the lines of noAmbientValue/expected.json · in-phase · ac-ambient
- a type-only module augmentation and a `.d.ts` file of types only are not reported — medium · table · the empty lines of noAmbientValue/expected.json · in-phase · ac-ambient-types
- `let x!: T` and a class field `x!: T` are reported at their name; a value set at its declaration, a field set in the constructor and an optional field are not — medium · table · the lines of noDefiniteAssignment/expected.json · in-phase · ac-definite
- each of the four diagnostics on the probe names its construct and names oxlint-baseline.json — medium · example · the words type predicate, assertion function, ambient value, definite-assignment and oxlint-baseline.json in each message · in-phase · ac-message
- the plugin's diagnostics over every sample and the probe are the same with and without --type-aware — medium · metamorphic · the report of the run without --type-aware · in-phase · ac-syntax-only
- a rule with fewer than two failing or two passing samples is named as a problem, and each of the four rules has at least two of each — small · boundary · sampleProblems on listings of one, two and three samples per side · in-phase · ac-samples-sets
- every form §5.17 names has its sample file under its rule — small · table · the spec's forms mapped to sample file names · in-phase · ac-samples-coverage
- a failing sample with neither a namesake under passes/ nor a `No escape-free form:` line is named; with either it is not — small · example · the problem naming fails/arrow.ts · in-phase · ac-samples-counterpart
- a passing sample reported, a failing sample reported at another line or another number of times, or reported by another rule of the plugin, is named with its sample — small · example · sampleProblems on hand-made reports · in-phase · ac-samples-exact
- a sample without an expectation and an expectation without a sample are each named — small · example · the problem naming the sample or the expectation · in-phase · ac-samples-orphans
- every sample is in the program pnpm typecheck checks — medium · contract · the files tsc --listFilesOnly -p tsconfig.test.json lists · in-phase · ac-samples-compile
- the plugin's default export is named type-escapes and defines exactly the four rules, none taking options — small · example · the four rule names and an empty schema each · in-phase

### Implementation order

1. Read Oxlint's plugin types and `registerPlugin`.
2. Write the plugin skeleton, its decoding helpers and the `package.json` export.
3. Write `samples.ts` and `samples.test.ts` (the pure checks first).
4. Write the rules one by one, each with its samples and `expected.json`: `no-type-predicate`, `no-assertion-function`, `no-ambient-value`, `no-definite-assignment`.
5. Write the probe, then `src/cli/typeEscapes.test.ts` over every sample and the probe.

### Excluded scope

- `scripts/package/verify.sh`, the test that loads the compiled plugin, and holdline's counting tests (phase-02).
- The rule pages and their generator (phase-03).
- holdline's own predicates (phase-04) and the wiring command (phase-05).
- Any edit to `.oxlintrc.json`, `oxlint-baseline.json`, `knip.json` or a tsconfig: the plugin stays off in holdline's own lint.
- The phax copy under `src/commands/**`.
- Overloads looser than their signatures, readonly arrays and throws (non-goals), and any rule option.

### Verification

`pnpm test src/cli/typeEscapes.test.ts src/cli/testing/typeEscapes/samples.test.ts` passes: every sample is reported exactly as its `expected.json` says, by its own rule only, both with and without `--type-aware`. holdline's lint still passes without the plugin, which shows the samples meet today's rules. The phase's diff touches neither `.oxlintrc.json` nor `oxlint-baseline.json`.

### Expected handoff content

- The plugin's path and its export entry.
- The AST fields each rule reads, and anything Oxlint 1.95 does differently from its `.d.ts`.
- The four message texts.
- The helper's exports and signatures (`RULES`, the listing, `sampleProblems`, `runPlugin`), as phase-03 and phase-05 will call them.
- The samples' leading-comment convention.
- Whether Oxlint lints `.d.ts` files.
- How long the two Oxlint runs take.
- Any sample form that could not be written clean under today's rules.
- Any deviation from the planned files, with its reason.

### Commit subject

`feat(type-escapes): add the Oxlint plugin, its export and its samples`

### Commit body

Add the type-escapes Oxlint JS plugin, exported as @lbdremy/holdline/oxlint-plugin. Its rules no-type-predicate, no-assertion-function, no-ambient-value and no-definite-assignment report the type escapes no Oxlint rule sees. The plugin is one self-contained module that decodes what Oxlint hands it, so it loads from source and compiled alike.

Each rule ships with failing and passing samples under src/cli/testing/typeEscapes/samples and an expected.json. Tests run the installed Oxlint, with and without --type-aware, and hold every sample to exactly its expected lines. holdline's own lint is unchanged: the plugin is not wired.

---

## phase-02 — The installed plugin, and holdline's counting of it {#phase-02-installed}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

The package verification proves that a project installing the packed tarball loads `@lbdremy/holdline/oxlint-plugin` in Oxlint and gets one diagnostic of each rule on the probe, from a manifest with four exports and still four dependencies. A test in the gate proves the same of the compiled plugin. Tests show that `holdline oxlint check` and `raise` count the plugin's diagnostics and directives like any rule's.

### Detailed instructions

- Change the manifest check of `scripts/package/verify.sh`:
  - the doors are now `./json/*,./knip-reporter,./oxlint-plugin,./schemas`;
  - its success line says four exports;
  - the header comment adds `Spec type-escapes-plugin: §5.1, §5.11, §5.15.`;
  - the dependency check stays `commander,effect,jsonc-parser,oxc-parser`.
- Add to the `node --input-type=module` import check of `verify.sh` that `(await import("@lbdremy/holdline/oxlint-plugin")).default.meta.name` is `type-escapes`, and name the door in its `·` line.
- Add a step `--- The plugin, in Oxlint ---` to `verify.sh`, after the types step:
  1. Copy `$root/src/cli/testing/typeEscapes/samples/probe.ts` into `$app`.
  2. Write `$app/.oxlintrc.json` with `"jsPlugins": ["@lbdremy/holdline/oxlint-plugin"]` and the four `type-escapes/*` rules as `error`, the spec's normative block.
  3. From `$app`, run `"$root/node_modules/.bin/oxlint" -f json probe.ts` without `--type-aware`, since the app has no oxlint-tsgolint. Add `|| true`, because Oxlint exits 1 on errors and the script runs under `set -euo pipefail`.
  4. In a node heredoc, require exactly one diagnostic with each of the codes `type-escapes(no-type-predicate)`, `type-escapes(no-assertion-function)`, `type-escapes(no-ambient-value)` and `type-escapes(no-definite-assignment)`, and no other `type-escapes(` code. Fail with `✗`, naming what is missing or extra.
  5. Print a `·` line naming the Oxlint version (`"$root/node_modules/.bin/oxlint" --version`). It borrows holdline's Oxlint, as the script already borrows holdline's tsc.
- The phase cannot run `verify.sh`: it needs `pnpm build` and npm's registry. CI's package job runs it on the pull request. Read the script through once more after editing, for quoting and for `set -e` traps.
- Write `src/cli/typeEscapesDoor.test.ts` as `src/contracts/door.test.ts` does:
  1. Build the package into a temporary folder with `buildPackage` from `src/contracts/testing/builtPackage.ts`.
  2. Make an `app` folder whose `node_modules/@lbdremy/holdline` is a link to the built package, holding the probe and an `.oxlintrc.json` that names `@lbdremy/holdline/oxlint-plugin` and the four rules.
  3. Run holdline's `node_modules/.bin/oxlint -f json probe.ts` there, with no shell.
  4. Expect exactly one diagnostic of each code.
  5. Remove the folder afterwards.
- Write `src/cli/typeEscapesCounting.test.ts` as `src/cli/oxlintRealOxlint.test.ts` does, using `fixtureRepository`, `pointOriginMainAt` and `runHoldline`. Each fixture's `.oxlintrc.json` loads the plugin from its absolute source path, so the plugin's own file is not part of the fixture's lint, and sets the four rules to `error`. Cases:
  - ac-check-past: commit an empty baseline and point `origin/main` at it. Add a written predicate in `src/core/parse.ts`. `holdline oxlint check --base origin/main` then exits 1 and lists `src/core/parse.ts  type-escapes/no-type-predicate  diagnostic  0 → 1` under `✗ past the baseline`.
  - ac-directive-counted: put `// oxlint-disable-next-line type-escapes/no-ambient-value` above a `declare const`. The check fails with `type-escapes/no-ambient-value` of kind `line` past the baseline.
  - ac-raise: with two written predicates in `src/a.ts`, `holdline oxlint raise --reason "…"` writes one `type-escapes/no-type-predicate` entry for `src/a.ts`, with the count 2 and that reason.
- holdline's counting code does not change (spec non-goal). If a counting test fails because holdline miscounts a plugin rule, record it in the handoff rather than changing `src/core/oxlint/**`.

### Planned files to create

- `src/cli/typeEscapesDoor.test.ts`
- `src/cli/typeEscapesCounting.test.ts`

### Planned files to edit

- `scripts/package/verify.sh`

### Optional files that may be edited

- `src/cli/testing/typeEscapes/samples.ts`
- `src/contracts/testing/builtPackage.ts`

### Boundary contracts

Consumer: a dependent project's Oxlint resolves `@lbdremy/holdline/oxlint-plugin` through the installed manifest's `exports`. Producer: the package, through `./dist/cli/typeEscapes.composition.js`, which needs nothing installed but the package itself. Consumer: `holdline oxlint check` and `raise` read the plugin's diagnostics as `type-escapes/<rule>` from code `type-escapes(<rule>)`, with no change to the reader.

### Test strategy

- the compiled plugin, resolved by its package name from a dependent's node_modules, reports exactly one diagnostic of each rule on the probe — medium · smoke · the four codes type-escapes(<rule>), once each · in-phase · ac-export-loads
- in an empty project that installs the packed tarball, Oxlint run without --type-aware and without oxlint-tsgolint loads @lbdremy/holdline/oxlint-plugin and reports one diagnostic of each rule on the probe, and the verification fails when one is missing — large · smoke · verify.sh's count of each code · in-phase · ac-export-loads
- the installed manifest exports ./json/*, ./knip-reporter, ./oxlint-plugin and ./schemas and depends on commander, effect, jsonc-parser and oxc-parser only — large · example · verify.sh's manifest check · in-phase · ac-manifest
- a written predicate added to src/core/parse.ts past an empty baseline makes holdline oxlint check --base origin/main exit 1 and list it under past the baseline as type-escapes/no-type-predicate diagnostic 0 → 1 — medium · example · holdline's exit code and rendered line · in-phase · ac-check-past
- an oxlint-disable-next-line naming type-escapes/no-ambient-value above a declare const fails the check with that rule of kind line past the baseline — medium · example · holdline's past list · in-phase · ac-directive-counted
- two written predicates in src/a.ts are raised as one type-escapes/no-type-predicate entry of count 2 with the given reason — medium · example · the oxlint-baseline.json raise writes · in-phase · ac-raise

### Implementation order

1. Write the counting tests (they need only the plugin from source).
2. Write the test that loads the compiled plugin by its package name.
3. Edit `scripts/package/verify.sh`: the manifest, the import check, then the Oxlint step.

### Excluded scope

- Any change to how `holdline oxlint` reads a report or counts a rule.
- Running `scripts/package/verify.sh` inside the phase (it needs the registry).
- The rule pages, the wiring command and the docs.

### Verification

`pnpm test src/cli/typeEscapesDoor.test.ts src/cli/typeEscapesCounting.test.ts` passes. Read `scripts/package/verify.sh`'s diff for a probe step that fails, naming the code, when a rule's diagnostic is missing or extra. CI's package job proves it on the pull request.

### Expected handoff content

- How the compiled plugin was resolved in the test: the link layout, and Oxlint's resolver's behaviour.
- The exact `verify.sh` lines added, and the Oxlint version they print.
- The rendered check lines the counting tests assert.
- Any counting surprise.
- Any deviation from the planned files, with its reason.

### Commit subject

`test(type-escapes): prove the installed plugin and holdline's counting of it`

### Commit body

The package verification now expects the fourth export, ./oxlint-plugin. It runs holdline's pinned Oxlint in the scratch project, with jsPlugins naming the installed export, on the probe file, and requires one diagnostic of each type-escapes rule without --type-aware or oxlint-tsgolint.

A gate test loads the compiled plugin by its package name. Further tests show holdline oxlint check and raise count the plugin's diagnostics and directives as type-escapes/<rule>, like any other rule's.

---

## phase-03 — Each rule's page, generated from its samples {#phase-03-rule-pages}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

`pnpm gen:type-escapes-docs` writes `docs/type-escapes/<rule>.md` for each of the four rules. Each page shows every form the rule refuses beside its escape-free counterpart, with the message Oxlint reports on it, and every example comes from a sample. A page that differs from what the generator writes fails the tests, naming the page and the command.

### Detailed instructions

- Write `src/cli/testing/typeEscapes/rulePages.ts` with two functions:
  - A pure `rulePage(…)`: from a rule, its samples' texts and the plugin's diagnostics on them, it returns the page's Markdown.
  - `freshRulePages()`: it lists the samples with phase-01's helper `src/cli/testing/typeEscapes/samples.ts` and runs `runPlugin` over the failing samples, without `--type-aware`. It returns `{ file: "docs/type-escapes/<rule>.md", text }` for each of the four rules.
- The page format, exactly:
  1. A first line `<!-- Generated from the samples of type-escapes/<rule> — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->`, then an empty line.
  2. `# type-escapes/<rule>`, then the rule's `meta.docs.description`, imported from the plugin's default export in `src/cli/typeEscapes.composition.ts`.
  3. For each failing sample, in file-name order:
     - `## <its title>`: the first comment line, without `// ` and without the final period;
     - `Refused:`, then a `ts` code block holding the sample's text after its leading comment block;
     - each message the plugin reports on the sample, as a `> ` line, in line order;
     - either `Written without the escape:` and the counterpart's code block, or the sample's `No escape-free form:` sentence.
  4. A `## Not reported` section, with each passing sample that has no failing namesake as `### <title>` and its code block.

  Show `.d.ts` samples as `ts`. Throw on a sample that holds a triple backtick. End the page with one newline.
- Write `src/cli/testing/typeEscapes/writeRulePages.ts`, the entry of `pnpm gen:type-escapes-docs`. It takes no argument, reads no environment, and writes the four pages, like `src/contracts/testing/writeJsonSchemas.ts`. Add the script `"gen:type-escapes-docs": "tsx src/cli/testing/typeEscapes/writeRulePages.ts"` to `package.json`, after `gen:reference`.
- Run `pnpm gen:type-escapes-docs` to write the four pages, and commit them. Never write or edit a page by hand. `docs/` is outside oxfmt's reach (`.oxfmtrc.json` ignores it), so the committed page is exactly the generator's text.
- Write `src/cli/typeEscapesPages.test.ts`:
  - Each committed page equals `freshRulePages()`'s text. The failure message is exactly `docs/type-escapes/<rule>.md is stale: run pnpm gen:type-escapes-docs`, as `src/cli/main.test.ts` words its staleness.
  - Every code block of every page is the text of a sample after its leading comment.
  - Each failing sample's messages appear on its rule's page.
  - `package.json`'s `gen:type-escapes-docs` is that one line.
  - Small cases of `rulePage` on hand-made sample sets: a counterpart, a `No escape-free form:` reason, and the `Not reported` section.
- The site's sidebar is phase-06's. The pages carry no link, so the site's dead-link check stays quiet.

### Planned files to create

- `src/cli/testing/typeEscapes/rulePages.ts`
- `src/cli/testing/typeEscapes/writeRulePages.ts`
- `src/cli/typeEscapesPages.test.ts`
- `docs/type-escapes/no-type-predicate.md`
- `docs/type-escapes/no-assertion-function.md`
- `docs/type-escapes/no-ambient-value.md`
- `docs/type-escapes/no-definite-assignment.md`

### Planned files to edit

- `package.json`

### Optional files that may be edited

- `src/cli/testing/typeEscapes/samples.ts`

### Boundary contracts

Consumer: the generator and its staleness test. Producer: phase-01's `src/cli/testing/typeEscapes/samples.ts` (samples listing, `runPlugin`) and the plugin's default export (each rule's `meta.docs.description`). Producer: the pages under `docs/type-escapes/`, which phase-06's docs page and the site link to by rule name.

### Test strategy

- each rule's page shows each failing sample's code beside its counterpart's, with the messages Oxlint reports on it, and every code block of the page is the text of a sample — medium · example · the samples' texts after their leading comments and the plugin's report · in-phase · ac-rule-page
- a committed page that differs from the generator's text fails the tests with `docs/type-escapes/<rule>.md is stale: run pnpm gen:type-escapes-docs` — medium · example · the page freshly rendered from the current samples · in-phase · ac-rule-page-stale
- a failing sample without counterpart is rendered with its `No escape-free form:` reason, and a passing sample with no failing namesake is listed under Not reported — small · example · pages rendered from hand-made sample sets · in-phase
- package.json runs the generator as gen:type-escapes-docs — small · example · the script line tsx src/cli/testing/typeEscapes/writeRulePages.ts · in-phase

### Implementation order

1. Write the pure `rulePage` and its small tests.
2. Write `freshRulePages` on phase-01's helper.
3. Write the entry and the `package.json` script.
4. Run `pnpm gen:type-escapes-docs` and write the staleness test.

### Excluded scope

- The docs page `docs/type-escapes.md`, the site's sidebar and the release notes (phase-06).
- Any change to a sample's text or expectation, unless the handoff explains it.
- Formatting `docs/` with oxfmt.

### Verification

`pnpm test src/cli/typeEscapesPages.test.ts` passes on the committed pages. Running `pnpm gen:type-escapes-docs` again leaves `git status` clean.

### Expected handoff content

- The page format as written, with one rendered section quoted.
- The exports of `rulePages.ts`.
- How long the generator's Oxlint run takes.
- Any deviation from the planned files, with its reason.

### Commit subject

`feat(type-escapes): generate each rule's page from its samples`

### Commit body

Add pnpm gen:type-escapes-docs, which writes docs/type-escapes/<rule>.md for the four rules. Each page shows every refused form beside its escape-free counterpart, with the message Oxlint reports on it, and every code block is taken from a sample. A test fails, naming the page and the command, when a committed page differs from what the generator writes.

---

## phase-04 — holdline's own type predicates, outside the copy {#phase-04-own-predicates}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

holdline's code outside the phax copy and the protected tests holds no construct the plugin reports. `isUnknownFact` and `isOwnKey` are written without a written type predicate, and every public type and behaviour stays as it was. What is left is for the maintainer's raise once the plugin is wired.

### Detailed instructions

- `src/contracts/format.ts` `isUnknownFact` is exported through `@lbdremy/holdline/schemas` (`src/contracts/index.ts`) and documented in `docs/formats.md`. Its public type must stay `(value: unknown) => value is UnknownFact`, so a dependent still narrows with it. Write it without a predicate written on a function with a body. Two ways:
  - a decoder's own predicate: `Schema.is` of a schema of the unique symbol (check what Effect 4 in `node_modules/effect` offers, such as `Schema.UniqueSymbol`);
  - an arrow the compiler infers, typed by a function-type annotation, which the compiler checks the arrow against.

  Pick the one the compiler checks with no escape. `src/contracts` may import `effect` at run time.
- `src/contracts/formats.ts` `isOwnKey` narrows `format` to a key of `written` in `parseDocument`. Rewrite it without a predicate if an escape-free form exists, such as looking the format up among `written`'s entries while keeping `parseDocument`'s result type. Use no `as` and loosen no type. If no such form exists, leave it as it is, keep it out of this phase's test, and name it in the handoff for the maintainer's raise.
- Leave alone the copy under `src/commands/**` (q-occurrences) and the protected `wirings.test.ts` and `src/contracts/history.test.ts` (q-protected-predicates).
- In `src/contracts/formats.test.ts`, add `expectTypeOf(isUnknownFact).guards.toEqualTypeOf<UnknownFact>()` beside the existing cases.
- In `src/cli/typeEscapes.test.ts`, add a case that runs phase-01's `runPlugin` over `src/contracts/format.ts` and `src/contracts/formats.ts` and expects no diagnostic of the plugin. If `isOwnKey` stays, the case covers `format.ts` alone.
- Change no behaviour. The existing formats tests and `src/contracts/door.test.ts` must pass unchanged.

### Planned files to create

- (none)

### Planned files to edit

- `src/contracts/format.ts`
- `src/contracts/formats.ts`
- `src/contracts/formats.test.ts`
- `src/cli/typeEscapes.test.ts`

### Optional files that may be edited

- `src/contracts/index.ts`
- `docs/formats.md`

### Boundary contracts

Producer: `@lbdremy/holdline/schemas` exports `isUnknownFact`. Consumers are dependents that narrow an upgraded value's unknown marker with it. The stable shape is `(value: unknown) => value is UnknownFact`, unchanged.

### Test strategy

- isUnknownFact still narrows an unknown value to UnknownFact and answers as before — small · example · expectTypeOf(isUnknownFact).guards and the existing formats tests · in-phase
- parseDocument still parses each written format and refuses a $schema naming a format holdline does not write — small · example · the existing formats and door tests · in-phase
- src/contracts/format.ts and src/contracts/formats.ts hold no construct the plugin reports — medium · example · an empty plugin report over the two files · in-phase

### Implementation order

1. Rewrite `isUnknownFact` and add its type test.
2. Rewrite `isOwnKey`, or record why it stays.
3. Add the plugin case over the two files.

### Excluded scope

- The phax copy under `src/commands/**`, including `renameTodo.ts`'s ambient `rename`.
- `wirings.test.ts` and `src/contracts/history.test.ts` (protected).
- Any change to a format's shape, stamp or frozen module.

### Verification

`pnpm test src/contracts src/cli/typeEscapes.test.ts` passes, and `pnpm typecheck` passes with `isUnknownFact`'s declared type unchanged. Check this in the type test: `src/contracts/index.ts` still exports it.

### Expected handoff content

- The form each rewrite took.
- Whether `isOwnKey` stayed, and why.
- The full list of occurrences still left for the maintainer's raise: the copy's, the two protected tests', and `isOwnKey` if it stayed.
- Any deviation from the planned files, with its reason.

### Commit subject

`refactor(contracts): write isUnknownFact and isOwnKey without a type predicate`

### Commit body

The type-escapes plugin refuses a written type predicate, which the compiler takes on trust. isUnknownFact now gets its narrowing from a form the compiler checks, keeping its public type; isOwnKey is rewritten the same way where an escape-free form exists. Behaviour is unchanged. The phax copy and the protected tests are left for the maintainer's raise once the plugin is wired.

---

## phase-05 — The wiring command, pnpm wire:type-escapes {#phase-05-wiring}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** Stronger than the default: the phase designs the wiring's states and a layout-keeping JSONC edit of arrays and nested objects that no code shows yet. It also orchestrates Oxlint and raise across scratch repositories.

The maintainer runs `pnpm wire:type-escapes` once, after the merge. The command turns the plugin on in `.oxlintrc.json`, keeping its comments and layout: the plugin loaded from source, its four rules as `error`, and an override turning them off on the samples. It then raises what the code still has into `oxlint-baseline.json`, for the maintainer to reason, format and commit. It commits nothing. It refuses a half-wired configuration, says so when holdline is already wired, and is tested only in scratch repositories.

### Detailed instructions

- Write `src/adapters/engines/oxlintConfig.ts`, pure functions over a `.oxlintrc.json`'s text, read with comments and trailing commas.
  - `wiringOf(text)` returns `unwired`, `wired`, `partial` (listing what is present and what is missing) or `unreadable` (with the reason). The wiring has three parts:
    1. the plugin loaded: `jsPlugins` holds `./src/cli/typeEscapes.composition.ts` or `@lbdremy/holdline/oxlint-plugin`;
    2. each of the four `type-escapes/*` rules set to `"error"`;
    3. an `overrides` element whose `files` is exactly `["src/cli/testing/typeEscapes/samples/**"]` and whose `rules` set the four rules to `"off"`.
  - `unwired` means none of these parts and no `type-escapes/` rule named anywhere. `wired` means all three, exactly. Anything else is `partial` (q-wire-partial), including a rule at another severity and a narrowed override.
- `wire(text)` returns the text with three insertions:
  1. `"jsPlugins": ["./src/cli/typeEscapes.composition.ts"]`, right after the `plugins` member, or at the root's end when there is none.
  2. The four rules as `"error"`, appended at the end of `rules`.
  3. An `overrides` element, appended last, preceded by the comment line `// The samples show each rule's failing forms on purpose; their own tests hold them.`

  The edit only inserts text and keeps every comment, the indentation, the line ending and any trailing comma. Reuse the layout-keeping append of `src/adapters/engines/jsonc.ts` by exporting what it needs, and amend that file's header, which says it is the only module importing `jsonc-parser`. Keep both modules under 300 lines.
- Write `src/cli/testing/typeEscapes/wire.ts`, the entry of `pnpm wire:type-escapes`. Add `"wire:type-escapes": "tsx src/cli/testing/typeEscapes/wire.ts"` to `package.json`. It works on the repository at `process.cwd()`, which pnpm sets to holdline's root:
  1. Read `.oxlintrc.json`. When it is unreadable, exit 2, naming why.
  2. When it is `wired`, print `✓ already wired: .oxlintrc.json loads the type-escapes plugin; nothing changed` and exit 0, writing nothing.
  3. When it is `partial`, print `✗` naming what is there and what is missing, and that the hand edit is to be completed or removed before running again. Exit 2, writing nothing.
  4. When it is `unwired`, write the wired text and print `✓ .oxlintrc.json: the type-escapes plugin on, its four rules as errors, off on the samples`.
  5. Run, with no shell, the Oxlint of holdline's own checkout (`node_modules/.bin/oxlint`, resolved from this script's location) with `--type-aware --report-unused-disable-directives-severity=error -f json .` in the target. Pipe its stdout into holdline from source: `process.execPath --import tsx <checkout>/src/cli/main.ts oxlint raise`, in the target, with no `--reason`, so the added entries take `debt`. Forward raise's output.
  6. Print `Read each entry, give a reason where `debt` is not the truth, then format and commit .oxlintrc.json and oxlint-baseline.json. Nothing was committed.`

  When raise exits 0 or 1 (1 means it wrote the baseline but a directive names no rule), keep both files and exit with raise's code. Any other exit means raise wrote nothing: put `.oxlintrc.json` back byte for byte, forward raise's message and exit with its code. The command runs no git command that writes, and never stages or commits.
- Write `src/cli/testing/typeEscapes/unwiredOxlintrc.jsonc`, a byte copy of `.oxlintrc.json` as it is at the phase's base, with the maintainer's pre-run override. The wiring tests read it in place of the live file, so they still hold after the maintainer wires holdline.
- Write `src/adapters/engines/oxlintConfig.test.ts` (small):
  - a table of configurations and the state `wiringOf` gives each;
  - `wire` on several layouts: with and without `plugins`, an empty `rules`, no `overrides`, a trailing comma, CRLF, and a comment on the last line;
  - a fast-check property on a fixed seed: over generated configurations, the original lines stay a subsequence of the output, and the output decodes to the original plus the three parts;
  - running `wiringOf` on `wire`'s output gives `wired`.
- Write `src/cli/testing/typeEscapes/wire.test.ts` (medium). Each case builds a scratch git repository in a temporary folder holding:
  - the fixture as `.oxlintrc.json`;
  - `tsconfig.json` copied;
  - a `.gitignore` naming `node_modules`;
  - `node_modules` linked to holdline's;
  - `src/cli/typeEscapes.composition.ts` and the samples copied;
  - a committed empty baseline (`holdline.write("oxlint-baseline", { entries: [] })`).

  The case then runs `wire.ts` there, with `process.execPath --import tsx`. Cases:
  - ac-wire-writes and ac-self-on: the configuration loads the plugin from source, has the four rules as `error`, and the samples' override is the only one turning a type-escapes rule off. Every line of the configuration before is still there, in order.
  - ac-wire-raise: with two written predicates in `src/a.ts`, the baseline gets one `type-escapes/no-type-predicate` entry for `src/a.ts`, with count 2 and reason `debt`, and no entry for a sample. The output tells the maintainer to give reasons, format and commit.
  - ac-wire-no-commit: `HEAD` is unchanged, and `git status --porcelain` lists only the two files.
  - ac-wire-idempotent: a second run exits 0, says already wired, and leaves both files byte for byte.
  - Partial: a partial configuration is refused with exit 2, and nothing changes.
  - Refused raise: when the baseline is not committed, raise refuses and `.oxlintrc.json` is back byte for byte.
  - ac-self-clean: copy holdline's whole `src/` into the scratch repository, run the wiring and commit the raise. `holdline oxlint check --base HEAD` then exits 0, no entry names a sample, and no `oxlint-disable` comment in the copy names a `type-escapes/` rule. Record the raised entries in the handoff.
  - `package.json`'s script line.

  Give the slow cases their own timeout, which vitest allows per test.
- Never run the wiring on holdline's own repository (ac-wire-scratch-only):
  - The helper that runs `wire.ts` throws unless its working directory is under `os.tmpdir()`.
  - The suite reads the bytes of holdline's own `.oxlintrc.json` and `oxlint-baseline.json` before it starts, and checks them after it ends.

  Split the tests into a second file if one would pass 300 lines.

### Planned files to create

- `src/adapters/engines/oxlintConfig.ts`
- `src/adapters/engines/oxlintConfig.test.ts`
- `src/cli/testing/typeEscapes/wire.ts`
- `src/cli/testing/typeEscapes/wire.test.ts`
- `src/cli/testing/typeEscapes/unwiredOxlintrc.jsonc`

### Planned files to edit

- `src/adapters/engines/jsonc.ts`
- `package.json`

### Optional files that may be edited

- `src/cli/testing/typeEscapes/wireSelf.test.ts`
- `src/cli/testing/typeEscapes/samples.ts`
- `src/adapters/engines/jsonc.test.ts`
- `src/adapters/testing/fixtureRepository.ts`

### Boundary contracts

Consumer: the wiring entry, in the `tests` scope. Producer: `src/adapters/engines/oxlintConfig.ts`, in `adapters.engines`, the only scope allowed `jsonc-parser`. The stable shape is `wiringOf(text)` → `unwired | wired | partial { present, missing } | unreadable { message }`, plus `wire(text)` → text. Consumer: the entry pipes Oxlint's report into `holdline oxlint raise`, from source and unchanged, and reads raise's exit code and output.

### Test strategy

- an unwired configuration is wired, a wired one is left as it is, and each partial one (the plugin without a rule, a rule without the plugin, a rule at another severity, the override missing or narrowed) is refused, naming what is there and what is missing — small · table · the table of each configuration and its outcome · in-phase
- wiring only inserts: every line of the configuration stays, in order, and the result decodes to the original plus the plugin, the four rules as error and the samples' override — small · property · the original lines as a subsequence and the decoded object, on a fixed fast-check seed · in-phase
- in a scratch repository holding the fixture copy of holdline's .oxlintrc.json, the plugin's source and the samples, the command loads the plugin, sets the four rules to error and writes the samples' override, keeping every comment and line — medium · smoke · the edited .oxlintrc.json decoded, and the original lines · in-phase · ac-wire-writes
- once wired, the configuration's jsPlugins loads ./src/cli/typeEscapes.composition.ts, the four rules are error and the only override turning one off is the samples' — medium · example · the decoded configuration · in-phase · ac-self-on
- with two written predicates in src/a.ts, the command raises one type-escapes/no-type-predicate entry for src/a.ts of count 2 with the reason debt, none for a sample, and tells the maintainer to give reasons, format and commit — medium · smoke · the written oxlint-baseline.json and the command's output · in-phase · ac-wire-raise
- HEAD is unchanged after the command and git status shows only .oxlintrc.json and oxlint-baseline.json modified — medium · example · git rev-parse HEAD and git status --porcelain · in-phase · ac-wire-no-commit
- a run in an already wired repository exits 0, says it is already wired and leaves both files byte for byte — medium · example · the files' bytes before the run · in-phase · ac-wire-idempotent
- a refused raise leaves .oxlintrc.json byte for byte as before and the command exits with raise's code — medium · example · the bytes before the run and raise's exit code · in-phase
- in a scratch copy of holdline's whole src, wired and its raise committed, holdline oxlint check --base HEAD passes, no entry names a sample and no oxlint-disable comment names a type-escapes rule — medium · smoke · holdline's exit 0 and the baseline's entries · in-phase · ac-self-clean
- the tests leave holdline's own .oxlintrc.json and oxlint-baseline.json byte for byte, and every run of the command has a temporary folder as its working directory — medium · example · the two files' bytes before the suite · in-phase · ac-wire-scratch-only
- package.json runs the command as wire:type-escapes — small · example · the script line tsx src/cli/testing/typeEscapes/wire.ts · in-phase

### Implementation order

1. Export the layout-keeping append from `jsonc.ts`.
2. Write `oxlintConfig.ts` (`wiringOf`, then `wire`) and its small tests.
3. Write the fixture copy of `.oxlintrc.json`.
4. Write `wire.ts` and the `package.json` script.
5. Write the scratch-repository tests, ending with the full-source smoke.

### Excluded scope

- Running the command on holdline's own repository, and any edit to `.oxlintrc.json` or `oxlint-baseline.json`.
- Completing a partial wiring (q-wire-partial decided refuse).
- A command that writes the plugin into another project's configuration (the ROADMAP's strictest configurations).
- Any change to `holdline oxlint raise`.

### Verification

`pnpm test src/adapters/engines src/cli/testing/typeEscapes` passes. `git status` in the main checkout after the tests shows holdline's `.oxlintrc.json` and `oxlint-baseline.json` untouched. The phase's diff touches neither file.

### Expected handoff content

- The command's exact output in each state.
- The exit codes.
- The functions `jsonc.ts` now exports.
- The entries the full-source smoke raised on the copy of holdline's code, which is what the maintainer will read after running the command.
- The slow tests' durations.
- Any deviation from the planned files, with its reason.

### Commit subject

`feat(type-escapes): add pnpm wire:type-escapes, which turns the plugin on for holdline`

### Commit body

The maintainer runs pnpm wire:type-escapes once, after the merge. It writes the plugin into .oxlintrc.json, keeping its comments and layout: loaded from source, its four rules as errors, off on the samples. It then raises what the code still has into oxlint-baseline.json with the reason debt, and commits nothing.

It refuses a configuration that holds part of the wiring, and says so and changes nothing when holdline is already wired. Its tests run it only in scratch repositories, on a fixture copy of holdline's configuration.

---

## phase-06 — The docs page, the release notes and the site {#phase-06-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** medium

A maintainer of a project that Oxlint lints and holdline holds learns, from `docs/type-escapes.md`, how to turn the four rules on, accept what the code has with `raise`, and remove each construct. The agent working in that project learns the same. The release notes and the site point to the page and to the generated rule pages.

### Detailed instructions

- Write `docs/type-escapes.md`, 'Refusing the type escapes Oxlint does not see', for the reader §11 names, in the plain second-person voice of `docs/oxlint.md`. Cover, in order:
  - what each rule reports, linking `type-escapes/<rule>.md`;
  - turning it on, with the spec's normative `.oxlintrc.json` block;
  - accepting today's code with `{ oxlint --type-aware -f json . || true; } | holdline oxlint raise --reason "…"`;
  - rewriting `function isFact(u: unknown): u is Fact { … }` as `const isFact = Schema.is(Fact)`, then `holdline oxlint prune --base HEAD`;
  - that an accepted one is a baseline entry, not a directive, and that a whole kind of file is an `overrides` entry;
  - that the rules take no options, read syntax only, report the same with or without `--type-aware`, and need nothing but Oxlint and the package;
  - the Oxlint version the tests run on: read the exact version from `pnpm-lock.yaml`, and note that Oxlint's JS plugins are alpha and not semver;
  - what the plugin does not do: the spec's non-goals.
- In `docs/oxlint.md`, add one paragraph under 'Accept an exception', or a 'See also' line, pointing to `type-escapes.md`.
- In `docs/releases/0.2.0.md`, add one bullet for users: the plugin `@lbdremy/holdline/oxlint-plugin` and its four rules, the `.oxlintrc.json` lines, and the `raise` step, linking the page.
- In `site/rspress.config.ts`, add the page under 'How-to guides' (`{ text: "Type escapes", link: "/type-escapes" }`) and the four rule pages under 'Reference'. Keep the dead-link check passing: link with relative `.md` paths, as the other pages do.
- Write `src/cli/typeEscapesDocs.test.ts` (small). The page's `.oxlintrc.json` block names the export `package.json` declares and exactly the four rule names the plugin's default export defines. The release notes name the export.
- `docs/` is not formatted by oxfmt, and no generated page is edited by hand.

### Planned files to create

- `docs/type-escapes.md`
- `src/cli/typeEscapesDocs.test.ts`

### Planned files to edit

- `docs/oxlint.md`
- `docs/releases/0.2.0.md`
- `site/rspress.config.ts`

### Optional files that may be edited

- `README.md`

### Test strategy

- the docs page's .oxlintrc.json block names the export package.json declares and exactly the plugin's four rules, and the release notes name the export — small · example · package.json's exports and the plugin's rule names · in-phase

### Implementation order

1. Write `docs/type-escapes.md`.
2. Add the pointers in `docs/oxlint.md` and the release notes.
3. Add the sidebar entries.
4. Write the docs test.

### Excluded scope

- The generated rule pages (phase-03's generator writes them).
- ROADMAP.md: the item is ticked once the change lands.
- phax's adoption of the plugin (phax's own pull request after a release).

### Verification

`pnpm test src/cli/typeEscapesDocs.test.ts` passes, and `pnpm typecheck` covers `site/rspress.config.ts`. Across the whole run, `git diff --name-only origin/main...HEAD` lists neither `.oxlintrc.json` nor `oxlint-baseline.json` (ac-unwired-change).

### Expected handoff content

- The page's outline.
- The Oxlint version it names, and where it was read.
- The sidebar entries added.
- The run-wide check that `.oxlintrc.json` and `oxlint-baseline.json` are untouched.
- Any deviation from the planned files, with its reason.

### Commit subject

`docs(type-escapes): document the plugin, its rules and the raise step`

### Commit body

Add docs/type-escapes.md: how a project turns the four type-escapes rules on, accepts what its code has with holdline oxlint raise, and removes each construct. Point to it from docs/oxlint.md and the 0.2.0 release notes, and add it and the generated rule pages to the site's sidebar. A test holds the page's configuration block to the package's export and the plugin's rule names.
