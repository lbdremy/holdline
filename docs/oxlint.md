# Holding Oxlint's findings with holdline

For a maintainer adding holdline to a project linted by Oxlint, and for the agent working in it.

holdline keeps the exceptions your project accepts in `oxlint-baseline.json`, committed beside the code, each with its
reason. An exception is an Oxlint diagnostic, or a comment that turns a rule off (`oxlint-disable…` or
`eslint-disable…`). Anything the code has beyond that file fails the check. holdline reads Oxlint's JSON report on
stdin; you run Oxlint.

Run every command from the folder you run Oxlint in, usually the root of the project, inside a git repository.

## Write the baseline once

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint init
git add oxlint-baseline.json
```

```
✓ wrote oxlint-baseline.json: 42 entries, each with the reason `debt`
```

`init` writes one entry per file, rule and kind your code has today, with its count. The reason is `debt`, to be paid
by a clean-up, or the text the directives give after ` -- ` when they give one. When the file exists, `init` writes
nothing and exits 2.

A directive that names no rule (`// oxlint-disable-next-line`) turns every rule off, so no entry can accept it. `init`
still writes the baseline, names the directive's file and line, and exits 1. Name its rules, or remove it.

Commit the file: `prune` starts from the committed one.

`--type-aware` needs `oxlint-tsgolint` installed in your project. If you lint without type-aware rules, drop the flag,
in every command alike.

Pipe the same Oxlint command into `init`, `check` and `prune`, and never use `--quiet` or any other flag that leaves
diagnostics out of the report. holdline counts what the report holds: a diagnostic left out counts as fixed, and
`prune` drops its entry. With `--quiet`, Oxlint leaves the warnings out, so `prune` drops every entry for a warning,
and the next run without `--quiet` fails on all of them.

## Check in CI, and before each commit

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
```

```
✓ oxlint: nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)
```

`--base <ref>` is required in a git repository: without it `check` exits 64. `check` also compares the baseline file
with the one committed at the base, and fails when it grew since. The commit must be in the clone (`fetch-depth: 0` in
CI). See [Holding a baseline against the base](against-the-base.md). Oxlint's `check` reads git's list of files
whatever the base, so where git does not answer (no work tree, or no git) it exits 2 either way: `no-git` with
`--base`, `no-file-list` without.

Why `|| true`: Oxlint exits 1 when it finds errors, including those your baseline accepts. Under `pipefail` (GitHub
Actions' `shell: bash`), that alone would fail the pipeline. holdline judges instead. If Oxlint crashes, it prints no
valid report, and holdline exits 2.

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

The two numbers are the entry's count and the count found; under grown, the base's count and the baseline's. What to
do:

- **Grown**: a new entry, a higher count, or `debt` relabelled as an exception, since the base. Remove it. Only the
  maintainer raises the baseline, by landing the change on the base branch. A file git sees renamed (`git mv`, staged
  or committed) keeps its entries; a plain `mv` is not followed, and its entries fail as new until the move is staged.
- **Past the baseline**: fix the code. Only the maintainer accepts a new exception.
- **Above what the code has**: you fixed something. Run `prune`.
- **Without a reason**: an entry's `reason` is empty. Write one.
- **A directive that names no rule**: name the rules, or remove it.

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

`prune` reads the baseline **committed at `HEAD`**, never the file in your working copy. It lowers each count to what
the code has, drops the entries that reach 0, keeps every reason, adds or raises nothing, and overwrites
`oxlint-baseline.json`. So an entry added or edited by hand and not committed is erased: commit it first.

`--base <ref>` is required, and `prune` needs git: where git does not answer it exits 2 (`no-git`). `HEAD` starts
from the baseline committed at `HEAD`, and another commit's baseline is read the same way:

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint prune --base origin/main
```

The baseline committed at `HEAD` still caps the result. Each count is the least of the base's, `HEAD`'s and what the
code has, an entry `HEAD` no longer has stays dropped, and an entry the base does not have is not written. So a base
other than `HEAD` can only lower the file further, never restore what `HEAD` no longer accepts. With no baseline
committed at `HEAD`, `prune` exits 2 and writes nothing.

`prune` exits 0 once it has written, whatever is still past. Run `check` to know where you stand.

## Accept an exception

An agent fixes the code and does not add entries. The maintainer accepts an exception in one of two ways.

**One entry, by hand**, for one file, rule and kind, with its reason:

```json
{
  "file": "src/legacy/old.ts",
  "rule": "unicorn/no-process-exit",
  "kind": "line",
  "count": 1,
  "reason": "The legacy entry point ends the process with its own code until it is removed."
}
```

- `file` is the path from the folder holdline runs in, with `/` between folders.
- `rule` is `plugin/rule`, such as `typescript/no-explicit-any`. Rules of the `eslint` plugin are written bare:
  `no-console`, not `eslint/no-console`. An unused disable directive is `unused-disable-directive`.
- `kind` is `diagnostic` (a finding in the report), `line` (`…-disable-next-line`, `…-disable-line`) or `file`
  (`…-disable`).
- `count` is how many the code may have. Lines are never recorded, so moving code changes nothing.
- There is at most one entry per file, rule and kind. To accept one more, raise its `count`.

A new directive is an exception of its own, kind `line` or `file`: writing its reason in the comment does not accept
it. Commit the entry before you next run `prune`.

