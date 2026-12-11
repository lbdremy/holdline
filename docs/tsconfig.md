# Holding a TypeScript configuration to the strictest with holdline

This page is for a maintainer who holds the compiler options of a TypeScript project to their strictest values, and for
the agent that works in that project.

holdline compares the options of each `tsconfig.json` in your project with the strictest set of options that it ships.
The exceptions that your project accepts are kept in `tsconfig-baseline.json`, which you commit beside the code, and
each exception has its reason. When an option is looser than the strictest value and has no entry in the baseline, the
check fails. holdline reads on stdin the configuration that `tsc --showConfig` prints, so you run `tsc` yourself, and
holdline never does.

Run every command from the folder that holds the configurations, which is usually the root of the project, and run it
inside a git repository. Every flag is described in [the CLI reference](cli/reference.md), and the formats of the files
are described in [formats.md](formats.md). [oxlint.md](oxlint.md) applies the same pattern to Oxlint's findings.

## The strictest set

holdline judges an option by its **effective value**. The effective value is the value that the resolved configuration
sets. When the configuration does not set the option and the option is a member of the `strict` family, the effective
value is the value of `strict`. Otherwise it is the default of the TypeScript release that is running. So `strict: true`
satisfies every member of the family that the configuration does not set to another value.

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
| `erasableSyntaxOnly`                 | `true`    | 5.8                                            | No `enum`, namespace or parameter property, because a numeric enum takes any number | steme's `typescript-soundness-holes` |
| `noUncheckedSideEffectImports`       | `true`    | 5.6                                            | `import "./x"` must resolve                                                 | phax's `tsconfig.json`                       |
| `forceConsistentCasingInFileNames`   | `true`    | always                                         | One file is imported under one casing                                       | phax's `tsconfig.json`                       |
| `skipLibCheck`                       | `false`   | always                                         | Declaration files are type-checked, so a broken dependency shows            | steme's `typescript-soundness-holes`         |
| `isolatedDeclarations`               | `true`    | 5.5, when `declaration` or `composite` is true | A declaration file can be written from one file alone                       | steme's `tsconfig.declarations`              |

holdline's set is the union of four sources:

- phax's `tsconfig.json`
- steme's TypeScript pack, with `tsconfig.strict` and `tsconfig.declarations`
- phax's `type-escapes` brief
- steme's `typescript-soundness-holes` brief

The last column of the table names the source that asks for the option, although several sources may ask for the same
one. The members of the `strict` family are asked for through `strict`, which steme's `tsconfig.strict` sets. The
`type-escapes` brief asks for lint rules, and it adds no compiler option beyond those of the other sources.

`isolatedDeclarations` is asked only of a configuration that emits declarations, which is one where `declaration` or
`composite` is `true`. The strictest value of `allowUnreachableCode` and `allowUnusedLabels` is `false`. When these two
options are unset, TypeScript gives them no boolean value, and that counts as looser.

holdline never judges and never writes the options outside the set, such as `target`, `module`, `lib`, `paths` and
`types`.

### The running TypeScript

`tsc --showConfig` does not print the TypeScript version, so holdline finds the version in this order:

1. It takes the version from `--typescript X.Y.Z`. A `-prerelease` suffix is allowed and ignored. Any other form makes
   the call wrong, and holdline exits 64.
2. It reads the `typescript` package that is installed in the working folder, or in the nearest folder above it, which
   it finds the same way that Node finds a package.
3. When neither gives a version, holdline exits 2, and its message names `--typescript`.

holdline asks for no option that the running release does not know, and it takes the defaults of that release. From
TypeScript 6.0 on, `strict` and `noUncheckedSideEffectImports` are on when they are unset. From TypeScript 5.0 on, the
same holds for `forceConsistentCasingInFileNames`. When the running release is above 7.0, holdline holds it to the set
and the defaults of 7.0, which is the newest release that holdline ships, and every answer names both releases.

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

`init` does two things for the configuration that `--project` names, which is `tsconfig.json` by default.

- It adds options to that file's `compilerOptions`. For every option of the set that the resolved configuration does not
  set, and whose effective value is looser, it writes the option at its strictest value. Every other byte of the file
  stays as it was, including comments, trailing commas, order and indentation. When the configuration does not set
  `strict`, `init` writes `"strict": true` instead of the members of the family. Under TypeScript 7, an unset `strict`
  is already on, so `init` writes nothing of the family.
