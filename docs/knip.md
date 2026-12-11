# Holding Knip's dead code with holdline

This guide is for a maintainer who adds holdline to a project that Knip checks, and for the agent that works in that
project.

holdline records the dead code that your project accepts in a file named `knip-baseline.json`, which you commit beside
the code. Each entry in that file gives its reason. An entry stands for one Knip issue, which Knip identifies by a file,
an issue type such as `files`, `exports` or `dependencies`, and a name. When the code has anything beyond what that file
lists, the check fails. holdline reads the reports from Knip's two modes, but it does not run Knip, so you run Knip
yourself.

Run every command from the folder where you run Knip, which is usually the root of the project. That folder must be
inside a git repository.

## Run Knip in both modes

holdline comes with its own Knip reporter, named `@lbdremy/holdline/knip-reporter`, and holdline reads the report that
this reporter prints. Knip loads the reporter by name from your `node_modules`, so install holdline first. You run Knip
twice, once in the default mode and once in production mode. Some findings come only from the production run, such as an
export that only a test uses, and those findings count too.

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
  holdline knip check --report reports/knip-default.json --report -
```

- `--no-exit-code` makes Knip exit with 0 for the findings that your baseline accepts, because holdline decides whether
  they pass. With this option, a non-zero exit means that Knip itself failed, for example because of a bad option, a
  crash or a configuration file that it could not load. When Knip cannot load a configuration file, it still prints its
  report and exits with 2, even with `--no-exit-code`. Do not add `|| true`.
- `&&` stops at the first command that fails, so holdline never reads the default report of a run that failed. The
  command removes the old report first, so holdline never reads a file that an earlier run left as if it were the
  current one.
- In the pipe, the pipe's exit code is holdline's. When the production run fails, holdline gets either nothing to read
  or a report that records the configuration file Knip could not load, and it refuses both with exit 2. If you also want
  Knip's own exit code to fail the pipe, add `set -o pipefail`.
- `--output-file` writes the default report to a file, and `--report <file>` makes holdline read that file. `--report -`
  makes holdline read stdin, which carries the production report. You can repeat `--report`, but you can give `-` only
  once.
- When you give no `--report`, holdline reads stdin as the only report.
- Add `reports/` to `.gitignore`.

Pass the same reports to `init`, `check`, `prune` and `raise`.

## Write the baseline once

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
  holdline knip init --report reports/knip-default.json --report -
git add knip-baseline.json
```

```
✓ wrote knip-baseline.json: 42 entries, each with the reason `debt`
```

`init` writes one entry for each file, issue type and name that the reports hold. When both modes report the same issue,
it still writes only one entry. Each entry gets the reason `debt`, which means that a clean-up should pay it off. If the
file already exists, `init` writes nothing and exits with 2.

Commit the file, because `prune` starts from the committed version.

## Check in CI, and before each commit

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
  holdline knip check --report reports/knip-default.json --report - --base origin/main
```

```
✓ knip: nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)
```

In a git repository, `--base <ref>` is required, and `check` exits with 64 without it. `check` also compares the
baseline file with the version committed at the base, and it fails when the baseline has grown since then. The baseline
has grown when it has an entry that the base does not have, or when an entry that was `debt` is now labelled as an
exception. The base's commit must be in the clone, so set `fetch-depth: 0` in CI. For more, see [Holding a baseline
against the base](against-the-base.md).

Git may not answer, because the folder is in no work tree or because git does not run. In that case, leave `--base` out.
`check` then compares with no base, and it ends its output with `– not compared with a base: not a git repository`, or
with `git not found`. If you give `--base` there, `check` exits with 2 and the reason `no-git`.

```
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  src/cli/run.ts     exports  runLegacy         new
  src/core/parse.ts  exports  parseLegacy       debt → exception
  src/core/load.ts   files    src/core/load.ts  debt → exception, renamed from src/core/read.ts
