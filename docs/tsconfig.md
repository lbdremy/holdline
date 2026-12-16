# Holding a TypeScript configuration to the strictest with holdline

This page is for a maintainer who holds the compiler options of a TypeScript project to their strictest values, and for
the agent that works in that project.

holdline compares the options of each `tsconfig.json` in your project with the strictest set of options that it ships.
The exceptions that your project accepts are kept in one baseline file per configuration, which you commit beside the
code, and each exception has its reason. When an option is looser than the strictest value and has no entry in the
configuration's file, the check fails. holdline reads on stdin the configuration that `tsc --showConfig` prints, so you run `tsc` yourself, and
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

## One baseline file per configuration

Each configuration's exceptions are in its own file, named after the configuration: its path with the final `.json`
replaced by `-baseline.json`.

| Configuration              | Its baseline file                   |
| -------------------------- | ----------------------------------- |
| `tsconfig.json`            | `tsconfig-baseline.json`            |
| `tsconfig.test.json`       | `tsconfig.test-baseline.json`       |
| `packages/a/tsconfig.json` | `packages/a/tsconfig-baseline.json` |

Every command reads and writes only the file of the configuration that `--project` names. So a prune or a raise of one
configuration never touches another's file, and several of them chain with no commit between them.

A file names its configuration under `config`, and holds one entry per option:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.3.0/json/tsconfig-baseline.schema.json",
  "$comment": "Written by holdline: the compiler options this configuration keeps looser than the strictest, each with its reason. Turn an option on and run `holdline tsconfig prune` to remove its entry; only the maintainer adds one, by hand, with its reason.",
  "config": "tsconfig.test.json",
  "entries": [
    {
      "option": "skipLibCheck",
      "reason": "debt"
    }
  ]
}
```

## List each configuration once

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig init
tsc --showConfig -p tsconfig.test.json | holdline tsconfig init --project tsconfig.test.json
git add tsconfig.json tsconfig.test.json tsconfig-baseline.json tsconfig.test-baseline.json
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
- It writes the configuration's own baseline file. For every option that the configuration sets to a looser value, it
  writes one entry with the reason `debt`, as it did for `skipLibCheck: true` in the output above. It writes no other
  baseline file.

Of the configurations, `init` writes only the one that `--project` names, and never the file that it extends. After
`init`, run `tsc` and fix what the added options reveal, because those errors are yours to clear and the baseline does
not hold them.

`--project` takes a path from the current folder, written with `/`, so `./tsconfig.test.json` is the same as
`tsconfig.test.json`. The path ends with `.json` and stays under the current folder: an absolute path, or one with a
`..` segment, exits 64. This path names the configuration in its baseline file. Pipe in the configuration that this
file resolves to. If the file sets an option of the set, or `strict`, `declaration` or `composite`, to a value that differs
from the one in the pipe, holdline exits 2 and names the option and both values. That way it does not judge another
configuration under this name. No other option is compared, because `tsc --showConfig` leaves some options out, such as
`pretty` and `noErrorTruncation`, and it prints others that it computes from the ones that are set.

`init` runs once per configuration. When the configuration's file already holds it, `init` exits 2, names `holdline
tsconfig prune`, and writes nothing:

```
✗ tsconfig.test-baseline.json already holds tsconfig.test.json; `init` runs once per configuration. Run `holdline tsconfig prune` to lower it (pipe `tsc --showConfig -p tsconfig.test.json` into `holdline tsconfig prune --project tsconfig.test.json`).
```

Commit the baseline file after `init`, because `prune` starts from the committed one.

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
configuration's baseline file with the one committed at the base, and it fails when the file grew since then. The base commit must be in
the clone, so set `fetch-depth: 0` in CI. See [Holding a baseline against the base](against-the-base.md) for more.

Sometimes git does not answer, because the folder is in no work tree or git does not run. In that case, leave `--base`
out. `check` then compares with no base, and its output ends with `– not compared with a base: not a git repository`, or
with `git not found` as the reason. If you give `--base` there, holdline exits 2 with `no-git`.

For TypeScript, growth is judged on the named configuration's own file, and another configuration's file never enters
it. The `check` fails when an entry is added to that file or when `debt` is relabelled as an exception. A
configuration whose file the base lacks is newly listed, and each of its entries is new:

```
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  tsconfig.test.json                new configuration
  tsconfig.test.json  skipLibCheck  new