- It lists the configuration in `tsconfig-baseline.json`, and it creates that file if there is none. For every option
  that the configuration sets to a looser value, it writes one entry with the reason `debt`, as it did for
  `skipLibCheck: true` in the output above. The entries of other configurations stay as they are.

`init` writes only the file that `--project` names, and never the file that this configuration extends. After `init`,
run `tsc` and fix what the added options reveal, because those errors are yours to clear and the baseline does not hold
them.

`--project` takes a path from the current folder, written with `/`, so `./tsconfig.test.json` is the same as
`tsconfig.test.json`. This path names the configuration in the baseline. Pipe in the configuration that this file
resolves to. If the file sets an option of the set, or `strict`, `declaration` or `composite`, to a value that differs
from the one in the pipe, holdline exits 2 and names the option and both values. That way it does not judge another
configuration under this name. No other option is compared, because `tsc --showConfig` leaves some options out, such as
`pretty` and `noErrorTruncation`, and it prints others that it computes from the ones that are set.

`init` runs once per configuration. For a configuration that the baseline already lists, it exits 2, names `holdline
tsconfig prune`, and writes nothing. Commit the baseline after `init`, because `prune` starts from the committed one.

## Check in CI, and before each commit

Run one line per configuration:

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json --base origin/main
```

```
✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (3f2a1c9)
```

`--base <ref>` is required in a git repository, and without it `check` exits 64. With it, `check` also compares the
baseline file with the one committed at the base, and it fails when the file grew since then. The base commit must be in
the clone, so set `fetch-depth: 0` in CI. See [Holding a baseline against the base](against-the-base.md) for more.

Sometimes git does not answer, because the folder is in no work tree or git does not run. In that case, leave `--base`
out. `check` then compares with no base, and its output ends with `– not compared with a base: not a git repository`, or
with `git not found` as the reason. If you give `--base` there, holdline exits 2 with `no-git`.

For TypeScript, growth is judged on the whole baseline file, whichever configuration is piped. So every `check` run
fails when a configuration is newly listed, when an entry is added to any configuration, or when `debt` is relabelled as
an exception.

```
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  tsconfig.test.json                  new configuration
  tsconfig.test.json  skipLibCheck    new
  tsconfig.json       skipLibCheck    debt → exception
```

Remove what grew. Only the maintainer raises the baseline, and they do so by landing the change on the base branch.
Removing an entry, or a whole configuration, never fails. Renames are not followed, because the keys are configurations
and options, not paths.

holdline cannot find your configurations, so **a configuration that is never piped is never checked.** When one
configuration is weakened beneath another, the failure shows under its own name. For example, if `tsconfig.test.json`
extends a strict `tsconfig.json` and sets `noUnusedLocals: false`, the check fails for `tsconfig.test.json`, while
`tsconfig.json` passes.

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

Here is what each failure means, and what to do about it.

- **Looser than the strictest.** The option's effective value is looser, and no entry accepts it. The columns give the
  configuration, the option, its value and the strictest value. The value is `unset` when the option has no boolean
  default. Fix the configuration, because only the maintainer accepts a new exception.
- **No longer needed.** There is an entry for an option that the configuration now sets at its strictest, or that the
  running TypeScript's set does not ask for. This means that you turned something on, so run `prune`.
- **Without a reason.** An entry's `reason` is empty or holds only whitespace. Write a reason for it.

`check` never writes a file.

## Prune after turning an option on

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
```

```
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
  tsconfig.json  skipLibCheck
```

`prune` reads the baseline **committed at `HEAD`**, and never the file in your working copy. For the configuration that
`--project` names, it drops the entries that are no longer needed. It keeps every other entry and every listed
configuration with their reasons, adds nothing, and overwrites `tsconfig-baseline.json`. So an entry that you added or
edited by hand and did not commit is erased, which is why you should commit it first.