```

- **Grown**: remove the entry. Only the maintainer raises the baseline, and they do it by landing the change on the base
  branch.
- When git sees that a file was renamed, because you used `git mv` and the move is staged or committed, the file keeps
  its entries. The name of a `files` entry then follows the file. Git does not follow a plain `mv`, so the file's
  entries fail as new until you stage the move.

When something fails, one run lists every failure:

```
✗ past the baseline
  src/cli/run.ts     exports  runLegacy
  src/core/parse.ts  exports  parseLegacy
✗ no longer found — run `holdline knip prune`
  src/legacy/old.ts  files    src/legacy/old.ts
✗ without a reason
  src/core/io.ts     exports  readAll
✗ a configuration hint — fix Knip's configuration
  entry-empty  src/nope.ts
✓ nothing grown since origin/main (3f2a1c9)
```

What to do:

- **Past the baseline**: remove the dead code. Only the maintainer accepts a new exception.
- **No longer found**: you removed something, so run `prune`.
- **Without a reason**: an entry's `reason` is empty, so write one.
- **A configuration hint**: see [Configuration hints](#configuration-hints) below.

`check` never writes a file. A finding is never tied to a line, so moving code changes nothing.

## Prune after removing dead code

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
  holdline knip prune --report reports/knip-default.json --report - --base HEAD
```

```
✓ pruned knip-baseline.json from HEAD: 1 dropped
  src/legacy/old.ts  files  src/legacy/old.ts
```

`prune` reads the baseline **committed at `HEAD`**, and never the file in your working copy. It drops the entries that
Knip no longer finds, keeps every reason and adds nothing, and then it overwrites `knip-baseline.json`. An entry that
you added by hand but did not commit is therefore erased, so commit it first.

`--base <ref>` is required, and `prune` needs git. When git does not answer, `prune` exits with 2 and the reason
`no-git`. With `--base HEAD`, `prune` starts from the baseline committed at `HEAD`, and it reads another commit's
baseline in the same way:

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
  holdline knip prune --report reports/knip-default.json --report - --base origin/main
```

Even then, the baseline committed at `HEAD` limits the result. An entry that `HEAD` no longer has stays dropped, and an
entry that the base does not have is not written. When no baseline is committed at `HEAD` or at the base, `prune` exits
with 2 and writes nothing. Once `prune` has written the file, it exits with 0, whatever is still past the baseline. Run
`check` to know where you stand.

## Accept a finding

An agent removes the dead code and does not add entries. The maintainer accepts one finding by hand, many at once
with `raise`, or a whole kind of file in Knip's configuration.

**One entry, by hand**, with its reason:

```json
{
  "file": "src/legacy/old.ts",
  "type": "exports",
  "name": "parseLegacy",
  "reason": "Called by the plugin loader, which Knip cannot see, until it is rewritten."
}
```

- `file` is the path from the folder where holdline runs, with `/` between folders.
- `type` is Knip's issue type, such as `files`, `dependencies`, `devDependencies`, `unlisted`, `unresolved`, `exports`,
  `types` or `enumMembers`.
- `name` is the name that Knip files the issue under. It is the export, the package, the enum member such as
  `Color.Teal`, or the file.
- The baseline holds at most one entry for each file, type and name, and the entries are ordered by file, type and name.
  Lines are never recorded.

Commit the entry before you next run `prune`.

**Many at once, with `raise`**, after making Knip stricter:

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
  holdline knip raise --report reports/knip-default.json --report -
```

```
✓ raised knip-baseline.json from HEAD (3f2a1c9): 2 added, with the reason `debt`
  package.json       dependencies  left-pad           new
  src/cli/run.ts     exports       runLegacy          new
! no longer found, kept: a type renamed or turned off? `prune` drops them once the raise is on the base
  src/legacy/old.ts  files         src/legacy/old.ts
→ format knip-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base
  git commit -m 'chore(knip): raise knip-baseline.json, 2 added' -- knip-baseline.json
```

