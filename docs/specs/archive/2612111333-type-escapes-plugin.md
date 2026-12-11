---
status: Completed
date: 2026-12-11
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-11
  baseline: e5a58c1
---
# An Oxlint plugin that refuses the type escapes no Oxlint rule sees

## 1. Context

holdline lints itself with Oxlint 1.95 (package.json pins ^1.93.0), type-aware, every category but nursery as errors, and judges the report through `holdline oxlint check` against `oxlint-baseline.json`, which is empty today. The type escapes Oxlint has rules for are closed: a narrowing `as` (typescript/no-unsafe-type-assertion, and consistent-type-assertions set to `never`), the non-null `!` (typescript/no-non-null-assertion), `any` (typescript/no-explicit-any and the no-unsafe-* rules) and the compiler's comments (typescript/ban-ts-comment).

Some constructs make the same unchecked claim in another syntax, and no Oxlint rule reports them. A written type predicate, `(value: unknown): value is Dictionary`, is trusted as soon as the body returns a boolean. An assertion function, `asserts value is T`, is trusted as soon as it does not throw. An ambient value, `declare const rename: (...) => ...`, is trusted with no value behind it (holdline has one, in src/commands/testing/renameTodo.ts). A definite-assignment `!` (`let x!: T`, `field!: T`) is trusted to be set before it is read. holdline's code holds 34 written predicates, tests and the phax copy under src/commands/** included; several are filter callbacks (`(id): id is number => id !== undefined`) that the compiler would infer by itself.

Oxlint loads JS plugins named under `jsPlugins` in `.oxlintrc.json`; their diagnostics carry the code `<plugin>(<rule>)`, which holdline already reads as `<plugin>/<rule>`, and a directive that turns one off is a line or file entry like any other. Oxlint's JS plugin API is alpha and offers no parser services at 1.95: a JS plugin rule sees the syntax tree and its scopes, never types. The package exposes three exports (`./schemas`, `./json/*`, `./knip-reporter`), and `scripts/package/verify.sh` installs the packed tarball into an empty project and requires exactly those three and exactly four runtime dependencies. `holdline oxlint raise` (landed with baseline-raise) accepts at once what a project's code has after it turns a rule on.

Ground read:

