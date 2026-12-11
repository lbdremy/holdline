# Holding Oxlint's findings with holdline

This page is for a maintainer who adds holdline to a project that Oxlint lints, and for the agent that works in that
project.

holdline keeps the exceptions that your project accepts in a file named `oxlint-baseline.json`, which you commit beside
the code. Each exception in that file comes with its reason. An exception is either an Oxlint diagnostic or a comment
that turns a rule off, such as `oxlint-disable…` or `eslint-disable…`. When the code has anything beyond what the file
accepts, the check fails. holdline does not run Oxlint itself. You run Oxlint, and holdline reads Oxlint's JSON report
on stdin.

Run every command from the folder that you run Oxlint in, which is usually the root of the project. That folder must be
inside a git repository.

## Write the baseline once

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint init
git add oxlint-baseline.json
```

```
✓ wrote oxlint-baseline.json: 42 entries, each with the reason `debt`
```

`init` writes one entry for each file, rule and kind that your code has today, and it gives each entry its count. The
reason of each entry is `debt`, which means that a clean-up should pay it off. When a directive gives its own reason
after ` -- `, `init` uses that text as the reason instead. If the file already exists, `init` writes nothing and exits
2.

A directive that names no rule, such as `// oxlint-disable-next-line`, turns every rule off, so no entry in the baseline
can accept it. When `init` finds such a directive, it still writes the baseline, but it also names the file and line of
the directive and exits 1. Then name the rules that the directive turns off, or remove it.

Commit the file, because `prune` starts from the committed one.

The `--type-aware` flag needs `oxlint-tsgolint` to be installed in your project. If you lint without type-aware rules,
drop the flag, and drop it from every command alike.

Pipe the same Oxlint command into `init`, `check`, `prune` and `raise`. Never use `--quiet` or any other flag that leaves
diagnostics out of the report, because holdline counts only what the report holds. A diagnostic that is left out counts
as fixed, so `prune` drops its entry. For example, `--quiet` makes Oxlint leave the warnings out, so `prune` drops every
entry for a warning. The next run without `--quiet` then fails on all of them.

## Check in CI, and before each commit

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
```

```
✓ oxlint: nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)
```

In a git repository, `--base <ref>` is required, and without it `check` exits 64. `check` also compares the baseline
file with the one committed at the base, and it fails when the baseline grew since then. So the base commit must be in
the clone, which in CI means setting `fetch-depth: 0`. See [Holding a baseline against the base](against-the-base.md).

Oxlint's `check` reads git's list of files whatever the base is. So when git does not answer, because there is no work
tree or no git, `check` exits 2 either way. The reason it gives is `no-git` when you passed `--base`, and `no-file-list`
when you did not.

The command uses `|| true` because Oxlint exits 1 when it finds errors, and that includes the errors that your baseline
accepts. Under `pipefail`, which GitHub Actions' `shell: bash` uses, that exit alone would fail the pipeline. With `||
true`, holdline judges the result instead. If Oxlint crashes, it prints no valid report, so holdline exits 2.

When something fails, one run lists every failure:

```
✗ past the baseline
  src/cli/run.ts     no-console                  line        0 → 1
  src/core/parse.ts  typescript/no-explicit-any  diagnostic  2 → 3
✗ above what the code has — run `holdline oxlint prune`
  src/legacy/old.ts  unicorn/no-process-exit     line        2 → 1
✗ without a reason
  src/core/io.ts     no-await-in-loop            diagnostic
✗ a directive that names no rule
  src/adapters/git.ts:14  oxlint-disable-next-line
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  src/cli/run.ts     no-console                  line        0 → 1, new
  src/core/parse.ts  typescript/no-explicit-any  diagnostic  2 → 3
  src/legacy/old.ts  unicorn/no-process-exit     line        debt → exception
  src/core/load.ts   no-await-in-loop            diagnostic  2 → 3, renamed from src/core/read.ts
