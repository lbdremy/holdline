# Holding a TypeScript configuration to the strictest with holdline

For a maintainer holding a TypeScript project's compiler options to the strictest, and for the agent working in it.

holdline holds the options of each `tsconfig.json` of your project against the strictest set it ships, and keeps the
exceptions your project accepts in `tsconfig-baseline.json`, committed beside the code, each with its reason. An option
looser than the strictest, with no entry, fails the check. holdline reads the configuration `tsc --showConfig` prints
on stdin; you run `tsc`, and holdline never does.

Run every command from the folder that holds the configurations, usually the root of the project, inside a git
repository. Every flag is in [the CLI reference](cli/reference.md), the formats of the files in
[formats.md](formats.md), and the same pattern for Oxlint's findings in [oxlint.md](oxlint.md).

## The strictest set

An option is judged by its **effective value**: the value the resolved configuration sets, else, for a member of the
`strict` family, the value of `strict`, else the default of the running TypeScript. So `strict: true` satisfies every
member of the family the configuration does not set otherwise.

| Option                               | Strictest | Asked from TypeScript                          | Why                                                                         | Source                                       |
| ------------------------------------ | --------- | ---------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------- |
| `noImplicitAny`                      | `true`    | always                                         | A value without a type is never `any` by omission                           | steme's `tsconfig.strict` (through `strict`) |
| `strictNullChecks`                   | `true`    | always                                         | `null` and `undefined` are types, not members of every type                 | steme's `tsconfig.strict` (through `strict`) |
| `strictFunctionTypes`                | `true`    | always                                         | Parameters are checked contravariantly                                      | steme's `tsconfig.strict` (through `strict`) |
| `strictBindCallApply`                | `true`    | always                                         | `bind`, `call` and `apply` check their arguments                            | steme's `tsconfig.strict` (through `strict`) |
| `strictPropertyInitialization`       | `true`    | always                                         | A class property is assigned before it is read                              | steme's `tsconfig.strict` (through `strict`) |
| `strictBuiltinIteratorReturn`        | `true`    | 5.6                                            | A built-in iterator's return is `undefined`, not `any`                      | steme's `tsconfig.strict` (through `strict`) |
| `useUnknownInCatchVariables`         | `true`    | 4.4                                            | A caught value is `unknown`, not `any`                                      | steme's `tsconfig.strict` (through `strict`) |
| `alwaysStrict`                       | `true`    | always                                         | Every file is parsed in strict mode                                         | steme's `tsconfig.strict` (through `strict`) |
| `noUncheckedIndexedAccess`           | `true`    | 4.1                                            | An index access may be `undefined`                                          | steme's `tsconfig.strict`                    |
| `exactOptionalPropertyTypes`         | `true`    | 4.4                                            | An optional property is absent, never set to `undefined`                    | steme's `tsconfig.strict`                    |
| `noPropertyAccessFromIndexSignature` | `true`    | 4.2                                            | An index signature is read with brackets, so a typo is not a property       | phax's `tsconfig.json`                       |
| `noImplicitOverride`                 | `true`    | 4.3                                            | An overriding member says `override`                                        | phax's `tsconfig.json`                       |
| `noImplicitReturns`                  | `true`    | always                                         | Every path of a function returns, or none does                              | phax's `tsconfig.json`                       |
| `noFallthroughCasesInSwitch`         | `true`    | always                                         | A `case` does not fall into the next                                        | phax's `tsconfig.json`                       |
| `noUnusedLocals`                     | `true`    | always                                         | A local never read is dead code                                             | phax's `tsconfig.json`                       |
| `noUnusedParameters`                 | `true`    | always                                         | A parameter never read is dead code                                         | phax's `tsconfig.json`                       |
| `allowUnreachableCode`               | `false`   | always                                         | Unreachable code is an error, not a hint                                    | phax's `tsconfig.json`                       |
| `allowUnusedLabels`                  | `false`   | always                                         | An unused label is an error, not a hint                                     | phax's `tsconfig.json`                       |
| `verbatimModuleSyntax`               | `true`    | 5.0                                            | `import type` and `export type` say what is erased                          | steme's `tsconfig.strict`                    |
| `isolatedModules`                    | `true`    | always                                         | Each file can be compiled alone                                             | steme's `tsconfig.strict`                    |
| `erasableSyntaxOnly`                 | `true`    | 5.8                                            | No `enum`, namespace or parameter property: a numeric enum takes any number | steme's `typescript-soundness-holes`         |
| `noUncheckedSideEffectImports`       | `true`    | 5.6                                            | `import "./x"` must resolve                                                 | phax's `tsconfig.json`                       |
| `forceConsistentCasingInFileNames`   | `true`    | always                                         | One file is imported under one casing                                       | phax's `tsconfig.json`                       |
| `skipLibCheck`                       | `false`   | always                                         | Declaration files are type-checked, so a broken dependency shows            | steme's `typescript-soundness-holes`         |
| `isolatedDeclarations`               | `true`    | 5.5, when `declaration` or `composite` is true | A declaration file can be written from one file alone                       | steme's `tsconfig.declarations`              |