**For a whole kind of file** (every test, every script), turn the rule off in the `overrides` of your Oxlint
configuration, and say why there. The baseline has no globs.

## Exit codes

| Code | Meaning                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------- |
| 0    | `check`: nothing fails. `init` and `prune`: the baseline is written.                            |
| 1    | `check`: something fails. `init`: a directive names no rule (the baseline is written).          |
| 2    | No verdict, and nothing written.                                                               |
| 64   | The call itself is wrong, such as an unknown option.                                           |
| 70   | A defect in holdline, or a file it could not read or write.                                    |

holdline exits 2 when:

- stdin is a terminal, empty, not JSON or not Oxlint's report, or a field holdline reads is missing or has another
  type;
- the report covers another number of files than holdline lists, or git cannot list them;
- `init` finds a baseline already there;
- `check` finds none, or `prune` finds none committed at the base or at `HEAD`, or the base names no commit
  (`base-unresolved`);
- git cannot list the renames since the base;
- `--base` is given, or `prune` runs, where git does not answer: the folder is in no work tree, or git does not run
  (`no-git`);
- the baseline, or the one committed at the base, cannot be read, comes from a newer holdline, or has two entries for one file, rule and kind.

## `--json`

All three commands take `--json`. stdout then holds one `check-answer` document, refusals included, with the same exit
code:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/check-answer.schema.json",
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

`check` also names `base: { ref, commit }`, the commit `--base` names, and lists in `grown` every entry that grew
since it, each with `growth` (`new-entry`, `higher-count` or `debt-relabelled`), the base's `base` count, the
baseline's `count`, and `renamedFrom` when the file was renamed:

```json
"grown": [{ "file": "src/core/load.ts", "rule": "no-await-in-loop", "kind": "diagnostic", "growth": "higher-count", "base": 2, "count": 3, "renamedFrom": "src/core/read.ts" }]
```

A refused run has no `base`, and has `refused: { reason, message }`. The answer's `noBase` key, which the Knip and
TypeScript answers set when `check` compares with no base, never appears here: without git, Oxlint's `check` is refused. `prune` adds `pruned`, `init` adds `written`, and `prune` leaves the
four failure lists empty. In `pruned`, `found` is the count written: what the code has, capped by `HEAD`'s count. See
[formats](formats.md).

## The files holdline reads

holdline reads the directives of:

- the files git tracks, and the untracked files git does not ignore, hidden files and folders included (Oxlint lints
  them too);
- with the extension `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts` or `.tsx`;
- outside the `ignorePatterns` of the `.oxlintrc.json` in the folder it runs in.

Their number must equal the report's `number_of_files`, so that a report of part of the project is never read as a
clean one:

```
✗ Oxlint linted 118 files; holdline reads the directives of 164. Lint the whole project (`oxlint -f json .`).
```

Lint the whole project (`.`). If the numbers still differ, Oxlint walks another set of files than the rule above, for
example because of `--ignore-path`, or files of another extension. holdline reads `ignorePatterns` only from the
`.oxlintrc.json` at the root of the folder it runs in: not from `oxlint.config.ts`, nor from a nested configuration.
holdline does not support such a layout yet.

## In a phax run

phax (0.46 and later) runs a step's command without a shell, so it takes the pipe as an object: `{ "pipe": [producer,
consumer], "exit": "last" }`. With `"exit": "last"`, holdline's exit is the step's, as in a shell pipe without
`pipefail`: Oxlint's exit 1 for the findings your baseline accepts does not fail it, and a report Oxlint cut short is
holdline's to refuse (exit 2). `prune` runs as a protected writer before the gate, the one step phax lets rewrite the
baseline, and `check` runs in the gate:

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

- While the before-gate steps run, `HEAD` is the phase's base, so `prune` starts from the baseline committed there and
  the agent's own edits to the file are not read.
- `check` compares with `origin/main`, so the clone must hold it: `fetch-depth: 0` in CI, and a `git fetch origin` in
  the main checkout that phax's worktrees share. If the gate step exits 2 with `base-unresolved`, fetch, then
  `phax resume`. `*-baseline.json` stays a protected path.
- The formatter after `prune` is your project's, if it formats JSON otherwise than holdline writes it; a protected
  writer owns the format of what it writes, so both commands are one step.
- `runsFrom` names the tracked files the step runs from. holdline and Oxlint run from `node_modules`, which no
  `runsFrom` can name, as every gate command already does. Name the configuration that decides what Oxlint reports
  (`.oxlintrc.json`), and the lockfile if you choose to, which then forbids the agent any change of dependency.

## Oxlint versions

holdline reads the report of Oxlint 1.93.0 to 1.96.0. A report carries no version number, so a newer release is read
too as long as the fields holdline reads are unchanged. If one moves, holdline exits 2 and names it.

## What holdline does not do

- It does not run Oxlint or choose its flags.
- It does not read which rules your configuration turns on (only `ignorePatterns`). A rule turned off makes its
  findings vanish, and `prune` then drops their entries. Guard the configuration itself.
- It does not raise a baseline: `check --base` fails on growth, and only the maintainer, by landing the change on the
  base branch, accepts a new entry.

## See also

- [Holding a baseline against the base](against-the-base.md): `--base`, growth, renames, CI and phax wiring.
- [Formats](formats.md): `oxlint-baseline`, `check-answer`, `oxlint-report` and their JSON Schemas.
- [Command reference](cli/reference.md): every command and option.