```

Remove what grew. Only the maintainer raises the baseline, and they do so by landing the change on the base branch.
Removing an entry never fails. Renames are not followed, because the keys are configurations and options, not paths.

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

`prune` reads the configuration's baseline file **committed at `HEAD`**, and never the one in your working copy. It
drops the entries that are no longer needed, keeps every other entry with its reason, adds nothing, and overwrites that
file alone. So an entry that you added or edited by hand and did not commit is erased, which is why you should commit
it first.

Prunes of several configurations chain with no commit between them. Say that `tsconfig.test.json` extends
`tsconfig.json`, both keep `erasableSyntaxOnly` off, and you turn it on in `tsconfig.json`. Prune each configuration:

```
$ tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
  tsconfig.json  erasableSyntaxOnly
$ tsc --showConfig -p tsconfig.test.json | holdline tsconfig prune --project tsconfig.test.json --base HEAD
✓ pruned tsconfig.test-baseline.json from HEAD: tsconfig.test.json, 1 dropped
  tsconfig.test.json  erasableSyntaxOnly
$ git status --short
 M tsconfig-baseline.json
 M tsconfig.json
 M tsconfig.test-baseline.json
```

Both files keep their drop, in whichever order you run the two prunes.

`--base <ref>` is required, and `prune` needs git. When git does not answer, `prune` exits 2 with `no-git`. With `--base
HEAD`, `prune` starts from the baseline committed at `HEAD`, and it reads the baseline of another commit the same way:

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base origin/main
```

Even with another base, the file committed at `HEAD` still caps the result. An entry that `HEAD` no longer has stays
dropped, and an entry that the base does not have is never written. So a base other than `HEAD` can only lower the file
further, and it never restores what `HEAD` no longer accepts. When `HEAD` holds no file for the configuration, `prune`
exits 2 and writes nothing.

`prune` reports what it dropped from the base, not from the file that it overwrites. The entries listed as dropped are
the base's entries for the configuration that the written file no longer holds, either because they are no longer needed
or because they are absent at `HEAD`. The written file holds only what both the base and `HEAD` hold. So an entry that
`HEAD` holds and the base does not is erased, and it is not listed. Under `--json`, `baseline` counts the base's entries
for the configuration before pruning.

`prune` exits 0 once it has written the file, whatever is still looser, so run `check` to know where you stand. When the
base or `HEAD` holds no file for the configuration, `prune` exits 2. When the base holds none, its message names
`holdline tsconfig init`.

## Accept an exception

An agent fixes the configuration and does not add entries. The maintainer accepts one exception by hand, or many at
once with `raise`.

**One entry, by hand**, in the configuration's own file, such as `tsconfig.test-baseline.json`, under `entries`:

```json
{
  "option": "noUnusedLocals",
  "reason": "Tests declare fixtures that only some cases read."
}
```

- `option` is a compiler option of the set.
- `reason` says why the option stays looser. `init` writes the reason `debt`, which marks an exception to be paid by
  turning the option on.
- There is at most one entry per option. Entries have no counts, because an option is either looser or it is not.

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