`--base <ref>` is required, and `prune` needs git. When git does not answer, `prune` exits 2 with `no-git`. With `--base
HEAD`, `prune` starts from the baseline committed at `HEAD`, and it reads the baseline of another commit the same way:

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base origin/main
```

Even with another base, the baseline committed at `HEAD` still caps the result. An entry that `HEAD` no longer has stays
dropped, a configuration that `HEAD` does not list is not written, and an entry that the base does not have is never
written. So a base other than `HEAD` can only lower the file further, and it never restores what `HEAD` no longer
accepts. When no baseline is committed at `HEAD`, `prune` exits 2 and writes nothing.

`prune` reports what it dropped from the base, not from the file that it overwrites. The entries listed as dropped are
the base's entries for the configuration that the written file no longer holds, either because they are no longer needed
or because they are absent at `HEAD`. The written file holds only what both the base and `HEAD` hold. So an entry that
`HEAD` holds and the base does not is erased, and it is not listed. Under `--json`, `baseline` counts the base's entries
for the configuration before pruning.

`prune` exits 0 once it has written the file, whatever is still looser, so run `check` to know where you stand. When the
base or `HEAD` does not list the configuration, `prune` exits 2 and names `holdline tsconfig init`.

## Accept an exception

An agent fixes the configuration and does not add entries. The maintainer accepts one exception by hand, or many at
once with `raise`.

**One entry, by hand**, in `tsconfig-baseline.json`, for one configuration and option, with its reason:

```json
{
  "config": "tsconfig.test.json",
  "option": "noUnusedLocals",
  "reason": "Tests declare fixtures that only some cases read."
}
```

- `config` is the path that `--project` names, with `/` between folders. The same path must also appear in `configs`,
  which is the list of configurations that holdline holds.
- `option` is a compiler option of the set.
- `reason` says why the option stays looser. `init` writes the reason `debt`, which marks an exception to be paid by
  turning the option on.
- There is at most one entry per configuration and option. Entries have no counts, because an option is either looser or
  it is not.

Commit the entry before you next run `prune`.

**Many at once, with `raise`**, for example after a holdline release adds options to the strictest set:

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig raise
```

```
✓ raised tsconfig-baseline.json from HEAD (3f2a1c9): tsconfig.json, 1 added, with the reason `debt`
  tsconfig.json  noUncheckedSideEffectImports  new
! no longer needed, kept: `prune` drops them once the raise is on the base
  tsconfig.json  skipLibCheck
→ format tsconfig-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base
  git commit -m 'chore(tsconfig): raise tsconfig-baseline.json, 1 added' -- tsconfig-baseline.json
```