- `docs/briefs/type-escapes-plugin.md` — The brief: the constructs, what is settled, the open questions, what is out of scope.
- `.oxlintrc.json` — Every category but nursery as errors; the type escapes Oxlint has rules for are closed (consistent-type-assertions never, ban-ts-comment); no jsPlugins today; src/commands/** is the phax copy, which keeps the type escapes closed.
- `package.json` — Exports ./schemas, ./json/*, ./knip-reporter; four runtime dependencies; oxlint ^1.93.0 and oxlint-tsgolint as devDependencies; the lint script pipes oxlint into holdline oxlint check from source.
- `node_modules/oxlint/package.json` — Oxlint 1.95.0 installed; it exports ./plugins-dev for JS plugin types.
- `node_modules/oxlint/dist/plugins-dev.d.ts` — A JS plugin's SourceCode carries parserServices, documented as 'Oxlint does not offer any parser services': a JS plugin rule sees syntax and scopes, never types.
- `node_modules/oxlint/configuration_schema.json` — jsPlugins at the top level and per override; JS plugins are in alpha and not subject to semver.
- `docs/oxlint.md` — How holdline counts: a diagnostic's code plugin(rule) becomes plugin/rule, a directive is a line or file entry, raise accepts what the code has after a rule is turned on.
- `src/core/oxlint/report.logic.ts` — The rule spelling regex accepts a hyphenated plugin name such as type-escapes(no-type-predicate).
- `scripts/package/verify.sh` — Packs, installs into an empty project, checks the manifest (exactly four dependencies, exactly three exports) and runs each door; it already borrows holdline's own tsc.
- `ROADMAP.md` — The type-escapes-plugin item, 'The copy's remaining hidden assertions' (overloads looser than their signatures) and 'Strictest configurations, written by holdline'.
- `AGENTS.md` — No as, no !, no any; no comment that silences a checker; the tools' configurations and the baselines are protected paths, and only the maintainer adds a baseline entry.

## 2. Problem

The guardrail "no way out of the type checker" is held only where Oxlint has a rule. A written predicate whose body checks less than it claims narrows a value to a type it does not have, and the compiler, the linter and holdline all stay silent: nothing counts it, nothing names it, and nothing stops an agent from adding the thirty-fifth. An assertion function, an ambient value and a definite-assignment `!` are the same claim in other syntaxes. So an agent barred from `as` can write `(x): x is T => true` instead, and the baseline, which is meant to hold every accepted exception by name with its reason, holds none of them. phax has the same escapes and no rule for them either.

## 3. Product goal

holdline ships, as an export of its package, an Oxlint JS plugin whose rules report each written type predicate, assertion function, ambient value and definite-assignment `!`, so that a project that turns it on sees these claims as diagnostics, and holdline counts them as it counts every other rule: refused by default, accepted only by name in the baseline, with a reason. The change also ships the command that turns the plugin on for holdline itself, which the maintainer runs once the change has merged, with each occurrence fixed in the change or accepted by the maintainer; and phax can take the plugin from a release.

> A claim the compiler does not check is a finding: it is fixed in the code or accepted by name in the baseline, never left uncounted.

## 4. Terminology

- **type escape** — A construct by which the code states a type the compiler takes on trust instead of checking: an `as`, a non-null `!`, an `any`, a compiler comment, and the four constructs this plugin reports.
- **written type predicate** — A return type of the form `x is T` or `this is T` written in the linted source on a function, method or arrow function that has a body. A predicate the compiler infers (an arrow with no return type) or that a library function returns (`Schema.is(X)`) is not written.
- **assertion function** — A function, method or arrow function with a body whose written return type is `asserts x`, `asserts x is T`, `asserts this` or `asserts this is T`.
- **ambient value** — A variable, function, class or enum declared in an ambient context (a `declare` modifier, a `declare global`, `declare module` or `declare namespace` block, or a `.d.ts` file), and a class field with the `declare` modifier. A type, interface or type-only augmentation is not an ambient value.
- **definite-assignment `!`** — The `!` after a variable's or class field's name before its type annotation (`let x!: T`, `field!: T`), which tells the compiler the value is set before it is read.
- **the plugin** — The Oxlint JS plugin holdline ships, whose name is `type-escapes` and whose rules are `no-type-predicate`, `no-assertion-function`, `no-ambient-value` and `no-definite-assignment`.
- **probe file** — A source file written by the package verification that holds one occurrence of each construct the plugin reports.
- **sample** — A TypeScript file of holdline's repository that shows one form a rule of the plugin reads: a failing sample is one the rule reports, a passing sample one it does not. Each rule has its own set.
- **counterpart** — The passing sample that writes the same thing as a failing sample without the escape, paired with it by file name.
- **expectation** — The record, per rule, of each of its samples and the diagnostics the rule reports on it: the lines it reports for a failing sample, none for a passing one.
- **rule page** — The generated docs page of one rule of the plugin, built from its samples.
- **wiring command** — The committed command of holdline's repository that turns the plugin on in holdline's own `.oxlintrc.json` and runs `holdline oxlint raise`; the maintainer runs it once the change has merged. A repository is wired when its `.oxlintrc.json` loads the plugin.

## 5. Functional requirements

### 5.1 The plugin is an export of the package

The package SHALL expose the plugin at an export of its own, which a project names in the `jsPlugins` of its `.oxlintrc.json` and Oxlint loads from the installed package.

### 5.2 Rule names

The plugin SHALL be named `type-escapes` and SHALL define exactly the rules `no-type-predicate`, `no-assertion-function`, `no-ambient-value` and `no-definite-assignment`, so that each diagnostic's code reads `type-escapes(<rule>)` in Oxlint's report.

### 5.3 Written type predicates

WHEN a linted file holds a written type predicate THE `type-escapes/no-type-predicate` rule SHALL report one diagnostic at that return type.

### 5.4 Predicates the code does not write

IF a function's predicate is inferred by the compiler, or is a predicate a library function returns, or is written on a signature without a body (a function type, an interface or type-literal member), THEN the `type-escapes/no-type-predicate` rule SHALL report nothing for it.

### 5.5 Assertion functions

WHEN a linted file holds an assertion function THE `type-escapes/no-assertion-function` rule SHALL report one diagnostic at its `asserts` return type.

### 5.6 Ambient values

WHEN a linted file holds an ambient value THE `type-escapes/no-ambient-value` rule SHALL report one diagnostic per declared value.

### 5.7 Ambient types are not values

IF an ambient declaration declares only a type (a type alias, an interface, or a module or global augmentation that holds only types) THEN the `type-escapes/no-ambient-value` rule SHALL report nothing for it.

### 5.8 Definite-assignment `!`

WHEN a linted file holds a definite-assignment `!` THE `type-escapes/no-definite-assignment` rule SHALL report one diagnostic per variable or field that carries it.

### 5.9 Each diagnostic says what to do

Each diagnostic of the plugin SHALL name the construct it reports and say how to remove it or that an accepted one is a baseline entry, not a directive.

### 5.10 No type information needed

The plugin SHALL report the same diagnostics whether Oxlint runs with or without `--type-aware`, and SHALL need nothing from the project but Oxlint and the installed package.

### 5.11 No added dependency

The package SHALL ship the plugin without adding a runtime dependency to the four it has.

### 5.12 holdline counts the plugin like any rule

WHEN Oxlint's report holds a diagnostic of the plugin, or the code holds a directive that turns one of its rules off, THE `holdline oxlint` commands SHALL count it under the rule `type-escapes/<rule>` with the kind `diagnostic`, `line` or `file`, as they count every other rule.

### 5.13 holdline turns it on for itself through the wiring command

WHEN the maintainer runs the wiring command after the change has merged THE holdline repository's own lint SHALL load the plugin from source and run each of its four rules as an error on every file it lints, the phax copy and the tests included, except the samples, on which an `overrides` entry turns the four rules off.

### 5.14 holdline's occurrences are fixed or accepted

WHILE the plugin is on in holdline's own lint THE `pnpm lint` gate SHALL pass with each occurrence either removed from the code or held by an `oxlint-baseline.json` entry whose reason the maintainer wrote, and with no directive turning a rule of the plugin off.

### 5.15 The installed plugin is verified

The package verification SHALL run Oxlint in the scratch project, with `jsPlugins` naming the installed export, on a probe file, and SHALL fail unless the report holds one diagnostic of each of the four rules.

### 5.16 Each rule has its samples

Each rule of the plugin SHALL have its own set of samples, holding at least two failing samples and at least two passing samples.

### 5.17 The samples cover every form the rule reads

The failing samples of each rule SHALL cover every form the rule reports, and its passing samples every form it does not report: for `no-type-predicate`, a function declaration, an arrow, a method with `this is T` and a callback failing, and an inferred predicate, a decoder's own predicate, a plain boolean function and a bodyless signature passing; for `no-assertion-function`, a function declaration, a method with `asserts this` and an arrow with a bare `asserts x` failing, and a function that returns the decoded value and a bodyless signature passing; for `no-ambient-value`, a `declare const`, a `declare function`, a `declare` class field, a value in a `declare global` block and a value in a `.d.ts` file failing, and a type-only module augmentation and a `.d.ts` file of types only passing; for `no-definite-assignment`, a `let x!: T` and a class field `x!: T` failing, and a value set at its declaration, a field set in the constructor and an optional field passing.

### 5.18 Each failing sample shows the escape-free way

Each failing sample SHALL have a counterpart of the same file name among its rule's passing samples, or SHALL state in its leading comment why no escape-free form of it exists.

### 5.19 The samples compile

Each sample SHALL be a TypeScript file that `pnpm typecheck` checks under holdline's tsconfig, so that a sample that does not compile fails the checks.

### 5.20 The tests require exactly the expected diagnostics

WHEN the tests run Oxlint with the plugin on every sample THE tests SHALL fail unless each failing sample is reported by its own rule at exactly the lines of its expectation and by no other rule of the plugin, and each passing sample is reported by no rule of the plugin.

### 5.21 No sample without an expectation

IF a sample has no expectation, or an expectation names a sample that does not exist, THEN the tests SHALL fail and name it.

### 5.22 Each rule's page is generated from its samples

The rule page of each rule SHALL be written by a generator the repository runs as a `pnpm gen:` script, as it runs the command reference's, and SHALL show each failing sample beside its counterpart with the message the rule reports on it, every example of the page coming from a sample.

### 5.23 A stale rule page fails

IF a rule page differs from what the generator writes from the current samples THEN a test SHALL fail, naming the page and the command that regenerates it.

### 5.24 The change does not wire the plugin

The change SHALL leave holdline's `.oxlintrc.json` and `oxlint-baseline.json` as they are at its base, so that the plugin is not on in holdline's own lint when the change merges.

### 5.25 The wiring command turns the plugin on

WHEN the maintainer runs the wiring command in a repository that is not wired THE command SHALL write into `.oxlintrc.json`, keeping its comments and layout, the plugin under `jsPlugins`, its four rules as `error`, and the `overrides` entry that turns the four rules off on the samples.

### 5.26 The wiring command raises what remains

WHEN the wiring command has turned the plugin on THE command SHALL run `holdline oxlint raise` on Oxlint's report of the repository, so that each remaining occurrence is written into `oxlint-baseline.json` for the maintainer to read, give a reason where `debt` is not the truth, format and commit.

### 5.27 The wiring command commits nothing

The wiring command SHALL commit nothing and SHALL leave every file but `.oxlintrc.json` and `oxlint-baseline.json` as it found it.

### 5.28 Wiring twice changes nothing

IF the wiring command runs in a repository that is already wired THEN it SHALL change no file, say that the repository is already wired, and exit 0.

### 5.29 The wiring command is tested in a scratch project

The wiring command's tests SHALL run it in a scratch git repository and never on holdline's own repository.

## 6. Surface

### config: a project's .oxlintrc.json — normative

Summary: A project turns on the type-escapes rules by naming holdline's plugin in jsPlugins and setting each rule to error.

before:

    {
      "plugins": ["typescript"],
      "rules": {
        "typescript/no-unsafe-type-assertion": "error"
      }
    }

after:

    {
      "plugins": ["typescript"],
      "jsPlugins": ["@lbdremy/holdline/oxlint-plugin"],
      "rules": {
        "typescript/no-unsafe-type-assertion": "error",
        "type-escapes/no-type-predicate": "error",
        "type-escapes/no-assertion-function": "error",
        "type-escapes/no-ambient-value": "error",
        "type-escapes/no-definite-assignment": "error"
      }
    }

### package: @lbdremy/holdline/oxlint-plugin — indicative

Summary: A project loads holdline's Oxlint plugin from the package it already installs, with no other dependency.

before:

    "exports": {
      "./schemas": "./dist/contracts/index.js",
      "./json/*": "./json/*",
      "./knip-reporter": "./dist/cli/knipReporter.composition.js"
    }

after:

    "exports": {
      "./schemas": "./dist/contracts/index.js",
      "./json/*": "./json/*",
      "./knip-reporter": "./dist/cli/knipReporter.composition.js",
      "./oxlint-plugin": "./dist/…/typeEscapes.js"
    }

### cli: oxlint — indicative

Summary: Oxlint now reports a written type predicate, an assertion function, an ambient value and a definite-assignment `!`, each saying what to do instead.

before:

    $ oxlint src/format.ts
    Found 0 warnings and 0 errors.

after:

    $ oxlint src/format.ts
      × type-escapes(no-type-predicate): `value is UnknownFact` is a type predicate the compiler takes on trust.
        ╭─[src/format.ts:15:50]
     15 │ export function isUnknownFact(value: unknown): value is UnknownFact {
        ·                                                ───────────────────
        ╰────
      help: Decode instead (`const isUnknownFact = Schema.is(UnknownFact)`), or let the compiler infer it; an accepted one is an oxlint-baseline.json entry, not a directive.

    Found 0 warnings and 1 error.

### file: oxlint-baseline.json — normative

Summary: A maintainer accepts one of these constructs by name, as an entry of the rule `type-escapes/<rule>` with its reason.

    {
      "file": "src/commands/commander/run.ts",
      "rule": "type-escapes/no-type-predicate",
      "kind": "diagnostic",
      "count": 5,
      "reason": "phax's command library, copied: its predicates leave with the copy when the library is imported from phax."
    }

### cli: holdline oxlint check — normative

Summary: A new type predicate fails the check like any finding past the baseline, under its type-escapes rule.

    $ { oxlint --type-aware -f json . || true; } | holdline oxlint check --base origin/main
    ✗ past the baseline
      src/core/parse.ts  type-escapes/no-type-predicate  diagnostic  0 → 1

### config: holdline's own .oxlintrc.json — indicative

Summary: Once the maintainer has run the wiring command, holdline's lint runs the four type-escapes rules as errors on its own code, loading the plugin from source, and turns them off on the samples only.

before:

    "plugins": ["eslint", "typescript", "unicorn", "oxc", "import", "promise", "node", "vitest"],
    "rules": {
      "typescript/consistent-type-assertions": ["error", { "assertionStyle": "never" }],

after:

    "plugins": ["eslint", "typescript", "unicorn", "oxc", "import", "promise", "node", "vitest"],
    "jsPlugins": ["./src/…/typeEscapes.ts"],
    "rules": {
      "typescript/consistent-type-assertions": ["error", { "assertionStyle": "never" }],
      "type-escapes/no-type-predicate": "error",
      "type-escapes/no-assertion-function": "error",
      "type-escapes/no-ambient-value": "error",
      "type-escapes/no-definite-assignment": "error",
      …
    },
    "overrides": [
      …,
      {
        // The samples show each rule's failing forms on purpose; their own tests hold them.
        "files": ["src/…/typeEscapes/samples/**"],
        "rules": {
          "type-escapes/no-type-predicate": "off",
          "type-escapes/no-assertion-function": "off",
          "type-escapes/no-ambient-value": "off",
          "type-escapes/no-definite-assignment": "off"
        }
      }
    ]

### cli: pnpm wire:type-escapes — indicative

Summary: The maintainer turns the plugin on for holdline with one command after the change has merged, then reads, reasons, formats and commits what it wrote.

    $ pnpm wire:type-escapes
    ✓ .oxlintrc.json: the type-escapes plugin on, its four rules as errors, off on the samples
    ✓ raised oxlint-baseline.json from HEAD: the added with the reason `debt`
      src/commands/commander/run.ts  type-escapes/no-type-predicate  diagnostic  0 → 5
      …
      Read each entry, give a reason where `debt` is not the truth, then format and commit
      .oxlintrc.json and oxlint-baseline.json. Nothing was committed.

    $ pnpm wire:type-escapes
    ✓ already wired: .oxlintrc.json loads the type-escapes plugin; nothing changed

### file: the samples of each rule — indicative

Summary: A contributor sees each rule's failing and passing forms as real, compiling TypeScript files, each failing one beside its escape-free counterpart, with the diagnostics the rule is expected to report.

    src/…/typeEscapes/samples/noTypePredicate/
      expected.json
      fails/functionDeclaration.ts   passes/functionDeclaration.ts
      fails/arrow.ts                 passes/arrow.ts
      fails/method.ts                passes/method.ts
      fails/callback.ts              passes/callback.ts
                                     passes/plainBoolean.ts
                                     passes/bodylessSignature.ts

    // fails/functionDeclaration.ts
    export function isFact(value: unknown): value is Fact {
      return typeof value === "object";
    }

    // passes/functionDeclaration.ts
    export const isFact = Schema.is(Fact);

    // expected.json
    {
      "fails/functionDeclaration.ts": [3],
      "passes/functionDeclaration.ts": [],
      …
    }

### file: docs/type-escapes/<rule>.md — indicative

Summary: A reader of a rule's page sees each form the rule refuses beside the way to write it without the escape, with what the rule says, all taken from the samples.

    <!-- Generated from the samples of type-escapes/no-type-predicate — do not edit by hand. Regenerate with: pnpm gen:type-escapes-docs -->
    # type-escapes/no-type-predicate

    ## A function declaration

    Refused:

    ```ts
    export function isFact(value: unknown): value is Fact {
      return typeof value === "object";
    }
    ```

    > `value is Fact` is a type predicate the compiler takes on trust.

    Written without the escape:

    ```ts
    export const isFact = Schema.is(Fact);
    ```

### cli: pnpm gen:type-escapes-docs — indicative

Summary: A contributor regenerates every rule page from the samples with one command, and the tests name the command when a page is stale.

    $ pnpm gen:type-escapes-docs

    $ pnpm test
    ✗ docs/type-escapes/no-type-predicate.md is stale: run pnpm gen:type-escapes-docs

## 7. Non-goals

- Overloads whose implementation is looser than their signatures, array types that could be readonly where nothing writes them, and functions that throw where the project answers with values: the first two need types a JS plugin cannot reach at the pinned Oxlint, the third is a project's policy rather than a type escape; each is a later item.
- Rules Oxlint already has (`as`, the non-null `!`, `any`, the compiler's comments): they are turned on in `.oxlintrc.json`, not rewritten.
- Writing the strictest configuration of each tool, or a command that writes the plugin into a project's `.oxlintrc.json` (the ROADMAP item 'Strictest configurations, written by holdline').
- Loading the plugin in ESLint.
- Options on the rules: none takes any, and no allow-list of names or files lives in the plugin; an accepted occurrence is a baseline entry, a whole kind of file an `overrides` entry of the project's configuration.
- phax's adoption: a change to phax's own `.oxlintrc.json`, in a pull request of phax's, after a holdline release that ships the plugin.
- Any change to how `holdline oxlint` reads a report or counts a rule: the plugin's diagnostics already fit the counting that exists.

## 8. Acceptance criteria

### Oxlint loads the plugin from the installed package

Given an empty project that installs the packed tarball and whose `.oxlintrc.json` has `"jsPlugins": ["@lbdremy/holdline/oxlint-plugin"]` and the four `type-escapes/*` rules set to `error`, when the package verification runs Oxlint there on the probe file, then the report holds exactly one diagnostic with each of the codes `type-escapes(no-type-predicate)`, `type-escapes(no-assertion-function)`, `type-escapes(no-ambient-value)` and `type-escapes(no-definite-assignment)`, and the verification fails if any is missing. (refs §5.1, §5.2, §5.15)

### The manifest gains one export and no dependency

Given the packed tarball, when the package verification reads its installed manifest, then the exports are `./json/*`, `./knip-reporter`, `./oxlint-plugin` and `./schemas`, and the runtime dependencies are still commander, effect, jsonc-parser and oxc-parser. (refs §5.1, §5.11)

### A written predicate is reported

Given a file with `function isRecord(value: unknown): value is Readonly<Record<string, unknown>> { … }`, a method `isGroup(): this is Group { … }` and an arrow `(entry): entry is Leaf => entry.kind === "leaf"`, when Oxlint runs with the plugin on, then `type-escapes/no-type-predicate` reports three diagnostics, one at each predicate. (refs §5.3)

### An unwritten predicate is not reported

Given a file with `ids.filter((id) => id !== undefined)`, `const isFact = Schema.is(Fact)`, a type alias `type Guard = (u: unknown) => u is Fact` and an interface member `is(u: unknown): u is Fact`, when Oxlint runs with the plugin on, then `type-escapes/no-type-predicate` reports nothing. (refs §5.4)

### An assertion function is reported

Given a file with `function assertFact(u: unknown): asserts u is Fact { … }` and a method `check(): asserts this { … }`, when Oxlint runs with the plugin on, then `type-escapes/no-assertion-function` reports two diagnostics and `type-escapes/no-type-predicate` reports none. (refs §5.5)

### An ambient value is reported

Given a `.ts` file with `declare const rename: (from: string) => string`, `declare function spawn(): void`, a class field `declare readonly id: string`, and a `declare global { var probe: number }` block, when Oxlint runs with the plugin on, then `type-escapes/no-ambient-value` reports four diagnostics, one per declared value. (refs §5.6)

### An ambient type is not reported

Given a file with `declare module "vitest" { interface Assertion { toBeFact(): void } }` and a `.d.ts` file holding only `export type Id = string` and an interface, when Oxlint runs with the plugin on, then `type-escapes/no-ambient-value` reports nothing. (refs §5.7)

### A definite-assignment `!` is reported

Given a file with `let ready!: boolean` and a class field `port!: number`, beside `let other: boolean` and `port?: number`, when Oxlint runs with the plugin on, then `type-escapes/no-definite-assignment` reports two diagnostics, at `ready` and at `port!`. (refs §5.8)

### Each message says what to do

Given the probe file, when Oxlint reports the plugin's four diagnostics, then each message names its construct (type predicate, assertion function, ambient value, definite-assignment `!`) and says how to remove it or that an accepted one is an `oxlint-baseline.json` entry. (refs §5.9)

### Same findings with or without types

Given the probe file in a project without `oxlint-tsgolint` installed, when Oxlint runs with the plugin on, once without `--type-aware` and once with it in holdline's own repository, then both reports hold the same four `type-escapes` diagnostics. (refs §5.10)

### holdline fails a new predicate past the baseline

Given a project whose committed `oxlint-baseline.json` holds no `type-escapes/no-type-predicate` entry for `src/core/parse.ts`, when a written predicate is added there and `holdline oxlint check --base origin/main` reads the report, then it exits 1 and lists `src/core/parse.ts  type-escapes/no-type-predicate  diagnostic  0 → 1` under past the baseline. (refs §5.12)

### A directive on a plugin rule is an entry

Given a file with `// oxlint-disable-next-line type-escapes/no-ambient-value` above a `declare const`, when `holdline oxlint check --base origin/main` reads the report, then it fails with `type-escapes/no-ambient-value` of kind `line` past the baseline, as for any rule. (refs §5.12)

### raise accepts what a project already has

Given a project that has just turned the four rules on and whose code holds two written predicates in `src/a.ts`, when `holdline oxlint raise --reason "…"` reads the report, then it writes one `type-escapes/no-type-predicate` entry for `src/a.ts` with the count 2 and that reason. (refs §5.12)

### holdline runs the four rules on itself once wired

Given holdline's repository after the maintainer has run `pnpm wire:type-escapes`, when its `.oxlintrc.json` is read, then `jsPlugins` loads the plugin from source, each of the four `type-escapes/*` rules is `error`, and the only override turning one off is the entry for the samples. (refs §5.13, §5.25)

### holdline's lint passes with every occurrence accounted for

Given holdline's repository once the maintainer has run `pnpm wire:type-escapes`, given its reasons and committed, when `pnpm check:full` runs, then it passes, no `oxlint-disable` comment names a `type-escapes` rule, and every `type-escapes/*` entry of `oxlint-baseline.json` has a reason written by the maintainer. (refs §5.14)

### Each rule has failing and passing samples

Given holdline's repository after the change, when the tests list the samples of each of the four rules, then each rule has at least two failing samples and at least two passing samples of its own, and the tests fail for a rule that has fewer. (refs §5.16)

### The samples cover every form

Given the samples of the four rules, when they are read, then `no-type-predicate` has failing samples for a function declaration, an arrow, a method with `this is T` and a callback, and passing samples for an inferred predicate, a decoder's own predicate, a plain boolean function and a bodyless signature; `no-assertion-function` has failing samples for a function declaration, a method with `asserts this` and an arrow with a bare `asserts x`, and passing samples for a function returning the decoded value and a bodyless signature; `no-ambient-value` has failing samples for a `declare const`, a `declare function`, a `declare` class field, a value in a `declare global` block and a value in a `.d.ts` file, and passing samples for a type-only module augmentation and a `.d.ts` file of types only; `no-definite-assignment` has failing samples for `let x!: T` and a class field `x!: T`, and passing samples for a value set at its declaration, a field set in the constructor and an optional field. (refs §5.17)

### A failing sample shows its escape-free form

Given a failing sample `fails/arrow.ts` of `no-type-predicate` with no `passes/arrow.ts` beside it and no leading comment saying why none exists, when the tests run, then they fail and name `fails/arrow.ts`; with `passes/arrow.ts` added, or with the leading comment, they pass. (refs §5.18)

### A sample that does not compile fails the checks

Given a passing sample changed so that it assigns a `string` to a `number`, when `pnpm typecheck` runs, then it fails and names the sample's file. (refs §5.19)

### The tests hold each sample to its expectation

Given the samples and their expectations, when the tests run Oxlint with the plugin on every sample, then they pass when each failing sample is reported by its own rule at exactly its expected lines and each passing sample by no rule of the plugin, and they fail, naming the sample, when a passing sample is reported, when a failing sample is reported at another line or another number of times, or when a failing sample is also reported by another rule of the plugin. (refs §5.20)

### No sample without an expectation, no expectation without a sample

Given a sample file added with no expectation, or an expectation left after its sample was removed, when the tests run, then they fail and name the sample or the expectation. (refs §5.21)

### A rule page is generated from its samples

Given the samples of `no-type-predicate`, when `pnpm gen:type-escapes-docs` runs, then `docs/type-escapes/no-type-predicate.md` shows each failing sample's code beside its counterpart's, with the message the rule reports on it, and every code block of the page is the text of a sample. (refs §5.22)

### A stale rule page fails the tests

Given a rule page edited by hand, or a sample changed without running the generator, when `pnpm test` runs, then it fails with `docs/type-escapes/<rule>.md is stale: run pnpm gen:type-escapes-docs`, and passes once the generator has run. (refs §5.23)

### The change leaves holdline's lint configuration and baseline alone

Given the change, against its base, when its diff is read and `pnpm check:full` runs on it, then the diff touches neither `.oxlintrc.json` nor `oxlint-baseline.json`, and `pnpm check:full` passes with the plugin not loaded by holdline's lint. (refs §5.24)

### The wiring command turns the plugin on

Given a scratch git repository holding a copy of holdline's `.oxlintrc.json` (comments included), its source and samples, and a committed empty `oxlint-baseline.json`, when `pnpm wire:type-escapes` runs there, then `.oxlintrc.json` loads the plugin, sets the four `type-escapes/*` rules to `error` and holds the `overrides` entry that turns them off on the samples, and every comment and line it held before is still there. (refs §5.25, §5.29)

### The wiring command raises what remains

Given the same scratch repository, whose code holds two written predicates in `src/a.ts` and none in the samples' reach of the lint, when `pnpm wire:type-escapes` runs there, then `oxlint-baseline.json` holds one `type-escapes/no-type-predicate` entry for `src/a.ts` with the count 2 and the reason `debt`, no entry for a sample, and the output tells the maintainer to give reasons, format and commit. (refs §5.26, §5.29)

### The wiring command commits nothing

Given the same scratch repository, when `pnpm wire:type-escapes` runs there, then `HEAD` is the commit it was before, and `git status` shows `.oxlintrc.json` and `oxlint-baseline.json` modified and no other file changed. (refs §5.27, §5.29)

### Wiring an already wired repository changes nothing

Given a scratch repository whose `.oxlintrc.json` already loads the plugin, when `pnpm wire:type-escapes` runs there, then it exits 0, says the repository is already wired, and every byte of `.oxlintrc.json` and `oxlint-baseline.json` is as it was. (refs §5.28, §5.29)

### The tests never wire holdline itself

Given holdline's repository before `pnpm test`, when `pnpm test` runs, then holdline's own `.oxlintrc.json` and `oxlint-baseline.json` are byte for byte as they were, and every run of the wiring command in the tests happened in a scratch repository. (refs §5.29)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-scope — Which constructs does the first release refuse?

- four-syntactic — The four a syntax tree shows: written predicates, assertion functions, ambient values, definite-assignment `!` — abandons: looser overloads, never-written mutable arrays and throws stay uncounted until a later item, after Oxlint's JS plugins reach types or another tool takes them
- all-six — All six of the brief, the type-dependent ones approximated from syntax — abandons: precision: without types an overload or array rule reports by shape, so safe code fills baselines with entries nobody should have to accept
- predicates-first — Predicates and assertion functions only — abandons: ambient values and definite-assignment `!`, which a syntax tree shows just as surely and cost no more to refuse now

Recommendation: four-syntactic — Oxlint 1.95's JS plugins offer no parser services, so a rule that needs types cannot be exact; the four syntactic constructs are exact from the tree alone, and leaving the rest for later loses coverage, not correctness.

Decision: four-syntactic — by operator (Rémy Loubradou), 2026-12-11
Why: Exact from the syntax tree alone; the type-dependent ones wait for types. Advocate: The strongest case for all-six: the brief names six escapes, and an approximate rule at least counts the looser overloads and mutable arrays that otherwise stay invisible, with the baseline there to accept the false positives. Principles: S1. Reversibility: cheap. Revised: none.

### q-predicate — What may a predicate still be without an entry?

- refuse-written — Every written predicate is reported; a decoder's predicate is used unannotated (`const isFact = Schema.is(Fact)`) and an inferred one is never written — abandons: a written predicate whose body only calls a decoder, which is safe, still needs a rewrite or an entry
- allow-decoder-body — A written predicate whose body is a decoder's verdict (`Schema.is(…)(value)`) is not reported — abandons: a rule that cannot be fooled: the plugin cannot check that the decoder decodes the type the annotation claims, so `(v): v is A => Schema.is(B)(v)` passes, and the plugin is tied to Effect's spelling

Recommendation: refuse-written — The safe case already has an escape-free spelling (the decoder's own predicate, or the compiler's inferred one), so refusing every written one costs a rewrite, while recognising decoders by name would let a mismatched annotation through unseen.

Decision: refuse-written — by operator (Rémy Loubradou), 2026-12-11
Why: The safe case already has an escape-free spelling; recognising decoders by name would let a mismatched annotation through. Advocate: The strongest case for allow-decoder-body: wrapping a decoder's verdict is the common safe idiom, and making it need a rewrite or an entry teaches a project that the baseline is for noise. Principles: S1. Reversibility: cheap. Revised: none.

### q-name — What is the plugin called, and so the prefix of its rules in reports and baselines?

- type-escapes — `type-escapes`, rules `type-escapes/no-type-predicate` and so on — abandons: one home for later holdline rules that are not type escapes (a throw rule), which would need a second plugin name
- holdline — `holdline`, rules `holdline/no-type-predicate` and so on — abandons: a rule name that says what it refuses: `holdline/…` in a baseline reads like a finding about the baseline itself

Recommendation: type-escapes — A baseline entry is read by name, and the prefix should say why it is there; a later plugin of another concern can take its own name at no cost to this one.

Decision: type-escapes — by operator (Rémy Loubradou), 2026-12-11
Why: The prefix says why an entry is there. Advocate: The strongest case for holdline: one plugin name under the package's own name holds every later rule, so a project adds one `jsPlugins` entry once and never learns a second prefix. Principles: S1, S10. Reversibility: costly. Revised: none.

### q-verify — What does the package verification check of the plugin from an installed package?

- probe-with-oxlint — Run the Oxlint holdline pins in the scratch project, on a probe file, and require one diagnostic per rule — abandons: the verification's independence from holdline's own devDependencies: it borrows holdline's Oxlint, as it already borrows holdline's tsc
- import-only — Import the export and check it has the four rules — abandons: proof that Oxlint loads it as installed: a plugin that imports but that Oxlint refuses, or whose rules report nothing, ships green

Recommendation: probe-with-oxlint — JS plugins are alpha and not semver, so only Oxlint loading the installed export and reporting on a probe proves the door works; borrowing holdline's pinned Oxlint is already the pattern for tsc.

Decision: probe-with-oxlint — by operator (Rémy Loubradou), 2026-12-11
Why: Only Oxlint loading the installed export proves the door works; JS plugins are alpha. Advocate: The strongest case for import-only: it checks the package using nothing but what a dependent installs, and the rules' behaviour is already proved by the plugin's own tests. Principles: S1, C4. Reversibility: cheap. Revised: none.

### q-occurrences — What happens to holdline's own 34 predicates and its one ambient value?

- fix-then-accept — Phases rewrite what has an escape-free form outside the phax copy (inferred filter callbacks, decoders' predicates); the phax copy's and the rest are listed for the maintainer to accept with reasons through `raise` — abandons: an `oxlint-baseline.json` that stays empty: the first accepted lint exceptions enter it
- fix-all — Phases rewrite every occurrence, the phax copy under src/commands/** included — abandons: the copy's fidelity to phax: it diverges from the library it will be replaced by, against the command-contracts spec that keeps it as proved
- accept-all — The maintainer raises every occurrence as an entry, and no code changes — abandons: the fixes: entries accept predicates the compiler would infer, so the baseline holds avoidable exceptions

Recommendation: fix-then-accept — Only the maintainer accepts, and the baseline is meant to hold what cannot be written otherwise; rewriting what can be keeps it small, and the copy's predicates leave with the copy when phax, which takes the same plugin, fixes them upstream.

Decision: fix-then-accept — by operator (Rémy Loubradou), 2026-12-11
Why: Rewrite what has an escape-free form outside the phax copy; the maintainer accepts the rest with raise and a reason. Advocate: The strongest case for fix-all: holdline holds itself with an empty lint baseline, and fixing every occurrence, the copy included, keeps it empty and shows the rules can be met in full. Principles: S1. Reversibility: cheap. Revised: none.

### q-samples-gates — How do holdline's own gates treat the failing samples, which the plugin reports by design?

- override-off — An `overrides` entry of `.oxlintrc.json` turns the four `type-escapes` rules off on the samples, every other rule stays on, and Knip takes the samples as files the tests read — abandons: the plugin running on literally every file holdline lints: r-self and ac-self-on, which say no override turns a rule off, are revised to except the samples, which their own tests hold instead
- baseline-entries — The maintainer accepts each failing sample in `oxlint-baseline.json`, with the reason that it is a sample of the rule — abandons: a baseline that holds only real exceptions: every new failing sample grows it, and the count of accepted escapes is inflated by examples
- ignore-samples — `ignorePatterns` leaves the samples out of holdline's lint altogether — abandons: every other Oxlint rule on the samples, so a page can show code that holdline's lint would refuse for another reason

Recommendation: override-off — The samples tests already hold each sample more exactly than the lint can (its rule, its lines, no other plugin rule), so turning the four rules off there loses no check, keeps every other rule on the code the pages show, and keeps the baseline for real exceptions; an `overrides` entry is how the configuration already names a whole kind of file, and it is the maintainer's change like the rest of `.oxlintrc.json`.

Decision: override-off — by operator (Rémy Loubradou), 2026-12-11
Why: The samples tests hold each sample more exactly than the lint; every other rule stays on the code the pages show; the baseline keeps real exceptions. Advocate: The strongest case for baseline-entries: the plugin keeps running on every file holdline lints with no override at all, and each failing sample is accepted by name with its reason, as the guiding rule asks of every uncounted claim. Principles: S1. Reversibility: cheap. Revised: none.

### q-wire-partial — What does the wiring command do on a `.oxlintrc.json` that holds part of the wiring (the plugin loaded but a rule or the samples' override missing, or the rules set without the plugin)?

- refuse-partial — It refuses, exits non-zero, names what is there and what is missing, and changes no file — abandons: the convenience of finishing a half-done wiring in one run: the maintainer completes or removes the hand edit first
- complete-partial — It adds what is missing, keeps what is there, then runs `raise` — abandons: reading the maintainer's intent: a hand edit that set a rule to `off` or narrowed the override is taken as a step toward the command's shape, and the command builds on it unseen

Recommendation: refuse-partial — The command writes one known shape and is run once; a configuration that holds part of it is a hand edit whose intent the command cannot read, so refusing with what is missing keeps the result the one the spec describes, and the maintainer's fix is a single edit.

Decision: refuse-partial — by operator (Rémy Loubradou), 2026-12-11
Why: The command writes one known shape; a partial configuration is a hand edit whose intent it cannot read. Advocate: The strongest case for complete-partial: the maintainer runs the command to end up wired, and adding only what is missing gets there in one run without asking for a hand edit first, while the diff stays uncommitted for them to read. Principles: S1, S3. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- A JS plugin for Oxlint, shipped in `@lbdremy/holdline` as an export of its own; every rule an error in holdline's configuration once wired; an exception is a baseline entry, never a directive.
- The change ships the plugin, its export, its samples and their tests, the generated rule pages, the package verification, holdline's own fixes and the wiring command; it does not turn the plugin on for holdline. The maintainer runs the wiring command after the merge, which loads the plugin from source, as holdline's lint already runs the Knip reporter from source.
- The rule names `type-escapes/no-type-predicate`, `type-escapes/no-assertion-function`, `type-escapes/no-ambient-value` and `type-escapes/no-definite-assignment` are normative, subject to q-name.
- holdline's report reader already spells `type-escapes(no-type-predicate)` as `type-escapes/no-type-predicate`; counting needs no change.

Left open:

- The export path (`./oxlint-plugin` is indicative) and the plugin's file and scope in the source tree.
- Which of holdline's occurrences a phase can rewrite without an escape, decided occurrence by occurrence under q-occurrences.
- The exact wording of each diagnostic's message and help.
- The wiring command's name (`pnpm wire:type-escapes` is indicative) and its wording.

Constraints:

- Oxlint 1.95's JS plugin API offers no parser services and is alpha, not semver: the rules use the syntax tree and scopes only, and the docs name the Oxlint versions the plugin is tested on.
- The plugin itself is held to holdline's rules: no `as`, no `!`, no `any`; it narrows Oxlint's nodes by their discriminants and decodes what it cannot narrow, and it imports nothing outside Oxlint's plugin types and the boundaries `phax.json` allows.
- The plugin adds no runtime dependency; the manifest check of `scripts/package/verify.sh` moves from three exports to four and keeps four dependencies.
- `.oxlintrc.json` and `oxlint-baseline.json` are protected paths and no phase edits them: a phase writes the plugin, its tests, the code fixes and the wiring command; running the wiring command, giving the baseline's reasons, formatting and committing are the maintainer's, after the merge, so `pnpm lint` passes at each commit of the change without the plugin.
- The wiring command edits `.oxlintrc.json` keeping its comments and layout, as `holdline tsconfig init` edits a tsconfig, and its tests run it only in scratch git repositories.
- Tests sit beside the plugin and run Oxlint on fixture files, one per acceptance criterion of the rules, with and without `--type-aware` where criteria ask it.
- The release notes and the docs page carry the `.oxlintrc.json` block and the `raise` step; phax's own adoption is phax's pull request after the release.

## 11. Docs page

Page: docs/type-escapes.md — Refusing the type escapes Oxlint does not see

Reader: A maintainer of a project that Oxlint lints and holdline holds, who wants written predicates, assertion functions, ambient values and definite-assignment `!` counted, and the agent working in that project, who must know how to remove each one.

Example: Add `"jsPlugins": ["@lbdremy/holdline/oxlint-plugin"]` and the four `type-escapes/*` rules as `error` to `.oxlintrc.json`, run `{ oxlint --type-aware -f json . || true; } | holdline oxlint raise --reason "…"` to accept what the code has today, then rewrite `function isFact(u: unknown): u is Fact { … }` as `const isFact = Schema.is(Fact)` and run `holdline oxlint prune --base HEAD` to drop the entry.

## 12. Decision log

- 2026-12-11 q-scope decided four-syntactic — operator (Rémy Loubradou)
- 2026-12-11 q-predicate decided refuse-written — operator (Rémy Loubradou)
- 2026-12-11 q-name decided type-escapes — operator (Rémy Loubradou)
- 2026-12-11 q-verify decided probe-with-oxlint — operator (Rémy Loubradou)
- 2026-12-11 q-occurrences decided fix-then-accept — operator (Rémy Loubradou)
- 2026-12-11 q-samples-gates decided override-off — operator (Rémy Loubradou)
- 2026-12-11 q-wire-partial decided refuse-partial — operator (Rémy Loubradou)