The sources are the four holdline's set is the union of: phax's `tsconfig.json`, steme's TypeScript pack
(`tsconfig.strict`, `tsconfig.declarations`), phax's `type-escapes` brief and steme's `typescript-soundness-holes`
brief. The last column names the one that asks for the option; several may. The members of the `strict` family are
asked through `strict`, which steme's `tsconfig.strict` sets. The `type-escapes` brief adds no compiler option beyond
the others: it asks for lint rules.

`isolatedDeclarations` is asked only of a configuration that emits declarations: `declaration` or `composite` is
`true`. The strictest value of `allowUnreachableCode` and `allowUnusedLabels` is `false`; unset, TypeScript gives them
no boolean, which is looser.

Options outside the set (`target`, `module`, `lib`, `paths`, `types`, …) are never judged and never written.

### The running TypeScript

`tsc --showConfig` prints no version, so holdline learns it in this order:

1. `--typescript X.Y.Z` (an optional `-prerelease` is allowed and ignored). Another form is a refused call, exit 64.
2. The `typescript` package installed in the working folder, or the nearest folder above, as Node finds a package.
3. Neither: exit 2, naming `--typescript`.

holdline asks no option the running release does not know, and takes the defaults of that release. TypeScript 6.0 and
after turn `strict` and `noUncheckedSideEffectImports` on when unset; 5.0 and after, `forceConsistentCasingInFileNames`.
A release above 7.0 is held to the set and the defaults of 7.0, the newest holdline ships, and every answer names both
releases.

## List each configuration once

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig init
tsc --showConfig -p tsconfig.test.json | holdline tsconfig init --project tsconfig.test.json
git add tsconfig.json tsconfig.test.json tsconfig-baseline.json
```

```
✓ tsconfig.json: added noUncheckedIndexedAccess, exactOptionalPropertyTypes, noPropertyAccessFromIndexSignature, noImplicitOverride, noImplicitReturns, noFallthroughCasesInSwitch, noUnusedLocals, noUnusedParameters, allowUnreachableCode, allowUnusedLabels, verbatimModuleSyntax, isolatedModules, erasableSyntaxOnly, isolatedDeclarations (TypeScript 7.0.2)
✓ wrote tsconfig-baseline.json: tsconfig.json with 1 exception, each with the reason `debt`
  skipLibCheck
  Run `tsc` and fix what the added options reveal.