`raise [--project <path>] [--reason <text>]` starts from the baseline committed at `HEAD` and adds an entry for every
looser option of that one configuration that has none. Every other configuration and entry stays. You format the file,
commit it and land it on the base: see [Raising a baseline](against-the-base.md#raising-a-baseline).

`raise` never lists a configuration: for one that `HEAD`'s baseline does not list, it exits 2 naming
`holdline tsconfig init`. To raise several configurations, commit each raise before the next: a `raise` of another
configuration refuses a file that differs from `HEAD`'s (`baseline-modified`).

## In a phax run

phax 0.46 and later runs the command of a step without a shell, so you write the pipe as an object. Its `"exit": "last"`
makes holdline's exit code the exit code of the step. `prune` runs before the gate as a protected writer, which is the
only step that phax lets rewrite the baseline, and its command list holds one pipe per configuration. `check` runs in
the gate, with one step per configuration:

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
- `check` compares with `origin/main`, so the clone must hold that branch. Set `fetch-depth: 0` in CI, and run `git
  fetch origin` in the main checkout, which phax's worktrees share. If the gate step exits 2 with `base-unresolved`,
  fetch, and then run `phax resume`. `*-baseline.json` stays a protected path.
- `runsFrom` names the tracked files that the step runs from. Here those files are the configurations, so the agent may
  not loosen them. holdline and `tsc` run from `node_modules`, which no `runsFrom` can name, as is already the case for
  every gate command.

## Exit codes

| Code | Meaning                                                                          |
| ---- | -------------------------------------------------------------------------------- |
| 0    | `check`: nothing fails. `init`, `prune` and `raise`: the files are written. |
| 1    | `check`: something fails.                                                        |
| 2    | No verdict, and nothing written.                                                 |
| 64   | The call itself is wrong, such as an unknown option, a `--typescript` not `X.Y.Z` or an empty `--reason`. |
| 70   | A defect in holdline, or a file it could not read or write.                      |

holdline exits 2 in each of these cases:

- stdin is a terminal, is empty, or is not JSON. The error text that `tsc` prints is not JSON.
- stdin is JSON that is not a resolved configuration, such as an Oxlint report.
- A field that holdline reads has another type. The answer then names the field and the `tsc` versions that holdline
  accepts.
- The configuration that `--project` names does not exist or is not JSON with comments.
- The configuration that `--project` names sets an option of the set, or `strict`, `declaration` or `composite`, to a
  value that differs from the pipe, which means that it is not the configuration piped.
- No `typescript` package is installed here or above and `--typescript` is not given, or the version of the installed
  package cannot be read.
- `check` or `prune` finds no `tsconfig-baseline.json`, or finds one that does not list the configuration.
- `init` finds that the configuration is already listed.
- `raise` finds no baseline committed at `HEAD` (`no-baseline`), or finds one that does not list the configuration
  (`not-listed`), or the baseline in the working copy differs from `HEAD`'s (`baseline-modified`).
- `--base` names no commit, which is reported as `base-unresolved`.
- The base of `prune`, or `HEAD`, holds no baseline, or holds one that does not list the configuration.
- `--base` is given, or `prune` or `raise` runs, where git does not answer, because the folder is in no work tree or git does not
  run. This is reported as `no-git`.
- The baseline, or the one committed at the base of `check`, cannot be read, comes from a newer holdline, or has two
  entries for one configuration and option.

holdline checks for these refusals in the same order for all four commands:

1. stdin
2. the named configuration
3. the pipe
4. the TypeScript version
5. the baseline

## `--json`

All four commands take `--json`. With it, stdout holds one `tsconfig-answer` document, even when the run is refused,
and the exit code stays the same:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.2.0/json/tsconfig-answer.schema.json",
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

`check` also gives `base: { ref, commit }`, which names the commit that `--base` names. In `grownConfigs`, it lists the
configurations that are newly listed since that commit. In `grown`, it lists every entry that grew, whichever
configuration the entry belongs to. Each entry in `grown` has `config`, `option` and `growth`, and the value of `growth`
is `new-entry` or `debt-relabelled`:

```json
"grownConfigs": ["tsconfig.test.json"],
"grown": [{ "config": "tsconfig.json", "option": "skipLibCheck", "growth": "debt-relabelled" }]
```

A refused run has no `base`. When `check` compared with no base, the answer has `noBase` instead of `base`,
`grownConfigs` and `grown`, and the value of `noBase` is `not-a-repository` or `git-not-found`.

`value` is `null` for an option that is unset and has no boolean default. When the running TypeScript is above 7.0, the
answer also has `newestSet: "7.0"`. A refused run has `refused: { reason, message }`, and its failure lists are empty.

`init` adds `written`, which holds the baseline's file, the options added, the options accepted as debt, and the entries
and debt of the configuration. `prune` adds `pruned`, which holds `base` and the `dropped` entries with their reasons.
Both commands leave the failure lists empty.

`raise` answers with `command: "raise"` and a `raised` key. It holds the commit the raise started `from`, the `reason`,
and the `added` and `gone` entries of the configuration, by option, with their reasons. `raise` leaves the failure
lists empty. See [formats.md](formats.md) for the format and its JSON Schema.

## What holdline does not do

- It does not run `tsc`, resolve `extends` or read TypeScript's sources. It reads the piped configuration, and the set
  ships with holdline.
- It does not find your configurations. You pipe each one in turn, and a configuration that is never piped is never
  checked.
- It does not hold the type errors that the stricter options reveal, because `tsc` has no JSON report to hold them with.
- It does not judge options outside the set. It also does not judge what no compiler option closes, such as type
  predicates, assertion functions, `declare` and thrown errors, because the linter's rules are for those.
- It writes an option only into the file that `--project` names, and never into the configuration that this file
  extends.
- It never commits a raise. `raise` writes the file, and `check --base` fails on the raise as growth until the
  maintainer lands it on the base branch, as for a configuration newly listed.

## See also

- [Holding a baseline against the base](against-the-base.md) covers `--base`, growth, and the wiring for CI and phax.
- [Formats](formats.md) describes `tsconfig-baseline`, `tsconfig-answer` and their JSON Schemas.
