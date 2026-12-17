---
status: Completed
date: 2026-12-14
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-17
  baseline: "5173784"
---
# Turn on erasableSyntaxOnly and the library check in holdline's own TypeScript configurations

## 1. Context

holdline holds its own compiler options to the strictest set it ships. Since holdline 0.3.0 (holdline#59), each held configuration has its own baseline file. `tsconfig-baseline.json` is `tsconfig.json`'s, `tsconfig.test-baseline.json` is `tsconfig.test.json`'s, and `tsconfig.site-baseline.json` is `tsconfig.site.json`'s, the docs site's configuration, which landed in holdline#55. Each file names its `config` and lists its `entries`, and there is no `configs` list any more. `pnpm tsconfig:check` pipes `tsc --showConfig` for each configuration into `holdline tsconfig check --project <config> --base origin/main`, and `pnpm tsconfig:prune` prunes each one from HEAD in the same way. `tsconfig-baseline.json` and `tsconfig.test-baseline.json` each hold three entries with the reason `debt`: `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck`. `tsconfig.site-baseline.json` holds no entry. `pnpm typecheck` runs `tsc --noEmit` over `tsconfig.test.json`, which extends `tsconfig.json` and covers src/, the root tests and vitest.config.ts. It then runs it over `tsconfig.site.json`, for the docs site's files with the DOM lib. `tsconfig.json` and `tsconfig.test.json` resolve `lib` to ES2023 and `types` to node.

On 2026-12-14, each option was measured alone, while the site's files were still in `tsconfig.test.json`'s program. Turning on `erasableSyntaxOnly` raised no error in `tsconfig.json`'s program and one error in `tsconfig.test.json`'s: TS1294 on `export enum Level` in the type-escapes sample noAmbientValue/passes/declareEnum.ts. That sample is the passing namesake of fails/declareEnum.ts (`export declare enum Level`). It shows that `no-ambient-value` leaves alone an enum the module defines, and the generated page docs/type-escapes/no-ambient-value.md prints it as the form "written without the escape". A test asserts that every sample is in the program `pnpm typecheck` checks. The .d.mts, .d.cts and .d.css.ts cases are tested from temporary files instead.

Setting `skipLibCheck: false` raised no error in `tsconfig.json`'s program and eleven errors in `tsconfig.test.json`'s. All eleven were in dependencies' declarations reached from the site's files. `@shikijs/types` and `@shikijs/engine-oniguruma` name WebAssembly members, and `react-router` names DOM globals (BodyInit, HeadersInit, BeforeUnloadEvent). The ES2023 lib holds none of these.

`tsconfig.json`, `tsconfig.test.json`, every `*-baseline.json`, guardrails.test.ts and wirings.test.ts are protected paths of phax.json. phax's `prune-tsconfig` before-gate step prunes the three configurations one after another and formats the three baseline files, which are its `protectedWrites`. Chained prunes keep every drop.

Ground read:

- `docs/briefs/tsconfig-erasable-and-lib-check.md` — The brief: the measurements of 2026-12-14, what is settled, the three open questions.
- `tsconfig.json` — Sets lib ES2023, types node, declaration true, skipLibCheck true, erasableSyntaxOnly false, isolatedDeclarations false.
- `tsconfig.test.json` — Extends tsconfig.json and includes src/**/*, *.test.ts, vitest.config.ts and site/*.ts. It is the program `pnpm typecheck` checks.
- `tsconfig.build.json` — Extends tsconfig.json for the build. It has no baseline file of its own.
- `tsconfig-baseline.json` — tsconfig.json's baseline file, stamped tsconfig-baseline 0.3.0: `config` is tsconfig.json, with three debt entries: erasableSyntaxOnly, isolatedDeclarations, skipLibCheck.
- `tsconfig.test-baseline.json` — tsconfig.test.json's baseline file, with the same three debt entries.
- `tsconfig.site-baseline.json` — tsconfig.site.json's baseline file, with no entry.
- `tsconfig.site.json` — The docs site's configuration, landed in holdline#55.
- `package.json` — typecheck, tsconfig:check and tsconfig:prune scripts, and site:build. CI runs these scripts. tsconfig:check and tsconfig:prune pipe each configuration through `--project`.
- `phax.json` — tsconfig.json, tsconfig.test.json, tsconfig.build.json, *-baseline.json and .github/** are protected paths. The prune-tsconfig before-gate step prunes the three configurations one after another and formats their three baseline files, which are its protectedWrites.
- `guardrails.test.ts` — Protected. Lists every file that holds a check and asserts that each one exists and is a protected path.
- `wirings.test.ts` — Protected. Pins the holdline gate commands and the before-gate prunes of phax.json.
- `site/rspress.config.ts` — The docs site's configuration. It imports @rspress/core, whose types bring in shiki and react-router.
- `site/terminal.ts` — The shiki transformer of the docs site. It imports types from @rspress/core.
- `src/cli/testing/typeEscapes/samples/noAmbientValue/passes/declareEnum.ts` — `export enum Level`, the one file erasableSyntaxOnly refuses (TS1294).
- `src/cli/testing/typeEscapes/samples/noAmbientValue/fails/declareEnum.ts` — `export declare enum Level`, reported at line 3. An ambient enum is erasable.
- `src/cli/testing/typeEscapes/samples.ts` — Requires each failing sample to have a passing namesake, or a `No escape-free form:` line.
- `src/cli/typeEscapes.test.ts` — Runs the plugin over every sample. Asserts that each sample is in the program of `tsc -p tsconfig.test.json`, and tests .d.mts, .d.cts and .d.css.ts from a temporary file.
- `docs/type-escapes/no-ambient-value.md` — Generated page. Its 'A declared enum' section shows `export enum Level` as the form written without the escape.
- `docs/tsconfig.md` — The strictest set, which includes erasableSyntaxOnly true and skipLibCheck false, plus the output of check and prune.
- `docs/briefs/holds-itself.md` — Where the debt came from, and the earlier question of how protected changes land.

## 2. Problem

holdline asks every project it holds for `erasableSyntaxOnly: true` and `skipLibCheck: false`, and its own two configurations still carry both as debt. Two things follow. A broken declaration in a dependency of the docs site goes unseen today. Both problems are already there: eleven errors are hidden by `skipLibCheck`. Second, the no-ambient-value rule page tells users to replace a declared enum with `export enum`, and the strictest set refuses that syntax. Both debts are cheap: one sample and one leak of DOM and WebAssembly types through the site's files. As long as the entries stay, the baseline counts them as accepted and nothing reduces them.

## 3. Product goal

Turn on `erasableSyntaxOnly` and set `skipLibCheck: false` in `tsconfig.json` and `tsconfig.test.json`. Fix in the code what the two options reveal: the enum sample, and the DOM and WebAssembly types the site's dependencies need. Then prune their four entries, so that `tsconfig-baseline.json` and `tsconfig.test-baseline.json` each hold only `isolatedDeclarations`. Keep the type-escapes plugin's behaviour on enums, keep the CLI's code checked against Node's globals alone, and leave every file that is type-checked type-checked.

> An option holdline asks of others, holdline keeps itself: what the option reveals is fixed where it lies, never held in the baseline, never silenced, never hidden by checking less.

## 4. Terminology

- **held configuration** — A TypeScript configuration with its own baseline file beside it: `tsconfig-baseline.json` for `tsconfig.json`, `tsconfig.test-baseline.json` for `tsconfig.test.json`, `tsconfig.site-baseline.json` for `tsconfig.site.json`. `pnpm tsconfig:check` checks it and `pnpm tsconfig:prune` prunes it, each through `--project`. Today these are the three configurations named here.
- **library check** — Type-checking the declaration files of the program, the dependencies' included. It is on when `skipLibCheck` resolves to false.
- **erasable syntax** — TypeScript syntax that can be removed without changing what runs, which is what `erasableSyntaxOnly` admits. An enum the module defines is not erasable. A `declare enum` is.
- **module-defined enum** — An `enum` declaration without `declare`, which emits a value at run time. `no-ambient-value` must not report it.
- **declared enum** — A `declare enum` declaration in a module, an ambient value that `no-ambient-value` reports.
- **escape-free form** — The passing namesake of a failing type-escapes sample, which the rule page prints as the form 'written without the escape'.
- **site's files** — The TypeScript files of the docs site, site/rspress.config.ts and site/terminal.ts, and only these.
- **debt entry** — An entry of a configuration's baseline file whose reason is `debt`, an exception to be paid by turning the option on.

## 5. Functional requirements

### 5.1 erasableSyntaxOnly in both configurations

`tsconfig.json` and `tsconfig.test.json` SHALL each resolve `erasableSyntaxOnly` to true.

### 5.2 The library check in both configurations

`tsconfig.json` and `tsconfig.test.json` SHALL each resolve `skipLibCheck` to false.

### 5.3 The type check passes

`pnpm typecheck` SHALL exit 0, with both options on.

### 5.4 No silenced compiler

IF an error revealed by either option would be cleared by a `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck` comment, a new baseline entry, or a hand-written declaration of a DOM or WebAssembly global THEN the change SHALL not land.

### 5.5 The baselines hold only isolatedDeclarations

`tsconfig-baseline.json` SHALL hold exactly one entry, `isolatedDeclarations` with the reason `debt`. `tsconfig.test-baseline.json` SHALL hold exactly the same one entry. Neither SHALL hold an entry for `erasableSyntaxOnly` or `skipLibCheck`, and `tsconfig.site-baseline.json` SHALL stay with no entry.

### 5.6 The configuration check passes

`pnpm tsconfig:check` SHALL exit 0 for every held configuration, with no option looser than the strictest and no entry that is no longer needed.

### 5.7 A module-defined enum stays unreported

WHEN the type-escapes plugin runs over a module that defines an enum, THE plugin SHALL report nothing on it, and a test the suite runs SHALL show this case.

### 5.8 A declared enum stays reported

WHEN the type-escapes plugin runs over a module that declares an enum with `declare enum`, THE plugin SHALL report it under `no-ambient-value`, at the line of the declaration.

### 5.9 Every sample is type-checked

Every file under the type-escapes samples folder SHALL be type-checked by `pnpm typecheck` with `erasableSyntaxOnly` on and the library check on.

### 5.10 The rule pages match their samples

The committed type-escapes rule pages SHALL be what `pnpm gen:type-escapes-docs` writes from the samples.

### 5.11 The site's files are type-checked with the library check

`pnpm typecheck` SHALL type-check the site's files with `skipLibCheck` resolved to false and `erasableSyntaxOnly` resolved to true.

### 5.12 The CLI's code sees Node's globals alone

IF a file under src/ names a DOM global that Node does not provide, such as `document`, THEN `pnpm typecheck` SHALL fail on it.

### 5.13 A configuration of the site's own is held

WHERE the site's files are checked under a configuration of their own, THE configuration SHALL be a held configuration through its own baseline file, `tsconfig.site-baseline.json`, which holds no entry. `pnpm tsconfig:check` SHALL check it and `pnpm tsconfig:prune` SHALL prune it, each through `--project`.

### 5.14 The docs site still builds

`pnpm site:build` SHALL exit 0 after the change.

## 6. Surface

### file: tsconfig.json — normative

Summary: holdline's own configuration now sets erasableSyntaxOnly and skipLibCheck at their strictest, as holdline asks of every project.

before:

        "esModuleInterop": true,
        "skipLibCheck": true,
        "erasableSyntaxOnly": false,
        "isolatedDeclarations": false,

after:

        "esModuleInterop": true,
        "skipLibCheck": false,
        "erasableSyntaxOnly": true,
        "isolatedDeclarations": false,

### file: tsconfig.test.json — indicative

Summary: The configuration `pnpm typecheck` checks no longer takes in the docs site's files, so the CLI's code is checked without DOM types.

before:

      "include": ["src/**/*", "*.test.ts", "vitest.config.ts", "site/*.ts"],
      "exclude": ["node_modules", "dist"]

after:

      "include": ["src/**/*", "*.test.ts", "vitest.config.ts"],
      "exclude": ["node_modules", "dist"]

### file: tsconfig.site.json — indicative

Summary: The docs site's files have their own configuration, with the DOM lib its dependencies' types need, held to the strictest like the others.

    {
      // The docs site's files: Rspress's types name DOM and WebAssembly globals,
      // which the CLI's code, run by Node, must not see.
      "extends": "./tsconfig.json",
      "compilerOptions": {
        "lib": ["ES2023", "DOM"],
        "noEmit": true,
        "declaration": false,
        "declarationMap": false,
        "rootDir": "."
      },
      "include": ["site/*.ts"]
    }

### config: package.json scripts — indicative

Summary: `pnpm typecheck`, `pnpm tsconfig:check` and `pnpm tsconfig:prune` also cover the docs site's configuration.

before:

    "typecheck": "tsc --noEmit -p tsconfig.test.json",
    "tsconfig:check": "tsc --showConfig -p tsconfig.json | pnpm holdline tsconfig check --base origin/main && tsc --showConfig -p tsconfig.test.json | pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main",

after:

    "typecheck": "tsc --noEmit -p tsconfig.test.json && tsc --noEmit -p tsconfig.site.json",
    "tsconfig:check": "tsc --showConfig -p tsconfig.json | pnpm holdline tsconfig check --base origin/main && tsc --showConfig -p tsconfig.test.json | pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main && tsc --showConfig -p tsconfig.site.json | pnpm holdline tsconfig check --project tsconfig.site.json --base origin/main",

### file: tsconfig-baseline.json and tsconfig.test-baseline.json — indicative

Summary: holdline's baselines for tsconfig.json and tsconfig.test.json keep only the isolatedDeclarations debt, and the docs site's baseline stays empty.

before:

    // tsconfig-baseline.json
    {
      "config": "tsconfig.json",
      "entries": [
        { "option": "erasableSyntaxOnly", "reason": "debt" },
        { "option": "isolatedDeclarations", "reason": "debt" },
        { "option": "skipLibCheck", "reason": "debt" }
      ]
    }
    // tsconfig.test-baseline.json
    {
      "config": "tsconfig.test.json",
      "entries": [
        { "option": "erasableSyntaxOnly", "reason": "debt" },
        { "option": "isolatedDeclarations", "reason": "debt" },
        { "option": "skipLibCheck", "reason": "debt" }
      ]
    }

after:

    // tsconfig-baseline.json
    {
      "config": "tsconfig.json",
      "entries": [{ "option": "isolatedDeclarations", "reason": "debt" }]
    }
    // tsconfig.test-baseline.json
    {
      "config": "tsconfig.test.json",
      "entries": [{ "option": "isolatedDeclarations", "reason": "debt" }]
    }
    // tsconfig.site-baseline.json, unchanged
    { "config": "tsconfig.site.json", "entries": [] }

### cli: pnpm tsconfig:check — normative

Summary: The configuration check now reports one debt per configuration instead of three.

before:

    $ pnpm tsconfig:check
    ✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (3 exceptions, 3 debt), nothing grown since origin/main (7fea382)
    ✓ tsconfig.test.json: at the strictest for TypeScript 7.0.2 (3 exceptions, 3 debt), nothing grown since origin/main (7fea382)
    ✓ tsconfig.site.json: at the strictest for TypeScript 7.0.2 (0 exceptions, 0 debt), nothing grown since origin/main (7fea382)

after:

    $ pnpm tsconfig:check
    ✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (3f2a1c9)
    ✓ tsconfig.test.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (3f2a1c9)
    ✓ tsconfig.site.json: at the strictest for TypeScript 7.0.2 (0 exceptions, 0 debt), nothing grown since origin/main (3f2a1c9)

### file: docs/type-escapes/no-ambient-value.md — indicative

Summary: The no-ambient-value page now replaces a declared enum with a form that compiles under erasableSyntaxOnly, instead of an enum the strictest set refuses.

before:

    ## A declared enum

    Refused:

    ```ts
    export declare enum Level {
      Low = "low",
      High = "high",
    }
    ```

    Written without the escape:

    ```ts
    export enum Level {
      Low = "low",
      High = "high",
    }
    ```

after:

    ## A declared enum

    Refused:

    ```ts
    export declare enum Level {
      Low = "low",
      High = "high",
    }
    ```

    Written without the escape:

    ```ts
    export const Level = Object.freeze({ Low: "low", High: "high" });
    export type Level = (typeof Level)[keyof typeof Level];
    ```

## 7. Non-goals

- `isolatedDeclarations`, its two debt entries, and the frozen shapes under src/contracts/frozen/.
- The strictest set holdline ships, and the behaviour or output of any `holdline tsconfig` command.
- The type-escapes plugin's rules and messages: no rule reports anything more or less than it does today.
- Changing, patching or pinning a dependency to clear its declarations, and writing ambient declarations that stand in for DOM or WebAssembly types.
- The docs site's content, theme and build configuration beyond the TypeScript configuration its files are checked under.
- `tsconfig.build.json`, which inherits both options from `tsconfig.json` and has no baseline file of its own.
- The examples of docs/tsconfig.md, which describe a user's project, not holdline's own configurations.

## 8. Acceptance criteria

### Both options resolve to their strictest values

Given the change applied, when `tsc --showConfig -p tsconfig.json` and `tsc --showConfig -p tsconfig.test.json` run, then each prints `"erasableSyntaxOnly": true` and `"skipLibCheck": false`. (refs §5.1, §5.2)

### The type check passes with both options on

Given the change applied, when `pnpm typecheck` runs, then it exits 0 and prints no TS1294 error and no error located in node_modules. (refs §5.3)

### Nothing is silenced

Given the diff of the change against origin/main, when its added lines are searched, then none holds `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck` or `oxlint-disable`, and no added `.d.ts` file or `declare global` block names `WebAssembly`, `BodyInit`, `HeadersInit` or `BeforeUnloadEvent`. (refs §5.4)

### The two baselines hold only isolatedDeclarations

Given the change applied, when `tsconfig-baseline.json`, `tsconfig.test-baseline.json` and `tsconfig.site-baseline.json` are read, then the entries of `tsconfig-baseline.json` are exactly `{ "option": "isolatedDeclarations", "reason": "debt" }`. The entries of `tsconfig.test-baseline.json` are exactly the same one entry. Neither file holds `erasableSyntaxOnly` or `skipLibCheck`, and `tsconfig.site-baseline.json` holds no entry. (refs §5.5)

### The configuration check reports one debt

Given the change landed on origin/main, when `pnpm tsconfig:check` runs, then it exits 0 and prints `✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt)` and `✓ tsconfig.test.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt)`, each followed by `, nothing grown since origin/main`. (refs §5.6, §5.5)

### A module-defined enum is not reported

Given a TypeScript module holding `export enum Level { Low = "low", High = "high" }`, when the type-escapes plugin runs over it with every rule on, with and without `--type-aware`, then it reports nothing, and `pnpm test` runs this case. (refs §5.7)

### A declared enum is still reported

Given the sample noAmbientValue/fails/declareEnum.ts, when `pnpm test` runs the plugin over the samples, then `no-ambient-value` reports it at line 3 and no other rule reports it. (refs §5.8)

### Every sample is type-checked

Given every file under src/cli/testing/typeEscapes/samples/, when the programs `pnpm typecheck` checks are listed, then each file is in one of them, and that program resolves `erasableSyntaxOnly` to true and `skipLibCheck` to false. (refs §5.9)

### The rule pages match the samples

Given the change applied, when `pnpm gen:type-escapes-docs` runs, then git reports no change under docs/type-escapes/, and the escape-free form the no-ambient-value page prints under 'A declared enum' holds no `enum` keyword. (refs §5.10)

### The site's files are type-checked with the library check

Given the change applied, when the programs `pnpm typecheck` checks are listed, then site/rspress.config.ts and site/terminal.ts are in a program whose resolved configuration has `"skipLibCheck": false` and `"erasableSyntaxOnly": true`, and `pnpm typecheck` exits 0. (refs §5.11)

### A browser global in the CLI's code fails

Given a file under src/ that reads `document.title`, when `pnpm typecheck` runs, then it exits non-zero with an error naming `document` in that file. (refs §5.12)

### The site's configuration is held

Given the site's files are checked under a configuration of their own, when `pnpm tsconfig:check` runs with the change on origin/main, then `tsconfig.site-baseline.json` holds no entry, and the command prints `✓ tsconfig.site.json: at the strictest for TypeScript 7.0.2 (0 exceptions, 0 debt)`. (refs §5.13)

### The docs site builds

Given the change applied, when `pnpm site:build` runs, then it exits 0. (refs §5.14)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-enum-sample — What happens to the module-defined enum sample (noAmbientValue/passes/declareEnum.ts), which erasableSyntaxOnly refuses?

- temp-file — Test the module-defined enum from a temporary file, as the .d.mts and .d.cts cases already are, and make passes/declareEnum.ts an erasable form of the enum (a frozen object and its union type), so the page prints a form the strictest set accepts — abandons: The module-defined enum as a sample printed on the rule page: a test shows the case, the page does not.
- outside-program — Keep the enum sample as it is. Move the samples that need non-erasable syntax out of tsconfig.test.json's program and type-check them another way — abandons: The rule that every sample is in the program `pnpm typecheck` checks under holdline's own options: the excluded samples need a configuration with erasableSyntaxOnly off, which is a permanent exception the baseline would have to hold, or an unheld side path. The page also keeps recommending syntax the strictest set refuses.
- drop-case — Drop the module-defined enum from the samples and the page, and give fails/declareEnum.ts a `No escape-free form:` line — abandons: Any test that no-ambient-value leaves a module-defined enum alone, against settled point 3 of the brief.

Recommendation: temp-file — Losing the enum's place on the page is the right loss. The page should not recommend `export enum` while holdline's own strictest set refuses it. Pairing the declared enum with an erasable form fixes that contradiction, and the case the rule must not report still runs in the suite. outside-program would carry the very debt this change pays off, and drop-case contradicts the settled brief.

Decision: temp-file — by operator (Rémy Loubradou), 2026-12-14
Why: The page must not show syntax holdline's own strictest set refuses; a test keeps the case. Advocate: The strongest case for outside-program: the rule page keeps showing a real module-defined enum, which is the most direct counterpart of a declared enum and exactly what a reader who writes enums needs to see is not reported. Principles: S1, C2, C5. Reversibility: cheap. Revised: none.

### q-site-lib — How do the site's files get the DOM and WebAssembly types their dependencies' declarations need?

- site-config — Give the site's files a configuration of their own (tsconfig.site.json) with the DOM lib, held in the baseline with no entry, and take them out of tsconfig.test.json — abandons: A single configuration and pipe per check. Several protected files change: guardrails.test.ts must list the new file, wirings.test.ts pins two tsconfig checks and two prunes, and the baseline's `configs` grows. That listing counts as growth until it is on origin/main.
- dom-test-only — Add the DOM lib to tsconfig.test.json only — abandons: r-cli-node-globals: `pnpm typecheck` checks src/ only under tsconfig.test.json, so a browser global in the CLI's code would pass the type check and fail only at the build.
- dom-both — Add the DOM lib to tsconfig.json and tsconfig.test.json — abandons: Every guard against browser globals in the CLI's code, the build included, for code that runs only in Node.

Recommendation: site-config — Its loss is a cost paid once in wiring, and it keeps every check. The other two options give up a guarantee for good: the Node-only CLI would be checked against globals that do not exist when it runs. The site config extends tsconfig.json, so it inherits both options at their strictest. It sets `declaration: false` so that isolatedDeclarations is not asked of it, and it needs no entry.

Decision: site-config — by operator (Rémy Loubradou), 2026-12-14
Why: The CLI runs in Node and must not see browser globals; the site's types get their own configuration. Advocate: The strongest case for dom-test-only: it is one line in one existing file, with no new configuration to list, wire and guard, and the build under tsconfig.json still refuses a browser global in the CLI. Principles: S1, C2, C4. Reversibility: cheap. Revised: none.

### q-protected — Who makes the changes to protected paths: the two configurations, the new site configuration and its listing in the baseline, guardrails.test.ts and wirings.test.ts?

- maintainer-then-lift — Before the run, the maintainer lands on main the site's configuration (at the strictest, listed in the baseline, with site/*.ts out of tsconfig.test.json) and the guardrail and wiring tests that name it. The run lifts protection on tsconfig.json and tsconfig.test.json only, to turn the two options on. — abandons: One reviewable change: the work splits into a maintainer commit before the run and the run itself, and the run still edits two protected configurations.
- lift-all — The plan lifts protection on every protected path the run edits, the new configuration included — abandons: A passing gate: `holdline tsconfig check --base origin/main` reports the new configuration as growth until it is on main, so the run's own gate fails on it. Every phase may also edit the files that hold the checks.
- maintainer-direct — The maintainer makes the whole change by hand, with the spec as its contract, without a phax run — abandons: The run's per-phase gates and review of the code changes: the sample, the test, the generated page and the docs.

Recommendation: maintainer-then-lift — A new configuration can only pass `check --base origin/main` once it is listed on main, so that listing has to come from the maintainer first in any case. After that the run only tightens two configurations and fixes code, which is the smallest lift of protection that lets the gates judge the work. If q-site-lib does not choose site-config, no new file exists, and the lift narrows to the two configurations.

Decision: maintainer-then-lift — by operator (Rémy Loubradou), 2026-12-14
Why: The site's configuration lands on main first so the run's tsconfig check can judge it; the run then lifts only the two configurations. Advocate: The strongest case for maintainer-direct: the change is small and mostly in protected files, so one hand-made change stays whole and reviewable without any lift of protection for an agent. Principles: S1, C4. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- Both options are turned on in tsconfig.json and tsconfig.test.json. `pnpm tsconfig:prune` removes their four entries, two from `tsconfig-baseline.json` and two from `tsconfig.test-baseline.json`, and each of those files keeps only isolatedDeclarations. `tsconfig.site-baseline.json` stays with no entry.
- What the options reveal is fixed in the code, never by a baseline entry or a comment that silences the compiler.
- The type-escapes plugin's behaviour on enums is unchanged: a declared enum is reported and a module-defined enum is not.
- isolatedDeclarations and the frozen shapes are out of scope.

Left open:

- q-enum-sample: how the module-defined enum case is kept, and what the page prints as the escape-free form of a declared enum.
- q-site-lib: where the site's files get the DOM lib.
- q-protected: how the protected changes land, which depends on the answer to q-site-lib.

Constraints:

- Prune from a commit where the options are on, with `pnpm tsconfig:prune` or phax's `prune-tsconfig` before-gate step. That step prunes the three configurations one after another and formats the three baseline files. Never edit any `*-baseline.json` by hand.
- A new configuration must resolve with no option of the strictest set looser and need no entry. It must not emit declarations, so that isolatedDeclarations is not asked of it.
- Regenerate docs/type-escapes/ with `pnpm gen:type-escapes-docs`. Never edit the pages by hand.
- The test that every sample is in a program `pnpm typecheck` checks keeps holding. If the site's files move to their own configuration, the test checks against every program `pnpm typecheck` runs.
- CI runs `pnpm typecheck` and `pnpm tsconfig:check` by script name, so a new configuration reaches CI through package.json and .github/ stays unchanged.
- AGENTS.md's guardrails sentence ends up naming `isolatedDeclarations` as the only debt, held in `tsconfig-baseline.json` and `tsconfig.test-baseline.json`.
- `pnpm check:full` and `pnpm site:build` pass at the end.

## 11. Docs page

None — The change pays off holdline's own debt and adds no feature. The only reader-facing page it touches is the generated no-ambient-value rule page, which `pnpm gen:type-escapes-docs` regenerates from the samples.

## 12. Decision log

- 2026-12-14 q-enum-sample decided temp-file — operator (Rémy Loubradou)
- 2026-12-14 q-site-lib decided site-config — operator (Rémy Loubradou)
- 2026-12-14 q-protected decided maintainer-then-lift — operator (Rémy Loubradou)
