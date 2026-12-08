# Holding Knip's dead code with holdline

For a maintainer adding holdline to a project checked by Knip, and for the agent working in it.

holdline keeps the dead code your project accepts in `knip-baseline.json`, committed beside the code, each entry with
its reason. An entry is one Knip issue: a file, an issue type (`files`, `exports`, `dependencies`…) and a name.
Anything the code has beyond that file fails the check. holdline reads the reports of Knip's two modes; you run Knip.

Run every command from the folder you run Knip in, usually the root of the project, inside a git repository.

## Run Knip in both modes

holdline reads a report that its own Knip reporter, `holdline/knip-reporter`, prints. Knip loads it by name from your
`node_modules`, so install holdline first. Knip runs twice: the default run, and the production run. A finding only the
production run gives (an export only a test uses) counts too.

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter holdline/knip-reporter |
  holdline knip check --report reports/knip-default.json --report -
```

- `--no-exit-code` keeps Knip's exit at 0 for the findings your baseline accepts: holdline judges instead. A non-zero
  exit then means Knip itself failed: a bad option, a crash, or a configuration file it could not load, for which
  Knip still prints its report and exits 2, even with `--no-exit-code`. No `|| true`.
- `&&` stops at the first failure, so holdline never reads the default report of a run that failed. The report is
  removed first, so a file an earlier run left is never read as the current one.
- In the pipe, holdline's exit is the pipe's. A production run that failed gives it nothing to read, or a report that
  records the configuration file Knip could not load, and holdline refuses either with exit 2. Add
  `set -o pipefail` to make Knip's own exit fail the pipe too.
- `--output-file` writes the default report to a file. `--report <file>` reads it, and `--report -` reads stdin, the
  production report. `--report` can be repeated, and `-` at most once.
- With no `--report`, stdin is the one report.
- `reports/` belongs in `.gitignore`.

Pass the same reports to `init`, `check` and `prune`.

## Write the baseline once

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter holdline/knip-reporter |
  holdline knip init --report reports/knip-default.json --report -
git add knip-baseline.json
```

```
✓ wrote knip-baseline.json: 42 entries, each with the reason `debt`
```

`init` writes one entry per file, issue type and name the reports hold, once even when both modes report it. The reason
is `debt`, to be paid by a clean-up. When the file exists, `init` writes nothing and exits 2.

Commit the file: `prune` starts from the committed one.

## Check in CI, and before each commit

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter holdline/knip-reporter |
  holdline knip check --report reports/knip-default.json --report -
```

```
✓ knip: nothing past the baseline (42 entries, 30 debt)
```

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
```

What to do:

- **Past the baseline**: remove the dead code. Only the maintainer accepts a new exception.
- **No longer found**: you removed something. Run `prune`.
- **Without a reason**: an entry's `reason` is empty. Write one.
- **A configuration hint**: see below.

`check` never writes a file. A finding is never tied to a line: moving code changes nothing.

## Prune after removing dead code

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter holdline/knip-reporter |
  holdline knip prune --report reports/knip-default.json --report -
```

```
✓ pruned knip-baseline.json from HEAD: 1 dropped
  src/legacy/old.ts  files  src/legacy/old.ts
```

`prune` reads the baseline **committed at `HEAD`**, never the file in your working copy. It drops the entries Knip no
longer finds, keeps every reason, adds nothing, and overwrites `knip-baseline.json`. So an entry added by hand and not
committed is erased: commit it first.

`--base <ref>` starts from another commit's baseline:

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter holdline/knip-reporter |
  holdline knip prune --base origin/main --report reports/knip-default.json --report -
```

The baseline committed at `HEAD` still caps the result: an entry `HEAD` no longer has stays dropped, and an entry the
base does not have is not written. With no baseline committed at `HEAD` or at the base, `prune` exits 2 and writes
nothing. `prune` exits 0 once it has written, whatever is still past. Run `check` to know where you stand.

## Accept a finding

An agent removes the dead code and does not add entries. The maintainer accepts a finding by hand, with its reason:

```json
{
  "file": "src/legacy/old.ts",
  "type": "exports",
  "name": "parseLegacy",
  "reason": "Called by the plugin loader, which Knip cannot see, until it is rewritten."
}
```

- `file` is the path from the folder holdline runs in, with `/` between folders.
- `type` is Knip's issue type: `files`, `dependencies`, `devDependencies`, `unlisted`, `unresolved`, `exports`,
  `types`, `enumMembers`…
- `name` is what Knip files the issue under: the export, the package, the enum member (`Color.Teal`), or the file.
- There is at most one entry per file, type and name, ordered by file, type and name. Lines are never recorded.

For a whole kind of file, configure Knip (`ignore`, `ignoreDependencies`) and say why there. The baseline has no globs.

## Configuration hints