```

`init` does two things for the configuration `--project` names (`tsconfig.json` by default):

- It adds to that file's `compilerOptions`, at their strictest, every option of the set that the resolved configuration
  does not set and whose effective value is looser. Every other byte stays: comments, trailing commas, order,
  indentation. When the configuration sets no `strict`, it writes `"strict": true` and not the family's members. Under
  TypeScript 7, where an unset `strict` is on, nothing of the family is written.
- It lists the configuration in `tsconfig-baseline.json`, creating the file when there is none, with one entry and the
  reason `debt` for every option the configuration sets looser (`skipLibCheck: true` above). Other configurations'
  entries stay.

It writes only the file `--project` names, never the one it extends. Run `tsc` after it and fix what the added options
reveal: the errors are yours to clear, and the baseline does not hold them.

`--project` is a path from the current folder, written with `/` (`./tsconfig.test.json` is `tsconfig.test.json`). It
names the configuration in the baseline. Pipe the configuration that file resolves to: if the file sets an option of
the set, `strict`, `declaration` or `composite` that the pipe holds otherwise, holdline exits 2 naming the option and
both values, instead of judging another configuration under this name. No other option is compared, since
`tsc --showConfig` leaves out some (`pretty`, `noErrorTruncation`) and prints others computed from the ones set.

`init` runs once per configuration: for one the baseline lists, it exits 2 naming `holdline tsconfig prune`, and
writes nothing. Commit the baseline: `prune` starts from the committed one.

## Check in CI, and before each commit

One line per configuration:

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json --base origin/main
```

```
✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (3f2a1c9)
```

`--base <ref>` is required in a git repository: without it `check` exits 64. `check` also compares the baseline file
with the one committed at the base, and fails when it grew since. The commit must be in the clone (`fetch-depth: 0` in
CI). See [Holding a baseline against the base](against-the-base.md). Where git does not answer (the folder is in no work tree, or git does not run), leave `--base` out: `check` compares with no base and ends with `– not compared with a base: not a git repository` (or `git not found`); a `--base` given there exits 2 (`no-git`).

TypeScript growth is judged on the whole file, whichever configuration is piped: a configuration newly listed, an
entry added to any configuration, or `debt` relabelled as an exception fails every `check` run.

```
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  tsconfig.test.json                  new configuration
  tsconfig.test.json  skipLibCheck    new
  tsconfig.json       skipLibCheck    debt → exception
```

Remove what grew. Only the maintainer raises the baseline, by landing the change on the base branch. Removing an entry,
or a whole configuration, never fails. Renames are not followed: the keys are configurations and options, not paths.

holdline cannot find your configurations: **a configuration never piped is never checked.** One that is weakened
beneath another shows under its own name: `tsconfig.test.json` extending a strict `tsconfig.json` and setting
`noUnusedLocals: false` fails as `tsconfig.test.json`, while `tsconfig.json` passes.

When something fails, one run lists every failure:

```
✗ looser than the strictest for TypeScript 7.0.2
  tsconfig.test.json  noUnusedLocals      false  strictest: true
✗ no longer needed — run `holdline tsconfig prune`
  tsconfig.test.json  skipLibCheck
✗ without a reason
  tsconfig.test.json  noUnusedParameters
✓ nothing grown since origin/main (3f2a1c9)
```

What each means, and what to do:

- **Looser than the strictest**: the option's effective value is looser, and no entry accepts it. The columns are the
  configuration, the option, its value (`unset` when it has no boolean default) and the strictest value. Fix the
  configuration. Only the maintainer accepts a new exception.
- **No longer needed**: an entry for an option the configuration now sets at its strictest, or that the running
  TypeScript's set does not ask. You turned something on. Run `prune`.
- **Without a reason**: an entry's `reason` is empty or only whitespace. Write one.

`check` never writes a file.

## Prune after turning an option on

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
```

```
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
  tsconfig.json  skipLibCheck
```

`prune` reads the baseline **committed at `HEAD`**, never the file in your working copy. It drops the entries of the
configuration `--project` names that are no longer needed, keeps every other entry and every listed configuration with
their reasons, adds nothing, and overwrites `tsconfig-baseline.json`. So an entry added or edited by hand and not
committed is erased: commit it first.

`--base <ref>` is required, and `prune` needs git: where git does not answer it exits 2 (`no-git`). `HEAD` starts
from the baseline committed at `HEAD`, and another commit's baseline is read the same way:

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base origin/main
```

The baseline committed at `HEAD` still caps the result. An entry `HEAD` no longer has stays dropped, a configuration
`HEAD` does not list is not written, and an entry the base does not have is never written. So a base other than `HEAD`
can only lower the file further, never restore what `HEAD` no longer accepts. With no baseline committed at `HEAD`,
`prune` exits 2 and writes nothing.