`raise [--reason <text>]` starts from the baseline committed at `HEAD`, adds every finding it holds no entry for, and
writes the file. You format it, commit it and land it on the base: see
[Raising a baseline](against-the-base.md#raising-a-baseline).

The baseline has no globs. To accept a whole kind of file, configure Knip with `ignore` or `ignoreDependencies` instead,
and say why in that configuration.

## Configuration hints

Knip reports hints about its own configuration, for example an `entry` that matches no file or an `ignore` that is
redundant. holdline's reporter keeps these hints. A hint makes `check` fail, and it makes `init` and `prune` refuse to
run. A hint also makes `raise` refuse. No baseline can hold a hint, and a configuration that Knip itself calls wrong makes Knip's findings untrustworthy.
Fix Knip's configuration, and then run the command again.

Only the default run gives hints. Knip gives none in a `--production` run, and none in any run with `--no-config-hints`.
Each report records whether its run gave hints. When none of the reports you give comes from a run that gave hints,
`init`, `check`, `prune` and `raise` refuse with exit 2, and they name the default run as the report to add. So always give the
default run's report, even when the production run's report is the one you care about. Do not use `--no-config-hints` to
quiet a hint, because the default run's report would then be refused too.

## Why every command gets the same reports

holdline counts what the reports hold. If you leave out the production report, a finding that only the production run
gives counts as removed, and `prune` drops its entry. A report may also fail to cover a type that the baseline holds,
for example when a run with `--include` leaves out `exports`. holdline refuses such a report with exit 2 rather than
reading it as clean. Pass the default and production reports to `init`, `check`, `prune` and `raise` alike.

## Exit codes

| Code | Meaning                                                              |
| ---- | -------------------------------------------------------------------- |
| 0    | `check`: nothing fails. `init`, `prune` and `raise`: the baseline is written. |
| 1    | `check`: something fails.                                            |
| 2    | No verdict, and nothing written.                                     |
| 64   | The call itself is wrong, such as an unknown option, `--report -` twice or an empty `--reason`. |
| 70   | A defect in holdline, or a file it could not read or write.          |

holdline exits with 2 in these cases:

- stdin is a terminal or is empty, is not JSON, or is not a `knip-report`, or one of its fields moved. When stdin holds
  the output of Knip's own JSON reporter, holdline names it as such.
- A `--report` file is missing or cannot be read.
- The report comes from a newer holdline.
- A report comes from a Knip run that could not load a configuration file. Knip itself exits with 2 in that case.
- None of the reports given has Knip's configuration hints, which happens with a `--production` run or with
  `--no-config-hints`. Give the default run's report too.
- `init`, `prune` or `raise` meets a configuration hint.
- The baseline is missing or cannot be read, or it has two entries for one file, type and name.
- A baseline entry has a type that no report covers.
- `init` finds a baseline already there, or `prune` finds none at its base.
- `raise` finds no baseline committed at `HEAD` (`no-baseline`), or the baseline in the working copy differs from
  `HEAD`'s (`baseline-modified`).
- `--base` names no commit, which gives the reason `base-unresolved`, or the baseline committed at that commit cannot be
  read.
- `--base` is given, or `prune` or `raise` runs, where git does not answer because the folder is in no work tree or git does not
  run. The reason is then `no-git`.
- Git cannot list the renames since the base.

## `--json`

All four commands take `--json`. With it, stdout holds one `knip-answer` document, even when the command refuses, and
the exit code stays the same. For example:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.2.0/json/knip-answer.schema.json",
  "tool": "knip",
  "command": "check",
  "ok": false,
  "past": [{ "file": "src/core/parse.ts", "type": "exports", "name": "parseLegacy" }],
  "stale": [],
  "unreasoned": [],
  "hints": [],
  "baseline": { "entries": 42, "debt": 30 }
}
```

`check` also gives `base: { ref, commit }`, which names the commit that `--base` names. It lists in `grown` every entry
that grew since that commit. Each of these entries has a `growth` field, which is `new-entry` or `debt-relabelled`, and
a `renamedFrom` field when the file was renamed:

```json
"grown": [{ "file": "src/core/load.ts", "type": "files", "name": "src/core/load.ts", "growth": "debt-relabelled", "renamedFrom": "src/core/read.ts" }]
```

A refused run has no `base`, and it has `refused: { reason, message }`. When a ref names no commit, the run is refused
with the reason `base-unresolved`. A `check` that compared with no base has `noBase` in place of `base` and `grown`, and
the value of `noBase` is `not-a-repository` or `git-not-found`. `prune` adds `pruned`, and `init` adds `written`.

`raise` answers with `command: "raise"` and a `raised` key. It holds the commit the raise started `from`, the `reason`,
and the `added` and `gone` entries, each with its reason. `raise` leaves the failure lists empty. For the full formats,
see [formats](formats.md).

## In a phax run

phax runs a step's command without a shell, so you write the pipe as an object such as `{ "pipe": [producer, consumer],
"exit": "first-failure" }`. With `--no-exit-code`, Knip exits with a non-zero code only when it failed, so
`"first-failure"` makes the step fail on Knip's own exit code. When Knip exits with 0, the step's exit code is
holdline's, which is 0, 1 or 2.

A before-gate `command` list stops at its first command that fails, so a default run that fails stops the step. The list
also removes the report before that run, so the gate never reads a report that an earlier attempt left. `prune` runs
before the gate as a protected writer, which is the only step that phax lets rewrite the baseline. `check` runs in the
gate:

```json
{
  "gateProfiles": {
    "standard": {
      "protectedPaths": [],
      "beforeGate": [
        {
          "id": "prune-dead-code",
          "command": [
            "rm -f reports/knip-default.json",
            "pnpm exec knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json",
            {
              "pipe": [
                "pnpm exec knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter",
                "pnpm exec holdline knip prune --report reports/knip-default.json --report - --base HEAD"
              ],
              "exit": "first-failure"
            },
            "pnpm exec oxfmt knip-baseline.json"
          ],
          "protectedWrites": ["knip-baseline.json"],
          "runsFrom": ["knip.json"]
        }
      ],
      "steps": [
        {
          "command": {
            "pipe": [
              "pnpm exec knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter",
              "pnpm exec holdline knip check --report reports/knip-default.json --report - --base origin/main"
            ],
            "exit": "first-failure"
          },
          "surface": "structural",
          "firing": "every-phase"
        }
      ]
    }
  }
}
```

- The gate step reads the default report that the before-gate step wrote, because a gate step holds only one command.
- While the before-gate steps run, `HEAD` is the phase's base. `prune` therefore starts from the baseline committed
  there, and it does not read the agent's own edits to the file.
- holdline and Knip run from `node_modules`, as every gate command already does, and no `runsFrom` can name
  `node_modules`. In `runsFrom`, name the configuration that decides what Knip reports, which is `knip.json` here.
- `prune` starts from `HEAD` because of `--base HEAD`, and `check` compares with `origin/main` because of `--base
  origin/main`. The clone must therefore hold `origin/main`, so set `fetch-depth: 0` in CI and run `git fetch origin` in
  the main checkout that phax's worktrees share. If the gate step exits with 2 and `base-unresolved`, fetch, and then
  run `phax resume`.
- `*-baseline.json` stays a protected path, because only the maintainer raises a baseline.
- Check the wiring with `phax validate`.

## Knip versions

The reporter accepts Knip 6.53.0, which is the release whose reporter input holdline's tests record. If another release
moves a field of that input, the reporter prints no report and names the field on stderr. `check` then refuses the empty
input with exit 2.

## What holdline does not do

- It does not run Knip or choose its flags.
- It does not guard Knip's configuration, apart from the hints that Knip itself gives. Turning rules off or adding
  `ignore` patterns makes findings vanish, and `prune` then drops their entries. So guard the configuration itself.
- It never commits a raise. `raise` writes the file, and `check --base` fails on the raise as growth until the
  maintainer lands it on the base branch.

## See also

- [Holding a baseline against the base](against-the-base.md): `--base`, growth, renames, CI and phax wiring.
- [Formats](formats.md): `knip-baseline`, `knip-answer`, `knip-report` and their JSON Schemas.
- [Command reference](cli/reference.md): every command and option.
- [Oxlint](oxlint.md) and [TypeScript](tsconfig.md): the same pattern for the other tools.