Knip reports hints about its own configuration: an `entry` that matches no file, a redundant `ignore`. The reporter
keeps them. A hint fails `check` and refuses `init` and `prune`: no baseline holds one, and a configuration that
Knip itself calls wrong makes its findings untrustworthy. Fix Knip's configuration, then run the command again.

Only the default run gives hints: Knip gives none in a `--production` run, nor in any run with `--no-config-hints`.
Each report records whether its run gave them, and when no report given did, `init`, `check` and `prune` refuse
(exit 2), naming the default run to add. So always give the default run's report, even when the production run's is
the one you care about. Do not use `--no-config-hints` to quiet a hint: the default run's report would then be refused
too.

## Why every command gets the same reports

holdline counts what the reports hold. A finding that only the production run gives counts as removed when its
report is left out, and `prune` drops its entry. A report that does not cover a type the baseline holds, such as a
run with `--include` that leaves out `exports`, is refused (exit 2) rather than read as clean. Pass the default and
production reports to `init`, `check` and `prune` alike.

## Exit codes

| Code | Meaning                                                              |
| ---- | -------------------------------------------------------------------- |
| 0    | `check`: nothing fails. `init` and `prune`: the baseline is written. |
| 1    | `check`: something fails.                                            |
| 2    | No verdict, and nothing written.                                     |
| 64   | The call itself is wrong, such as an unknown option or `--report -` twice. |
| 70   | A defect in holdline, or a file it could not read or write.          |

holdline exits 2 when:

- stdin is a terminal, empty, not JSON or not a `knip-report` (Knip's own JSON reporter is named as such), or a
  field moved; a `--report` file is missing or unreadable;
- the report comes from a newer holdline;
- a report comes from a Knip run that could not load a configuration file (Knip itself exits 2 then);
- no report given had Knip's configuration hints (a `--production` run, or `--no-config-hints`): give the default
  run's report too;
- `init` or `prune` meets a configuration hint;
- the baseline is missing, unreadable, or has two entries for one file, type and name;
- a baseline entry has a type no report covers;
- `init` finds a baseline already there, or `prune` finds none at its base.

## `--json`

All three commands take `--json`. stdout then holds one `knip-answer` document, refusals included, with the same exit
code:

```json
{
  "$schema": "https://unpkg.com/holdline@0.1.0/json/knip-answer.schema.json",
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

A refused run has `refused: { reason, message }`. `prune` adds `pruned`, `init` adds `written`. See
[formats](formats.md).

## In a phax run

phax runs a step's command without a shell, so it takes the pipe as an object: `{ "pipe": [producer, consumer],
"exit": "first-failure" }`. With `--no-exit-code`, Knip exits non-zero only when it failed, so `"first-failure"` fails
the step on Knip's own exit; when Knip exits 0, holdline's exit (0, 1 or 2) is the step's. A before-gate `command`
list stops at its first failing command, so a default run that fails stops the step, and the report is removed before
it, so the gate never reads one an earlier attempt left. `prune` runs as a protected writer before the gate, the one
step phax lets rewrite the baseline, and `check` runs in the gate:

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
            "pnpm exec knip --no-exit-code --reporter holdline/knip-reporter --output-file reports/knip-default.json",
            {
              "pipe": [
                "pnpm exec knip --production --strict --no-exit-code --reporter holdline/knip-reporter",
                "pnpm exec holdline knip prune --report reports/knip-default.json --report -"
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
              "pnpm exec knip --production --strict --no-exit-code --reporter holdline/knip-reporter",
              "pnpm exec holdline knip check --report reports/knip-default.json --report -"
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

- The gate step reads the default report the before-gate step wrote, because a gate step holds one command.
- While the before-gate steps run, `HEAD` is the phase's base, so `prune` starts from the baseline committed there and
  the agent's own edits to the file are not read.
- holdline and Knip run from `node_modules`, which no `runsFrom` can name, as every gate command already does. Name
  the configuration that decides what Knip reports (`knip.json`).
- Check the wiring with `phax validate`.

## Knip versions

The reporter accepts Knip 6.53.0, the release whose reporter input holdline's tests record. If a field of that input
moves in another release, the reporter prints no report, names the field on stderr, and `check` then refuses the
empty input (exit 2).

## What holdline does not do

- It does not run Knip or choose its flags.
- It does not guard Knip's configuration (only the hints Knip itself gives). Rules turned off or `ignore` patterns
  make findings vanish, and `prune` then drops their entries. Guard the configuration itself.
- `check` compares the baseline file with the code. It does not compare the file with the git base, so review the
  changes to `knip-baseline.json`.

## See also

- [Formats](formats.md): `knip-baseline`, `knip-answer`, `knip-report` and their JSON Schemas.
- [Command reference](cli/reference.md): every command and option.
- [Oxlint](oxlint.md) and [TypeScript](tsconfig.md): the same pattern for the other tools.