`prune` reports what it dropped from the base, not from the file it overwrites. The entries listed as dropped are the
base's entries for the configuration that the written file no longer holds: no longer needed, or absent at `HEAD`. The
written file holds only what both the base and `HEAD` hold, so an entry `HEAD` holds and the base does not is erased,
and is not listed. Under `--json`, `baseline` counts the base's entries for the configuration before pruning.

`prune` exits 0 once it has written, whatever is still looser: run `check` to know where you stand. For a
configuration that the base or `HEAD` does not list, it exits 2 naming `holdline tsconfig init`.

## Accept an exception

An agent fixes the configuration and does not add entries. The maintainer accepts an exception, by hand, as one entry
of `tsconfig-baseline.json` for one configuration and option, with its reason:

```json
{
  "config": "tsconfig.test.json",
  "option": "noUnusedLocals",
  "reason": "Tests declare fixtures that only some cases read."
}
```

- `config` is the path `--project` names, with `/` between folders. It must also appear in `configs`, the list of
  configurations holdline holds.
- `option` is a compiler option of the set.
- `reason` says why the option stays looser. `debt` is the reason `init` writes: an exception to be paid by turning the
  option on.
- There is at most one entry per configuration and option. There are no counts: an option is looser or it is not.

Commit the entry before you next run `prune`.

## In a phax run

phax (0.46 and later) runs a step's command without a shell, so it takes the pipe as an object, `"exit": "last"`
making holdline's exit the step's. `prune` runs as a protected writer before the gate, the one step phax lets rewrite
the baseline, with one pipe per configuration in its command list; `check` runs in the gate, one step per
configuration:

```json
{
  "gateProfiles": {
    "standard": {
      "protectedPaths": [],
      "beforeGate": [
        {
          "id": "prune-tsconfig",
          "command": [
            {
              "pipe": [
                "pnpm exec tsc --showConfig -p tsconfig.json",
                "pnpm exec holdline tsconfig prune --base HEAD"
              ],
              "exit": "last"
            },
            {
              "pipe": [
                "pnpm exec tsc --showConfig -p tsconfig.test.json",
                "pnpm exec holdline tsconfig prune --project tsconfig.test.json --base HEAD"
              ],
              "exit": "last"
            },
            "pnpm exec oxfmt tsconfig-baseline.json"
          ],
          "protectedWrites": ["tsconfig-baseline.json"],
          "runsFrom": ["tsconfig.json", "tsconfig.test.json"]
        }
      ],
      "steps": [
        {
          "command": {
            "pipe": [
              "pnpm exec tsc --showConfig -p tsconfig.json",
              "pnpm exec holdline tsconfig check --base origin/main"
            ],
            "exit": "last"
          },
          "surface": "local",
          "firing": "every-phase"
        },
        {
          "command": {
            "pipe": [
              "pnpm exec tsc --showConfig -p tsconfig.test.json",
              "pnpm exec holdline tsconfig check --project tsconfig.test.json --base origin/main"
            ],
            "exit": "last"
          },
          "surface": "local",
          "firing": "every-phase"
        }
      ]
    }
  }
}
```

- While the before-gate steps run, `HEAD` is the phase's base, so `prune` starts from the baseline committed there.
- `check` compares with `origin/main`, so the clone must hold it: `fetch-depth: 0` in CI, and a `git fetch origin` in
  the main checkout that phax's worktrees share. If the gate step exits 2 with `base-unresolved`, fetch, then
  `phax resume`. `*-baseline.json` stays a protected path.
- `runsFrom` names the tracked files the step runs from: here the configurations, which the agent then may not
  loosen. holdline and `tsc` run from `node_modules`, which no `runsFrom` can name, as every gate command already
  does.

## Exit codes

| Code | Meaning                                                                          |
| ---- | -------------------------------------------------------------------------------- |
| 0    | `check`: nothing fails. `init` and `prune`: the files are written.               |
| 1    | `check`: something fails.                                                        |
| 2    | No verdict, and nothing written.                                                 |
| 64   | The call itself is wrong, such as an unknown option or a `--typescript` not `X.Y.Z`. |
| 70   | A defect in holdline, or a file it could not read or write.                      |