`raise [--project <path>] [--reason <text>]` starts from the configuration's file committed at `HEAD` and adds an entry
for every looser option that has none. Every entry stays. You format the file, commit it and land it on the base: see
[Raising a baseline](against-the-base.md#raising-a-baseline). To raise several configurations, run one `raise` per
configuration. Each writes its own file, so you need no commit between them.

`raise` never lists a configuration: for one that `HEAD` holds no file for, it exits 2 naming
`holdline tsconfig init`.

## In a phax run

phax 0.46 and later runs the command of a step without a shell, so you write the pipe as an object. Its `"exit": "last"`
makes holdline's exit code the exit code of the step. `prune` runs before the gate as a protected writer, which is the
only step that phax lets rewrite the baselines. Its command list holds one pipe per configuration, then the formatter
over every file, and `protectedWrites` lists each file. `check` runs in the gate, with one step per configuration:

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
            {
              "pipe": [
                "pnpm exec tsc --showConfig -p tsconfig.site.json",
                "pnpm exec holdline tsconfig prune --project tsconfig.site.json --base HEAD"
              ],
              "exit": "last"
            },
            "pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json"
          ],
          "protectedWrites": ["tsconfig-baseline.json", "tsconfig.site-baseline.json", "tsconfig.test-baseline.json"],
          "runsFrom": ["tsconfig.json", "tsconfig.test.json", "tsconfig.site.json"]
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
        },
        {
          "command": {
            "pipe": [
              "pnpm exec tsc --showConfig -p tsconfig.site.json",
              "pnpm exec holdline tsconfig check --project tsconfig.site.json --base origin/main"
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
- A protected path `*-baseline.json` at the root covers the files of the configurations at the root. A configuration in
  a subfolder has its file in that subfolder, such as `packages/a/tsconfig-baseline.json`, and needs its own protected
  path.
- `runsFrom` names the tracked files that the step runs from. Here those files are the configurations, so the agent may
  not loosen them. holdline and `tsc` run from `node_modules`, which no `runsFrom` can name, as is already the case for
  every gate command.

## Upgrading from 0.2.0

holdline 0.2.0 wrote every configuration into one `tsconfig-baseline.json`. When that file lists anything but
`tsconfig.json` alone, `check` refuses it:

```
✗ tsconfig-baseline.json holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with `holdline tsconfig split`, then commit the split.
```

`init` refuses it the same way. A file that lists only `tsconfig.json` is already that configuration's file, and needs
no split.

Split it once, before any `prune` or `raise`:

```sh
holdline tsconfig split
```

```
✓ split tsconfig-baseline.json (0.1.0) into 3 files, every entry and reason kept
  tsconfig.json       tsconfig-baseline.json       3 entries
  tsconfig.site.json  tsconfig.site-baseline.json  0 entries
  tsconfig.test.json  tsconfig.test-baseline.json  3 entries
→ check and prune each configuration as before:
  tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
  tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
  tsc --showConfig -p tsconfig.site.json | holdline tsconfig check --project tsconfig.site.json --base origin/main
  tsc --showConfig -p tsconfig.site.json | holdline tsconfig prune --project tsconfig.site.json --base HEAD
  tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json --base origin/main
  tsc --showConfig -p tsconfig.test.json | holdline tsconfig prune --project tsconfig.test.json --base HEAD
→ wherever your wiring names tsconfig-baseline.json (to protect, format or add), name:
  tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json
→ format them as the project does, then commit the split alone:
  git add -- tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json
  git commit -m 'chore(tsconfig): split tsconfig-baseline.json into 3 files' -- tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json
```

Then, in this order:

1. Change the wiring: wherever it names `tsconfig-baseline.json` to protect, format or add it, name the files listed. In
   a phax run, that means one protected write and one formatter argument per file.
2. Format the files as your project does.
3. Commit the split with the printed lines. Until then, `prune` and `raise` refuse the file committed at `HEAD`:

```
✗ tsconfig-baseline.json at `HEAD` holds configurations other than tsconfig.json alone: split it once with `holdline tsconfig split` and commit the split, then prune.
```

A base that still holds the old file is read per configuration, so `check --base origin/main` shows that the split added
nothing.

`split` reads the working copy only, with no stdin and no git, and it never stages or commits. It has no `--json`, which
exits 64 as an unknown option. It exits 2, writing and removing nothing, when:

- there is no `tsconfig-baseline.json`, or it already holds `tsconfig.json` alone: there is nothing to split
- the file cannot be read, or holds two entries for one configuration and option
- it lists a configuration whose file would leave the current folder
- it lists a configuration whose folder does not exist
- it lists two configurations whose files are one where case is ignored, such as `tsconfig.test.json` and
  `Tsconfig.test.json`
- a file that it would write already exists

`split` names each configuration as the baseline files do: `./tsconfig.test.json` and `tsconfig.test.json` are one
configuration, named `tsconfig.test.json`, and its file holds the entries of both.

It writes `tsconfig-baseline.json` last, so a write that fails leaves the old file whole.

When the old file does not list `tsconfig.json`, `split` removes it, and the printed lines commit the removal.

## Exit codes

| Code | Meaning                                                                          |
| ---- | -------------------------------------------------------------------------------- |
| 0    | `check`: nothing fails. `init`, `prune`, `raise` and `split`: the files are written. |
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
- `tsconfig-baseline.json` lists configurations other than `tsconfig.json` alone (`legacy-baseline`). `check` and `init` refuse it in the
  working copy, and `prune` and `raise` at `HEAD`. See [Upgrading from 0.2.0](#upgrading-from-020).
- The configuration is not held (`no-baseline`): `check` finds no file for it, `prune` finds none committed at the base
  or at `HEAD`, or `raise` finds none at `HEAD`.
- The file names another configuration under `config` (`not-listed`).
- `init` finds that the configuration's file already holds it (`already-listed`).
- The file of `raise` in the working copy differs from `HEAD`'s (`baseline-modified`).
- `--base` names no commit, which is reported as `base-unresolved`.
- `--base` is given, or `prune` or `raise` runs, where git does not answer, because the folder is in no work tree or git does not
  run. This is reported as `no-git`.
- A baseline file that the command reads cannot be read, comes from a newer holdline, or has two entries for one
  option.

A configuration that is not held is named with the command that lists it:

```
✗ no tsconfig.test-baseline.json to compare tsconfig.test.json with: list it once with `holdline tsconfig init` (pipe `tsc --showConfig -p tsconfig.test.json` into `holdline tsconfig init --project tsconfig.test.json`).
```

A file that names another configuration is refused with both names:

```
✗ tsconfig.test-baseline.json names tsconfig.json, not tsconfig.test.json: each configuration's baseline file names its own configuration.
```

`check`, `init`, `prune` and `raise` check for these refusals in the same order:

1. stdin
2. the named configuration
3. the pipe
4. the TypeScript version
5. a `tsconfig-baseline.json` that lists configurations other than `tsconfig.json` alone
6. the baseline

## `--json`

`check`, `init`, `prune` and `raise` take `--json`; `split` does not. With it, stdout holds one `tsconfig-answer`
document, even when the run is refused, and the exit code stays the same:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.3.0/json/tsconfig-answer.schema.json",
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

`check` also gives `base: { ref, commit }`, which names the commit that `--base` names. Both `grownConfigs` and
`grown` cover the named configuration only. `grownConfigs` holds it when the base lacks its file, and `grown` lists its
entries that grew. Each entry in `grown` has `config`, `option` and `growth`, and the value of `growth` is `new-entry` or
`debt-relabelled`:

```json
"grownConfigs": [],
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
- It never commits a raise or a split. `raise` writes the file, and `check --base` fails on the raise as growth until
  the maintainer lands it on the base branch, as for a configuration newly listed.

## See also

- [Holding a baseline against the base](against-the-base.md) covers `--base`, growth, and the wiring for CI and phax.
- [Formats](formats.md) describes `tsconfig-baseline`, `tsconfig-answer` and their JSON Schemas.