```

The two numbers on a line are the entry's count and the count found in the code. Under the grown heading, they are the
count at the base and the count in the baseline instead. Here is what to do for each heading:

- **Grown**: since the base, an entry is new, its count is higher, or its `debt` reason was relabelled as an exception.
  Remove that growth. Only the maintainer raises the baseline, by landing the change on the base branch. When git sees
  that a file was renamed, as after a `git mv` or a staged or committed rename, the file keeps its entries. A plain `mv`
  is not followed, so the moved file's entries fail as new until you stage the move.
- **Past the baseline**: fix the code. Only the maintainer accepts a new exception.
- **Above what the code has**: you fixed something, so run `prune`.
- **Without a reason**: the `reason` of an entry is empty. Write one.
- **A directive that names no rule**: name the rules, or remove the directive.

`check` never writes a file.

## Prune after fixing code

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint prune --base HEAD
```

```
✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 1 dropped
  src/legacy/old.ts  unicorn/no-process-exit     line        2 → 1
  src/core/parse.ts  typescript/no-explicit-any  diagnostic  1 → 0, dropped
```

`prune` reads the baseline **committed at `HEAD`**, and never the file in your working copy. It lowers each count to
what the code has and drops the entries that reach 0. It keeps every reason, and it adds or raises nothing. Then it
overwrites `oxlint-baseline.json`. So if you added or edited an entry by hand and did not commit it, `prune` erases that
entry, which is why you should commit it first.

`--base <ref>` is required, and `prune` needs git. When git does not answer, `prune` exits 2 with `no-git`. With `--base
HEAD`, `prune` starts from the baseline committed at `HEAD`, and it reads the baseline of another commit in the same
way:

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint prune --base origin/main
```

The baseline committed at `HEAD` still caps the result. Each count is the lowest of three counts, which are the base's
count, `HEAD`'s count and what the code has. An entry that `HEAD` no longer has stays dropped, and an entry that the
base does not have is not written. So a base other than `HEAD` can only lower the file further, and it never restores
what `HEAD` no longer accepts. When no baseline is committed at `HEAD`, `prune` exits 2 and writes nothing.

`prune` exits 0 once it has written the file, even when something is still past the baseline. Run `check` to know where
you stand.

## Accept an exception

An agent fixes the code and does not add entries. The maintainer accepts one exception by hand, many at once with
`raise`, or a whole kind of file in Oxlint's configuration.

**One entry, by hand.** Write an entry for one file, rule and kind, with its reason:

```json
{
  "file": "src/legacy/old.ts",
  "rule": "unicorn/no-process-exit",
  "kind": "line",
  "count": 1,
  "reason": "The legacy entry point ends the process with its own code until it is removed."
}
```

- `file` is the path from the folder that holdline runs in, with `/` between folders.
- `rule` is written as `plugin/rule`, such as `typescript/no-explicit-any`. The rules of the `eslint` plugin are written
  without their plugin, so write `no-console` and not `eslint/no-console`. An unused disable directive has the rule
  `unused-disable-directive`.
- `kind` is `diagnostic` for a finding in the report. It is `line` for a `…-disable-next-line` or `…-disable-line`
  comment, and `file` for a `…-disable` comment.
- `count` is how many the code may have. holdline never records lines, so moving code changes nothing.
- There is at most one entry for each file, rule and kind. To accept one more, raise the `count` of that entry.

A new directive is an exception of its own, with the kind `line` or `file`. Writing its reason in the comment does not
accept it. Commit the entry before you next run `prune`.

**Many at once, with `raise`**, after turning a rule on:

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint raise
```