holdline exits 2 when:

- stdin is a terminal, empty, or not JSON (tsc's error text is not);
- stdin is JSON that is not a resolved configuration (an Oxlint report is one), or a field holdline reads has another
  type, in which case the answer names the field and the `tsc` versions holdline accepts;
- the configuration `--project` names does not exist, is not JSON with comments, or sets an option of the set,
  `strict`, `declaration` or `composite` that the pipe holds otherwise (it is not the configuration piped);
- no `typescript` package is installed here or above, and `--typescript` is not given, or the installed one's version
  cannot be read;
- `check` or `prune` finds no `tsconfig-baseline.json`, or one that does not list the configuration;
- `init` finds the configuration already listed;
- `--base` names no commit (`base-unresolved`), or `prune`'s base or `HEAD` holds no baseline, or one that does not
  list the configuration;
- `--base` is given, or `prune` runs, where git does not answer: the folder is in no work tree, or git does not run
  (`no-git`);
- the baseline, or the one committed at the base of `check`, cannot be read, comes from a newer holdline, or has two entries for one configuration and option.

The refusals are checked in this order, the same for the three commands: stdin, the named configuration, the pipe, the
TypeScript version, then the baseline.

## `--json`

All three commands take `--json`. stdout then holds one `tsconfig-answer` document, refusals included, with the same
exit code:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-answer.schema.json",
  "tool": "tsconfig",
  "command": "check",
  "ok": false,
  "config": "tsconfig.json",
  "typescript": "7.0.2",
  "looser": [{ "option": "erasableSyntaxOnly", "value": false, "strictest": true }],
  "stale": [{ "option": "skipLibCheck", "reason": "debt" }],
  "unreasoned": [],
  "baseline": { "entries": 2, "debt": 1 }
}
```

`check` also names `base: { ref, commit }`, the commit `--base` names. It lists in `grownConfigs` the configurations
newly listed since it, and in `grown` every entry that grew, whichever configuration it is of, each with `config`,
`option` and `growth` (`new-entry` or `debt-relabelled`):

```json
"grownConfigs": ["tsconfig.test.json"],
"grown": [{ "config": "tsconfig.json", "option": "skipLibCheck", "growth": "debt-relabelled" }]
```

A refused run has no `base`. A `check` that compared with no base has `noBase` (`not-a-repository` or
`git-not-found`) instead of `base`, `grownConfigs` and `grown`.

`value` is `null` for an option that is unset and has no boolean default. When the running TypeScript is above 7.0, the
answer also has `newestSet: "7.0"`. A refused run has `refused: { reason, message }`, and its failure lists are empty.
`init` adds `written` (the baseline's file, the options added, the options accepted as debt, and the entries and debt
of the configuration), `prune` adds `pruned` (`base`, and the `dropped` entries with their reasons), and both leave the
failure lists empty. See [formats.md](formats.md) for the format and its JSON Schema.

## What holdline does not do

- It does not run `tsc`, resolve `extends` or read TypeScript's sources: it reads the piped configuration and ships the
  set.
- It does not find your configurations: each is piped in turn, and one never piped is never checked.
- It does not hold the type errors the stricter options reveal. `tsc` has no JSON report to hold them with.
- It does not judge options outside the set, nor what no compiler option closes (type predicates, assertion functions,
  `declare`, thrown errors): the linter's rules are for those.
- It writes an option only into the file `--project` names, never into the configuration it extends.
- It has no command that adds an entry to a listed configuration: only the maintainer does, by hand, with its reason.
- It does not raise a baseline: `check --base` fails on growth, and only the maintainer, by landing the change on the
  base branch, accepts a new entry or configuration.

## See also

- [Holding a baseline against the base](against-the-base.md): `--base`, growth, CI and phax wiring.
- [Formats](formats.md): `tsconfig-baseline`, `tsconfig-answer` and their JSON Schemas.