`raise [--reason <text>]` starts from the baseline committed at `HEAD`, adds what is past it, raises the counts and
writes the file. You format it, commit it and land it on the base: see
[Raising a baseline](against-the-base.md#raising-a-baseline).

The header says which reason the added entries took:

- ``the added with the reason `debt` ``, or with your `--reason` text;
- ``the added: 3 with the reason `debt`, 2 with their directives' own``, when some directives give a reason after
  ` -- `, or `the added 2 with their directives' own` when all do;
- nothing, when it only raised counts. An entry whose count is raised keeps its reason.

A directive that names no rule cannot be accepted. `raise` writes the rest, names the directive's file and line, exits
1 and prints no `git commit` command. Name its rules, or remove it, then restore the file (`git restore
oxlint-baseline.json`) and run `raise` again: the file the first run wrote holds neither `HEAD`'s entries nor the new
raise, so a run on it is refused with `baseline-modified`.

**For a whole kind of file**, such as every test or every script, turn the rule off in the `overrides` of your Oxlint
configuration, and say why there. The baseline has no globs, so it cannot do this.

## Exit codes

| Code | Meaning                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------- |
| 0    | `check`: nothing fails. `init`, `prune` and `raise`: the baseline is written. |
| 1    | `check`: something fails. `init` and `raise`: a directive names no rule (the baseline is written). |
| 2    | No verdict, and nothing written. |
| 64   | The call itself is wrong, such as an unknown option or an empty `--reason`. |
| 70   | A defect in holdline, or a file it could not read or write.                                    |

holdline exits 2 in each of these cases:

- stdin is a terminal or is empty, or it is not JSON or not Oxlint's report. It also exits 2 when a field that holdline
  reads is missing or has another type.
- The report covers a different number of files than holdline lists, or git cannot list the files.
- `init` finds a baseline already there.
- `check` finds no baseline, or `prune` finds none committed at the base or at `HEAD`. The same holds when the base
  names no commit, which is reported as `base-unresolved`.
- `raise` finds no baseline committed at `HEAD` (`no-baseline`), or the baseline in the working copy differs from
  `HEAD`'s (`baseline-modified`).
- git cannot list the renames since the base.
- `--base` is given, or `prune` or `raise` runs, where git does not answer. This happens when the folder is in no work tree or when
  git does not run, and it is reported as `no-git`.
- The baseline, or the one committed at the base, cannot be read, comes from a newer holdline, or has two entries for
  one file, rule and kind.

## `--json`

All four commands take `--json`. With it, stdout holds one `check-answer` document, even when the run is refused, and
the exit code stays the same:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.2.0/json/check-answer.schema.json",
  "tool": "oxlint",
  "command": "check",
  "ok": false,
  "past": [{ "file": "src/cli/run.ts", "rule": "no-console", "kind": "line", "baseline": 0, "found": 1 }],
  "stale": [],
  "unreasoned": [],
  "ruleless": [],
  "baseline": { "entries": 42, "debt": 30 }
}
```

`check` also names the commit that `--base` names, in `base: { ref, commit }`. It lists in `grown` every entry that grew
since that commit. Each item in `grown` has a `growth`, which is `new-entry`, `higher-count` or `debt-relabelled`. Each
item also has `base` for the base's count and `count` for the baseline's count, and it has `renamedFrom` when the file
was renamed:

```json
"grown": [{ "file": "src/core/load.ts", "rule": "no-await-in-loop", "kind": "diagnostic", "growth": "higher-count", "base": 2, "count": 3, "renamedFrom": "src/core/read.ts" }]
```

A refused run has no `base`, and it has `refused: { reason, message }`. The Knip and TypeScript answers set a `noBase`
key when `check` compares with no base. That key never appears in this answer, because Oxlint's `check` is refused
without git. `prune` adds `pruned`, and `init` adds `written`. `prune` also leaves the four failure lists empty. In
`pruned`, `found` is the count that was written, which is what the code has, capped by the count at `HEAD`.

`raise` answers with `command: "raise"` and a `raised` key. It holds the commit the raise started `from`, the `reason`,
and the `added`, `raised` and `gone` entries, each added entry with the reason it took. `raise` leaves `past`, `stale`
and `unreasoned` empty, and `ruleless` lists the directives that name no rule. See [formats](formats.md).

## The files holdline reads

holdline reads the directives of the files that meet all of these conditions:

- The file is tracked by git, or it is untracked and git does not ignore it. Hidden files and folders are included, and
  Oxlint lints them too.
- Its extension is `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts` or `.tsx`.
- It is outside the `ignorePatterns` of the `.oxlintrc.json` in the folder that holdline runs in.

The number of these files must equal the report's `number_of_files`, so that holdline never reads a report of part of
the project as a clean one:

```
✗ Oxlint linted 118 files; holdline reads the directives of 164. Lint the whole project (`oxlint -f json .`).
```

Lint the whole project with `.`. If the numbers still differ, Oxlint walks a different set of files than the conditions
above describe. For example, `--ignore-path` can change that set, and so can files of another extension. holdline reads
`ignorePatterns` only from the `.oxlintrc.json` at the root of the folder it runs in, so it does not read them from
`oxlint.config.ts` or from a nested configuration. holdline does not support such a layout yet.

## In a phax run

From version 0.46 on, phax runs the command of a step without a shell. So phax takes the pipe as an object, written as
`{ "pipe": [producer, consumer], "exit": "last" }`. With `"exit": "last"`, the step exits with holdline's exit code, as
a shell pipe does without `pipefail`. So Oxlint's exit 1 for the findings that your baseline accepts does not fail the
step. When Oxlint cuts a report short, it is holdline that refuses the report, with exit 2. `prune` runs before the gate
as a protected writer, which is the one step that phax lets rewrite the baseline. `check` runs in the gate:

```json
{
  "gateProfiles": {
    "standard": {
      "protectedPaths": [],
      "beforeGate": [
        {
          "id": "prune-lint",
          "command": [
            {
              "pipe": [
                "pnpm exec oxlint --type-aware --report-unused-disable-directives-severity=error -f json .",
                "pnpm exec holdline oxlint prune --base HEAD"
              ],
              "exit": "last"
            },
            "pnpm exec oxfmt oxlint-baseline.json"
          ],
          "protectedWrites": ["oxlint-baseline.json"],
          "runsFrom": [".oxlintrc.json"]
        }
      ],
      "steps": [
        {
          "command": {
            "pipe": [
              "pnpm exec oxlint --type-aware --report-unused-disable-directives-severity=error -f json .",
              "pnpm exec holdline oxlint check --base origin/main"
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

- While the before-gate steps run, `HEAD` is the base of the phase. So `prune` starts from the baseline committed there,
  and it does not read the agent's own edits to the file.
- `check` compares with `origin/main`, so the clone must hold that branch. In CI, that means `fetch-depth: 0`. In the
  main checkout, which phax's worktrees share, it means running `git fetch origin`. If the gate step exits 2 with
  `base-unresolved`, fetch, then run `phax resume`. `*-baseline.json` stays a protected path.
- The formatter that runs after `prune` is your project's own, and you need it if your project formats JSON differently
  from how holdline writes it. A protected writer owns the format of what it writes, so both commands go in one step.
- `runsFrom` names the tracked files that the step runs from. holdline and Oxlint run from `node_modules`, which no
  `runsFrom` can name, and every gate command already runs from there. Name the configuration that decides what Oxlint
  reports, which is `.oxlintrc.json`. You can also name the lockfile if you choose to, and the agent can then change no
  dependency.

## Oxlint versions

holdline reads the report of Oxlint 1.93.0 to 1.96.0. A report carries no version number, so holdline also reads the
report of a newer release, as long as the fields that holdline reads are unchanged. If one of those fields moves,
holdline exits 2 and names the field.

## What holdline does not do

- It does not run Oxlint or choose its flags.
- It does not read which rules your configuration turns on, and the only thing it reads from the configuration is
  `ignorePatterns`. When a rule is turned off, its findings vanish from the report, and `prune` then drops their
  entries. So guard the configuration itself.
- It never commits a raise. `raise` writes the file, and `check --base` fails on the raise as growth until the
  maintainer lands it on the base branch.

## See also

- [Refusing the type escapes Oxlint does not see](type-escapes.md): holdline's plugin for type predicates, assertion
  functions, ambient values and definite-assignment `!`.
- [Holding a baseline against the base](against-the-base.md): `--base`, growth, renames, CI and phax wiring.
- [Formats](formats.md): `oxlint-baseline`, `check-answer`, `oxlint-report` and their JSON Schemas.
- [Command reference](cli/reference.md): every command and option.
