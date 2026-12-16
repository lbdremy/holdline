---
status: Completed
date: 2026-12-15
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-15
  baseline: 569d48e
---
# One TypeScript baseline file per configuration

## 1. Context

holdline holds a TypeScript project's compiler options to the strictest set it ships. Each command reads one resolved configuration on stdin (`tsc --showConfig -p <file>`), which `--project` names (default `tsconfig.json`). Today, every configuration's accepted exceptions sit in one file, `tsconfig-baseline.json`, at the 0.1.0 stamp: a `configs` list of the configurations `init` ran for, and `entries` keyed by `config` and `option`, each with a `reason`.

Each command works on that one file:
- `init` lists the configuration and adds its `debt` entries.
- `check` judges the named configuration's entries, and judges growth against `--base` over the whole file, whichever configuration is piped.
- `prune --base <ref>` starts from the file committed at the base, caps it by the one at HEAD, lowers the named configuration, keeps every other configuration's entries, and overwrites the whole file without reading the working copy.
- `raise` starts from HEAD's file, adds entries for one configuration, and refuses a working copy that differs from HEAD's (`baseline-modified`). The docs therefore tell the reader to commit each raise before the next.

Oxlint and Knip each hold one input in one baseline file and never meet this.

holdline's own repository holds three configurations (`tsconfig.json`, `tsconfig.test.json`, `tsconfig.site.json`) in one file. `pnpm tsconfig:check`, `pnpm tsconfig:prune` and phax's `prune-tsconfig` step chain one call per configuration. `prune-tsconfig` may write only `tsconfig-baseline.json`, and `wirings.test.ts` pins that. holdline's gates run holdline from source, so a phase that changes how the file is read is judged by its own change. The cycle open is 0.3.0. A format changed in it takes the stamp 0.3.0, and the released 0.1.0 shape stays frozen.

Ground read:

- `tsconfig-baseline.json` — holdline's own baseline at the 0.1.0 stamp: one file listing tsconfig.json, tsconfig.site.json and tsconfig.test.json under `configs`, with entries keyed by `config` and `option`, each with a reason.
- `src/contracts/frozen/tsconfig-baseline/v0.1.0.ts` — The released shape: `configs: string[]` and `entries: { config, option, reason }[]`. Frozen; a change takes a new stamp.
- `src/contracts/tsconfigBaseline.ts` — The format is written as `tsconfig-baseline.json` at the project's root, stamp 0.1.0, with one fixed `$comment`.
- `src/contracts/frozen/tsconfig-answer/v0.2.0.ts` — The `--json` answer: one configuration per answer, `grownConfigs` and `grown` cover the whole baseline file, and a closed list of refusal reasons that holds `no-baseline`, `not-listed`, `already-listed` and `baseline-modified`.
- `src/core/tsconfig/prune.command.ts` — prune starts from the baseline committed at the base, capped by HEAD's, lowers the named configuration, keeps every other configuration's entries, and overwrites the whole file without reading the working copy.
- `src/core/tsconfig/check.query.ts` — check refuses a missing baseline (`no-baseline`) and an unlisted configuration (`not-listed`), and judges growth on the whole file whichever configuration it is piped. A file missing at the base counts as an empty baseline.
- `src/cli/tsconfig.render.ts` — The human lines name `tsconfig-baseline.json` as a constant: `✓ pruned tsconfig-baseline.json from <base>: <config>, N dropped`, the raise header and its `git commit` line.
- `docs/tsconfig.md` — Describes init, check, prune and raise over the one file, the whole-file growth rule, the advice to commit each raise before the next, and the phax example with one protectedWrite, `tsconfig-baseline.json`.
- `docs/against-the-base.md` — Says TypeScript growth is judged on the whole file, and that a base with no file reads as an empty baseline.
- `docs/formats.md` — A released shape is frozen. An older file is read forever and upgraded in memory, and a file from a newer release is refused.
- `docs/release.md` — A format changed during the cycle takes the opened version as its stamp. package.json names 0.3.0.
- `package.json` — `tsconfig:check` and `tsconfig:prune` chain one holdline call per configuration (three), then `oxfmt tsconfig-baseline.json`.
- `phax.json` — `prune-tsconfig` runs the three prunes, then oxfmt. Its `protectedWrites` is `["tsconfig-baseline.json"]`, `*-baseline.json` is a protected path, and the gate runs one check per configuration.
- `wirings.test.ts` — Holds `prune-tsconfig`'s protected writes to exactly `["tsconfig-baseline.json"]` and names the gate's five holdline commands.
- `docs/specs/archive/2612150812-tsconfig-prune-chain.md` — The abandoned spec that read the working copy for the other configurations. The maintainer set that approach aside for this brief.

## 2. Problem

When the prunes of several configurations run one after another, each rewrites the whole shared file from the commit, so only the last prune counts. On 2026-12-14, the `tsconfig-erasable-and-lib-check` run turned `erasableSyntaxOnly` on in `tsconfig.json`, which `tsconfig.test.json` extends. `prune-tsconfig` printed `1 dropped` for `tsconfig.json`, `1 dropped` for `tsconfig.test.json` and `0 dropped` for `tsconfig.site.json`. The file then ended exactly as it was at HEAD, and the gate refused it with `✗ no longer needed — run holdline tsconfig prune`. A phax run cannot get past this, because only the prune step may write the baseline and it cannot commit between prunes.

Every documented chain loses drops this way: holdline's `pnpm tsconfig:prune`, its phax step, and the example in `docs/tsconfig.md`. So does every project with a `tsconfig.json` and a `tsconfig.test.json`. The same sharing is why `raise` must be committed before the next configuration's raise.

The cause is one file with several independent writers. Two other fixes were set aside:
- Reading the working copy for the other configurations would make prune depend on more than the commits.
- One call taking every configuration would need a new input channel, or would need holdline to run `tsc`.

## 3. Product goal

Each configuration that holdline holds gets its own baseline file, named after the configuration. Every tsconfig command reads and writes only the named configuration's file, so chained prunes and raises of several configurations keep every change, in any order, with no commit between them. Prune still only lowers from the commit. A configuration still enters only through `init`, and a new one is growth that only the maintainer lands. A 0.2.0 baseline that lists several configurations is refused until the project splits it. The project does that once, with one command, which prints the wiring to change and the commit that lands the split. `check --base` then proves against the legacy file on the base branch that the split added nothing.

> One configuration, one file, one writer: no tsconfig command ever writes a baseline file that is not its own configuration's.

## 4. Terminology

- **named configuration** — The configuration that `--project` names (default `tsconfig.json`), as a path from the folder holdline runs in, with `/` between folders and no leading `./`. Its resolved form is piped on stdin.
- **configuration's baseline file** — The one file that holds a configuration's accepted exceptions: the configuration's path with its final `.json` replaced by `-baseline.json`, or with `-baseline.json` appended when the path does not end in `.json`. `tsconfig.json` → `tsconfig-baseline.json`, `tsconfig.test.json` → `tsconfig.test-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`.
- **held configuration** — A configuration whose baseline file exists in the working copy. A configuration without one is not held, and no command but `init` judges it.
- **legacy baseline** — A `tsconfig-baseline.json` at the 0.1.0 stamp, as holdline 0.1.0 and 0.2.0 wrote it, that lists several configurations or any configuration other than `tsconfig.json` alone.
- **split project** — A project whose working copy and HEAD hold no legacy baseline, so that every configuration's exceptions are in its own file.
- **chain** — Several calls of one tsconfig command, one per configuration, run one after another without a commit between them, as `pnpm tsconfig:prune` and phax's `prune-tsconfig` do.
- **split** — The one-time rewrite of a legacy baseline into one configuration's baseline file per listed configuration, keeping every entry and reason.

## 5. Functional requirements

### 5.1 The file is named after its configuration

The system shall read and write a configuration's exceptions in the configuration's baseline file only: the named configuration's path with its final `.json` replaced by `-baseline.json` (or `-baseline.json` appended), in the same folder.

### 5.2 A command writes only its configuration's file

WHEN `holdline tsconfig init`, `prune` or `raise` writes a baseline in a split project THE system SHALL write the named configuration's baseline file and no other file of any configuration.

### 5.3 The file names its configuration

The system shall write each configuration's baseline file in the `tsconfig-baseline` format at the stamp 0.3.0. The file names its configuration under `config` and holds entries keyed by `option` alone, each with its `reason`.

### 5.4 A file of another configuration is refused

IF the named configuration's baseline file names another configuration under `config` THEN the system SHALL refuse with exit 2, name the file and both configurations, and write nothing.

### 5.5 A chain keeps every change, in any order

WHEN prunes of several configurations run as a chain from the same base in a split project THE system SHALL leave each configuration's baseline file as a lone prune of that configuration from that base leaves it, whatever the order of the calls.

### 5.6 Prune still starts from the commit

WHEN `holdline tsconfig prune --base <ref>` runs THE system SHALL write the named configuration's entries that the configuration's baseline file holds both at the base and at HEAD, less those no longer needed, with the base's reasons, whatever its working copy holds.

### 5.7 Init lists a configuration once

IF the named configuration's baseline file already exists when `holdline tsconfig init` runs THEN the system SHALL refuse with exit 2 (`already-listed`), name `holdline tsconfig prune`, and write nothing.

### 5.8 A configuration not held is refused

IF the named configuration's baseline file is missing from the working copy when `holdline tsconfig check` runs THEN the system SHALL refuse with exit 2 and name `holdline tsconfig init` and the missing file.

### 5.9 A configuration new since the base is growth

WHEN `holdline tsconfig check --base <ref>` runs for a held configuration whose baseline file the base does not hold THE system SHALL report the configuration as newly listed and every one of its entries as new, and exit 1.

### 5.10 Growth is judged on the configuration's own file

WHEN `holdline tsconfig check --base <ref>` runs in a split project THE system SHALL judge growth on the named configuration's baseline file alone, whatever the other configurations' files hold.

### 5.11 Raises of several configurations need no commit between them

WHEN `holdline tsconfig raise` runs in a split project THE system SHALL refuse with `baseline-modified` only when the named configuration's baseline file in the working copy differs from HEAD's.

### 5.12 A 0.1.0 file of tsconfig.json alone is read as its file

WHERE `tsconfig-baseline.json` is at the 0.1.0 stamp and lists only `tsconfig.json` THE system SHALL read it as `tsconfig.json`'s baseline file, with no refusal, and write it at the 0.3.0 stamp when a command next writes it.

### 5.13 A command never operates on a legacy baseline

IF the baseline that `holdline tsconfig init`, `check`, `prune` or `raise` starts from is a legacy baseline (the working copy for `init` and `check`, HEAD for `prune` and `raise`) THEN the system SHALL refuse with exit 2, write nothing, and name `holdline tsconfig split` in its message.

### 5.14 A legacy baseline at the base is read per configuration

WHEN `check` or `prune` in a split project reads a base whose `tsconfig-baseline.json` is a legacy baseline THE system SHALL take that file's entries for the named configuration as the configuration's baseline file at the base, and a configuration it does not list as one the base does not hold.

### 5.15 Split writes one file per configuration

WHEN `holdline tsconfig split` runs over a legacy baseline in the working copy THE system SHALL write each listed configuration's baseline file at the 0.3.0 stamp, with exactly that configuration's entries and reasons, an empty `entries` for a configuration with none, and exit 0.

### 5.16 Split leaves no legacy baseline

WHEN `holdline tsconfig split` has written the files and the legacy baseline does not list `tsconfig.json` THE system SHALL remove `tsconfig-baseline.json`.

### 5.17 Split refuses rather than overwrite

IF the working copy holds no legacy baseline, or a file that `holdline tsconfig split` would write other than `tsconfig-baseline.json` already exists, THEN the system SHALL refuse with exit 2, name the file or the absence, and write and remove nothing.

### 5.18 Split prints the wiring to change and the commit

WHEN `holdline tsconfig split` has written the files THE system SHALL print, for each configuration, the `check` and `prune` pipes to run from now on, the files that replace `tsconfig-baseline.json` wherever the wiring names it, and the `git add` and `git commit -m '<conventional commit>' -- <files>` lines that commit the split, listing `tsconfig-baseline.json` whether it was removed or rewritten.

### 5.19 Split has no --json

IF `holdline tsconfig split` is given `--json` THEN the system SHALL refuse it as an unknown option, with exit 64, and write and remove nothing.

## 6. Surface

### file: <configuration>-baseline.json — normative

Summary: Each held TypeScript configuration has its own baseline file beside it, named after it.

before:

    --project tsconfig.json            → tsconfig-baseline.json (shared)
    --project tsconfig.test.json       → tsconfig-baseline.json (shared)
    --project packages/a/tsconfig.json → tsconfig-baseline.json (shared)

after:

    --project tsconfig.json            → tsconfig-baseline.json
    --project tsconfig.test.json       → tsconfig.test-baseline.json
    --project ./tsconfig.site.json     → tsconfig.site-baseline.json
    --project packages/a/tsconfig.json → packages/a/tsconfig-baseline.json

### file: tsconfig-baseline format 0.3.0 — normative

Summary: A TypeScript baseline file holds one configuration, which it names, and that configuration's exceptions by option.

before:

    // tsconfig-baseline.json
    {
      "$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/tsconfig-baseline.schema.json",
      "configs": ["tsconfig.json", "tsconfig.test.json"],
      "entries": [
        { "config": "tsconfig.json", "option": "skipLibCheck", "reason": "debt" },
        { "config": "tsconfig.test.json", "option": "noUnusedLocals", "reason": "Tests declare fixtures that only some cases read." }
      ]
    }

after:

    // tsconfig-baseline.json
    {
      "$schema": "https://unpkg.com/@lbdremy/holdline@0.3.0/json/tsconfig-baseline.schema.json",
      "$comment": "Written by holdline: the compiler options this configuration keeps looser than the strictest, …",
      "config": "tsconfig.json",
      "entries": [{ "option": "skipLibCheck", "reason": "debt" }]
    }
    // tsconfig.test-baseline.json
    {
      "$schema": "https://unpkg.com/@lbdremy/holdline@0.3.0/json/tsconfig-baseline.schema.json",
      "$comment": "Written by holdline: the compiler options this configuration keeps looser than the strictest, …",
      "config": "tsconfig.test.json",
      "entries": [{ "option": "noUnusedLocals", "reason": "Tests declare fixtures that only some cases read." }]
    }

### cli: holdline tsconfig prune — normative

Summary: Running one prune per configuration, one after another, now keeps what every prune dropped, each in its configuration's own file.

before:

    $ pnpm tsconfig:prune
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  erasableSyntaxOnly
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.test.json, 1 dropped
      tsconfig.test.json  erasableSyntaxOnly
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.site.json, 0 dropped
    $ git status --short
    $ # nothing: both entries are back

after:

    $ pnpm tsconfig:prune
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  erasableSyntaxOnly
    ✓ pruned tsconfig.test-baseline.json from HEAD: tsconfig.test.json, 1 dropped
      tsconfig.test.json  erasableSyntaxOnly
    ✓ pruned tsconfig.site-baseline.json from HEAD: tsconfig.site.json, 0 dropped
    $ git status --short
     M tsconfig-baseline.json
     M tsconfig.test-baseline.json

### cli: holdline tsconfig check, for a configuration new or not held — indicative

Summary: A check tells a configuration that has no baseline file apart from one whose file is new since the base.

before:

    $ tsc --showConfig -p tsconfig.e2e.json | holdline tsconfig check --project tsconfig.e2e.json --base origin/main
    ✗ tsconfig-baseline.json does not list tsconfig.e2e.json: list it once with `holdline tsconfig init` (…)
    $? = 2

after:

    $ tsc --showConfig -p tsconfig.e2e.json | holdline tsconfig check --project tsconfig.e2e.json --base origin/main
    ✗ no tsconfig.e2e-baseline.json to compare tsconfig.e2e.json with: list it once with `holdline tsconfig init` (…)
    $? = 2

    $ # after init, before the maintainer lands it on main:
    $ tsc --showConfig -p tsconfig.e2e.json | holdline tsconfig check --project tsconfig.e2e.json --base origin/main
    ✓ tsconfig.e2e.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt)
    ✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
      tsconfig.e2e.json                new configuration
      tsconfig.e2e.json  skipLibCheck  new
    $? = 1

### cli: holdline tsconfig split — indicative

Summary: A maintainer splits a 0.2.0 baseline that lists several configurations into one file per configuration with one command, which keeps every entry and reason and prints the wiring to change and the commit that lands the split.

    $ holdline tsconfig split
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
    $? = 0

    $ holdline tsconfig split --json
    error: unknown option '--json'
    Run `holdline --help` for usage.
    $? = 64

### cli: the refusal of a legacy baseline — indicative

Summary: A project still on a 0.2.0 baseline listing several configurations is stopped by every tsconfig command until it splits the file, and the message names the command that does it.

before:

    $ tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json --base origin/main
    ✓ tsconfig.test.json: at the strictest for TypeScript 7.0.2 (3 exceptions, 3 debt), nothing grown since origin/main (3f2a1c9)

after:

    $ tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json --base origin/main
    ✗ tsconfig-baseline.json holds several configurations, as holdline 0.2.0 wrote it: split it once with `holdline tsconfig split`, then commit the split
    $? = 2

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
    ✗ tsconfig-baseline.json at `HEAD` holds several configurations: split it once with `holdline tsconfig split` and commit the split, then prune
    $? = 2

### config: phax.json prune-tsconfig — indicative

Summary: A phax before-gate step that prunes several configurations names each configuration's baseline file as a protected write.

before:

    "command": [ …three prune pipes…, "pnpm exec oxfmt tsconfig-baseline.json" ],
    "protectedWrites": ["tsconfig-baseline.json"]

after:

    "command": [ …three prune pipes, unchanged…,
      "pnpm exec oxfmt tsconfig-baseline.json tsconfig.site-baseline.json tsconfig.test-baseline.json" ],
    "protectedWrites": ["tsconfig-baseline.json", "tsconfig.site-baseline.json", "tsconfig.test-baseline.json"]

### file: docs/tsconfig.md — indicative

Summary: The TypeScript page says each configuration has its own baseline file, so prunes and raises of several configurations chain without a commit between them.

before:

    The exceptions that your project accepts are kept in `tsconfig-baseline.json`, which you commit beside the code …
    To raise several configurations, commit each raise before the next …

after:

    The exceptions of each configuration are kept in its own baseline file, named after it: `tsconfig.json`'s in
    `tsconfig-baseline.json`, `tsconfig.test.json`'s in `tsconfig.test-baseline.json`. Every command reads and writes only
    the file of the configuration that `--project` names, so one prune or raise per configuration, run one after another,
    keeps every change. holdline 0.3.0 refuses a baseline written by holdline 0.2.0 that lists several configurations: run
    `holdline tsconfig split` once, change the wiring it prints, and commit the split with the line it prints.

## 7. Non-goals

- Oxlint and Knip, their baselines and their commands.
- Which compiler options are held, and the strictest set.
- One call that takes several configurations: stdin keeps carrying one resolved configuration, and holdline never runs `tsc`.
- Reading the working copy in `prune`: an entry added by hand and not committed is still erased.
- Finding a project's configurations: a configuration that is never piped is never checked, as today.
- Following a configuration that is renamed or moved: its baseline file is renamed by hand, like any file.
- A `--baseline` option or any other way to name the file: the name derives from `--project`.
- Writing a legacy baseline, or operating on one in the working copy or at HEAD: only `split` reads it there, to rewrite it.
- Editing the project's wiring: `split` prints what to change in it and never edits a script, a CI file or `phax.json`.
- An answer format or a `--json` for `split`, and any change to `tsconfig-answer` for it. `split` is a migration command that a project runs once. Its contract is its exit code, the `tsconfig-baseline` 0.3.0 files it writes, and its human output.
- Removing `split`: it goes in the cycle that stops reading a legacy baseline at the base, which is out of scope here.
- Re-running the `tsconfig-erasable-and-lib-check` run, which runs again from `main` once this lands.

## 8. Acceptance criteria

### The incident's chain keeps both drops

Given a split project whose `tsconfig-baseline.json` and `tsconfig.test-baseline.json` at HEAD each hold `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck` as `debt`, whose `tsconfig.site-baseline.json` holds no entry, and whose `tsconfig.json`, which `tsconfig.test.json` extends, now sets `erasableSyntaxOnly: true`, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then with `--project tsconfig.test.json`, then with `--project tsconfig.site.json`, with no commit between them, then each exits 0 and prints its `✓ pruned <file> from HEAD: <config>, N dropped` line naming its own file. Neither `tsconfig-baseline.json` nor `tsconfig.test-baseline.json` holds `erasableSyntaxOnly`, both keep their two other entries with the reason `debt`, `tsconfig.site-baseline.json` is unchanged, and `holdline tsconfig check --base HEAD` for each of the three configurations reports nothing under `✗ no longer needed`. (refs §5.5, §5.2, §5.1)

### The order of a chain does not matter

Given the repository of the incident's chain, when the three prunes run as a chain in each of the six orders, each order from a fresh checkout of HEAD, then the three written files are byte-identical across the six orders. (refs §5.5)

### Prune still erases what was not committed

Given a split project whose working `tsconfig.test-baseline.json` adds an entry for `noUnusedLocals` and changes the reason of `skipLibCheck`, neither committed, when `holdline tsconfig prune --project tsconfig.test.json --base HEAD` runs, then the written file holds no `noUnusedLocals` entry and holds `skipLibCheck` with HEAD's reason, and `tsconfig-baseline.json` is left byte for byte as it was. (refs §5.6, §5.2)

### Init writes the configuration's own file

Given a project holding `tsconfig-baseline.json` for `tsconfig.json`, and a `packages/a/tsconfig.json` with `skipLibCheck: true`, when `holdline tsconfig init --project ./tsconfig.test.json` runs, then `holdline tsconfig init --project packages/a/tsconfig.json`, each with its configuration piped, then the first writes `tsconfig.test-baseline.json` and the second writes `packages/a/tsconfig-baseline.json`. Each is at the 0.3.0 stamp, names its configuration under `config` (`tsconfig.test.json`, `packages/a/tsconfig.json`) and holds its entries keyed by `option`, and `tsconfig-baseline.json` is unchanged. (refs §5.1, §5.3, §5.2)

### Init refuses a configuration already held

Given a project holding `tsconfig.test-baseline.json`, when `holdline tsconfig init --project tsconfig.test.json` runs with that configuration piped, then it exits 2 with the refusal `already-listed`, names `holdline tsconfig prune`, and neither the configuration nor any baseline file changes. (refs §5.7)

### A copied file is not read for another configuration

Given a `tsconfig.test-baseline.json` that is a copy of `tsconfig-baseline.json` and so names `tsconfig.json` under `config`, when `holdline tsconfig check --project tsconfig.test.json --base HEAD` runs with `tsconfig.test.json` piped, then it exits 2, the message names `tsconfig.test-baseline.json`, `tsconfig.json` and `tsconfig.test.json`, and no file is written. (refs §5.4)

### A configuration not held is refused, not judged

Given a split project with no `tsconfig.e2e-baseline.json`, when `holdline tsconfig check --project tsconfig.e2e.json --base origin/main` runs with `tsconfig.e2e.json` piped, then it exits 2, and its message names `tsconfig.e2e-baseline.json` and `holdline tsconfig init`. (refs §5.8)

### A configuration new since the base is growth

Given a split project whose working copy holds `tsconfig.e2e-baseline.json` with a `skipLibCheck` entry and whose `origin/main` holds no such file, when `holdline tsconfig check --project tsconfig.e2e.json --base origin/main` runs, then again with `--json`, then each exits 1. The human output lists `tsconfig.e2e.json` as `new configuration` and `skipLibCheck` as `new` under `✗ grown since origin/main`, and the answer has `grownConfigs: ["tsconfig.e2e.json"]` and a `new-entry` item for `skipLibCheck`. (refs §5.9)

### Another configuration's growth is judged under its own name

Given a split project whose working `tsconfig.test-baseline.json` adds a `noUnusedLocals` entry that `origin/main` does not hold, while `tsconfig.json` passes, when `holdline tsconfig check --base origin/main` runs for `tsconfig.json`, then for `tsconfig.test.json`, then the first exits 0 with `nothing grown since origin/main`, and the second exits 1 listing `tsconfig.test.json  noUnusedLocals  new`. (refs §5.10)

### Raises of two configurations need no commit between them

Given a split project where both `tsconfig.json` and `tsconfig.test.json` set an option of the set looser and hold no entry for it, when `holdline tsconfig raise` runs for `tsconfig.json`, then `holdline tsconfig raise --project tsconfig.test.json`, with no commit between them, then both exit 0, each adds its entry to its own file only, and neither is refused with `baseline-modified`. A second `raise --project tsconfig.test.json` after a hand edit of `tsconfig.test-baseline.json` is refused with `baseline-modified`. (refs §5.11, §5.2)

### A 0.2.0 baseline of tsconfig.json alone keeps working

Given a `tsconfig-baseline.json` at the 0.1.0 stamp listing only `tsconfig.json`, with a stale `skipLibCheck` entry, committed at HEAD and on the base, when `holdline tsconfig check --base HEAD` runs for `tsconfig.json`, then `holdline tsconfig prune --base HEAD`, then neither is refused. The check reports `skipLibCheck` under `✗ no longer needed`, and the prune writes `tsconfig-baseline.json` at the 0.3.0 stamp with `config: "tsconfig.json"` and every other entry and reason kept. (refs §5.12, §5.3)

### Every command refuses a legacy baseline and writes nothing

Given holdline's own repository as it is before the split: `tsconfig-baseline.json` at the 0.1.0 stamp listing three configurations, in the working copy and committed at HEAD, when `holdline tsconfig check`, `prune --base HEAD` and `raise` run for `tsconfig.test.json`, and `init` runs for a new `tsconfig.e2e.json`, each with its configuration piped, then each again with `--json`, then every call exits 2 and its message names `holdline tsconfig split`. Every `--json` answer is refused with the legacy baseline's reason, and every file of the repository is left byte for byte as it was, with no `*-baseline.json` created. (refs §5.13)

### Prune refuses a legacy baseline at HEAD even after a split in the working copy

Given a project where `holdline tsconfig split` has run in the working copy but the split is not committed, so HEAD still holds the legacy baseline, when `holdline tsconfig prune --project tsconfig.test.json --base HEAD` runs, then it exits 2, names `holdline tsconfig split` and the commit of the split, and `tsconfig.test-baseline.json` is left byte for byte as split wrote it. (refs §5.13)

### Split writes one file per configuration and grows nothing

Given holdline's own repository with its legacy `tsconfig-baseline.json` committed at HEAD and on `origin/main`, when `holdline tsconfig split` runs, then `holdline tsconfig check --base origin/main` runs for each of the three configurations without a commit, then split exits 0. `tsconfig-baseline.json` and `tsconfig.test-baseline.json` each hold their three entries with the reason `debt`, and `tsconfig.site-baseline.json` holds `entries: []`. All three are at the 0.3.0 stamp and name their configuration. Each check exits 0 with `nothing grown since origin/main`. (refs §5.15, §5.14)

### Split prints the wiring to change and the commit that lands it

Given holdline's own repository with its legacy `tsconfig-baseline.json`, when `holdline tsconfig split` runs, then the printed `git add` and `git commit` lines run as printed, then the output prints, for each of the three configurations, its `tsc --showConfig -p <config> | holdline tsconfig check [--project <config>] --base origin/main` and `… prune [--project <config>] --base HEAD` lines. It then names the three files `tsconfig-baseline.json`, `tsconfig.site-baseline.json` and `tsconfig.test-baseline.json` as the replacement for `tsconfig-baseline.json`, and prints a `git commit -m '…' -- …` line listing those three files. The commit it makes holds exactly those three files. (refs §5.18)

### Split has no --json

Given holdline's own repository with its legacy `tsconfig-baseline.json`, when `holdline tsconfig split --json` runs, then it exits 64 as for an unknown option, names `--json` on stderr, prints nothing on stdout, and every file is left byte for byte as it was, with no `*-baseline.json` created. (refs §5.19)

### holdline's own gates pass over its split baseline

Given holdline's repository at the last commit of the change that brings the refusal, whose `origin/main` still holds the legacy three-configuration `tsconfig-baseline.json`, when `pnpm tsconfig:check` and `pnpm tsconfig:prune` run, then the root holds `tsconfig-baseline.json` (`tsconfig.json`'s), `tsconfig.test-baseline.json` and `tsconfig.site-baseline.json` at the 0.3.0 stamp and no legacy baseline. Every check exits 0 with `nothing grown since origin/main`, and every prune exits 0. (refs §5.15, §5.14, §5.13)

### Prune from a legacy base reads its configuration's entries there

Given a split project committed at HEAD whose `origin/main` still holds a legacy `tsconfig-baseline.json` without `isolatedDeclarations` for `tsconfig.test.json`, while HEAD's `tsconfig.test-baseline.json` holds it, when `holdline tsconfig prune --project tsconfig.test.json --base origin/main` runs, then it exits 0, the written `tsconfig.test-baseline.json` holds no `isolatedDeclarations` entry, and `tsconfig-baseline.json` is unchanged. (refs §5.14, §5.6)

### Split leaves no legacy file behind

Given a legacy `tsconfig-baseline.json` listing only `tsconfig.test.json` and `tsconfig.site.json`, when `holdline tsconfig split` runs, then `tsconfig.test-baseline.json` and `tsconfig.site-baseline.json` are written, `tsconfig-baseline.json` no longer exists, and the printed `git commit` line lists `tsconfig-baseline.json` with the two new files. (refs §5.16, §5.15, §5.18)

### Split refuses rather than overwrite

Given a legacy baseline listing `tsconfig.json` and `tsconfig.test.json` beside an existing `tsconfig.test-baseline.json`, and in another case a split project, when `holdline tsconfig split` runs, then it exits 2 in both cases. The first message names `tsconfig.test-baseline.json`, the second says there is nothing to split, and every file is left byte for byte as it was. (refs §5.17)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-name — How is a configuration's baseline file named, and where does it live?

- beside-derived — Derived from `--project`, beside the configuration: `.json` → `-baseline.json` (`tsconfig.test.json` → `tsconfig.test-baseline.json`, `packages/a/tsconfig.json` → `packages/a/tsconfig-baseline.json`) — abandons: One place to find every TypeScript baseline. A subfolder configuration's file sits in its subfolder, where a root-only protected glob such as `*-baseline.json` may not reach it, so the docs must say how to protect it.
- folder — Derived from `--project`, under one folder (`tsconfig-baselines/tsconfig.test.json`) — abandons: The name `tsconfig-baseline.json` that every one-configuration project already commits, and the `*-baseline.json` protected glob that already covers every baseline at the root, holdline's own included.
- option — Named by a `--baseline <file>` option, defaulting to the derived name — abandons: holdline's guarantee of one file per configuration: two wirings can name two files for one configuration, or one file for two, and the chain problem comes back by configuration error.

Recommendation: beside-derived — `tsconfig.json` keeps `tsconfig-baseline.json`, so most projects see no rename. Every root configuration's file matches the `*-baseline.json` glob already protected. A subfolder configuration is rare, and the cost of protecting it is one sentence in the docs. The requirements are written for this option.

Decision: beside-derived — by operator (Rémy Loubradou), 2026-12-15
Why: tsconfig.json keeps tsconfig-baseline.json; root files stay under the *-baseline.json glob. Advocate: The strongest case for the folder option: every TypeScript baseline lives in one place, so a single protected path covers subfolder configurations too, and a reviewer finds them all at once. Principles: S1, C1. Reversibility: costly. Revised: none.

### q-format — Does the new format name its configuration?

- names-config — Yes: `config` names the configuration, entries are `{ option, reason }`, and a file naming another configuration is refused — abandons: Free renaming: a configuration renamed by hand needs its file renamed and its `config` edited, or every command refuses it.
- unnamed — No: the file's path is its identity, and entries are `{ option, reason }` — abandons: A file that says what it holds. A tool reading it through `holdline/schemas` cannot tell its configuration without its path, and a copied or misnamed file is silently judged as another configuration's exceptions.

Recommendation: names-config — Renaming a configuration is rare and loud, while silently reading one configuration's exceptions as another's is the kind of miss holdline exists to stop. A 0.1.0 file listing only `tsconfig.json` also upgrades to this shape with no unknown fact. The requirements are written for this option.

Decision: names-config — by operator (Rémy Loubradou), 2026-12-15
Why: A copied or misnamed file must not be read silently as another configuration's exceptions. Advocate: The strongest case for the unnamed option: the path is the single source of identity, so a rename or move needs only a file rename, with no second copy of the name to keep in sync. Principles: S1, S3, E0. Reversibility: irreversible. Revised: none.

### q-legacy — What happens to a 0.2.0 baseline that lists several configurations (a legacy baseline)?

- read-for-a-cycle — Read and written as 0.2.0 does, for this cycle, with a `!` line naming `holdline tsconfig split`; read per configuration at a base forever — abandons: The fix, and settled point 1, for projects that have not split yet: until they run `split`, chained prunes still keep only the last, and one file still has several writers. Two paths through every command for one cycle.
- refuse — Refused, exit 2, wherever a command starts from it, with a message naming `holdline tsconfig split`; read per configuration only at a base — abandons: holdline's own gates in the run that ships this. They run holdline from source over holdline's legacy file, which the run may not write, so every tsconfig step refuses until the maintainer splits it. Every user's CI also fails on the upgrade until they split.

Recommendation: read-for-a-cycle — The release cycle allows breaking 0.2.0's baselines but does not require it. Refusing breaks the very run that ships the change, and breaks every upgrading project before it splits. Reading for a cycle keeps everything green until `split` runs, and the warning makes the remaining loss visible. Refusing a legacy baseline is left to a later cycle. The requirements are written for this option.

Decision: refuse — by operator (Rémy Loubradou), 2026-12-15
Why: The new version forces the upgrade: no command operates on a legacy baseline, each names split. One path through every command and no legacy write; a legacy baseline is still read per configuration at the base, so check --base proves the split added nothing. Advocate: The strongest case for reading for a cycle: every upgrading project's CI stays green until it splits, at its own pace, and holdline's own run needs no lifted protection to keep its gates green. Principles: S3, S4, C2. Reversibility: cheap. Revised: productGoal, terminology, requirements, surface, nonGoals, acceptanceCriteria, planningNote, docsPage.
Earlier decision: read-for-a-cycle — by operator (Rémy Loubradou), 2026-12-15

### q-split — How does a project turn a legacy baseline into one file per configuration?

- split-command — A one-time `holdline tsconfig split` that writes every listed configuration's file from the working copy's legacy baseline — abandons: The letter of settled point 1 for one call: `split` writes several configurations' files at once, though only once, from a file that already held them all, and never again.
- by-hand — No command: the warning and the docs say which files to write and what goes in each — abandons: A migration that cannot mistype: every project retypes its entries and reasons into new files, and a dropped entry is only caught when `check` fails on a looser option.

Recommendation: split-command — A split moves entries without adding or lowering any. `check --base` proves that per configuration against the legacy base, so the command cannot hide growth. Settled point 1 is about the commands that judge and lower a configuration, and `split` is none of them. The requirements are written for this option.

Decision: split-command — by operator (Rémy Loubradou), 2026-12-15
Why: A migration that moves entries without retyping, proven by check --base per configuration. Advocate: The strongest case for by-hand: no new command to ship, document and freeze, and settled point 1 stays literally true, with no call that writes several configurations' files. Principles: S1, C4. Reversibility: costly. Revised: none.

### q-own-wiring — Who switches holdline's own repository to one file per configuration, and when?

- maintainer-after — The run ships the commands and docs and leaves holdline's own files as they are; once it lands, the maintainer runs `split` and updates `phax.json`, `package.json` and `wirings.test.ts` in one commit on `main` — abandons: holdline holding itself to the new layout in the change that ships it: until the maintainer's commit, holdline's own chain still loses drops, and its gates go through the legacy path.
- in-the-run — A last phase of the run splits holdline's baseline and rewires it, under a grant from the maintainer to write the protected paths — abandons: The rule that a phase never writes the guardrails: the run edits `phax.json`, `wirings.test.ts` and `*-baseline.json`, which are protected precisely so that no phase can loosen them.

Recommendation: maintainer-after — With the recommended legacy reading, holdline's gates stay green through the run, so nothing forces the protected edit into it. The maintainer's commit is small and mechanical: `split`, three `protectedWrites`, the oxfmt arguments, and the test's expected list.

Decision: in-the-run — by operator (Rémy Loubradou), 2026-12-15
Why: For the baseline files only: the refusal would make holdline's own gates refuse its legacy file, so the change that brings it also runs split at holdline's root. The maintainer lifts before the run (the *-baseline.json glob narrowed, prune-tsconfig's protectedWrites, wirings.test.ts, frozen/tsconfig-baseline) and restores after the merge with the three files; the run edits neither phax.json nor wirings.test.ts. Advocate: The strongest case for the maintainer splitting after the merge: no phase ever writes a protected path and no guardrail is ever lifted, so the run is held exactly as every other run is. Principles: S8, C4. Reversibility: cheap. Revised: acceptanceCriteria, planningNote.
Earlier decision: maintainer-after — by operator (Rémy Loubradou), 2026-12-15

### q-split-answer — Which format does `holdline tsconfig split --json` answer in?

- split-format — A new format, `tsconfig-split-answer`, stamped 0.3.0: the configurations with their files, entry counts and commands, the files written and removed, the commit command, and a refusal — abandons: One answer format per tool: a fourth answer format to freeze, publish as a JSON Schema and document, for a command a project runs once.
- tsconfig-answer-split — `tsconfig-answer` at 0.3.0 gains `command: "split"` and a `split` key — abandons: The meaning of `tsconfig-answer`'s required `config`, which names the one configuration an answer judges. A split answer covers several configurations, so `config` must be bent to name something else or made optional for one command.

Recommendation: split-format — Every `tsconfig-answer` judges one configuration, and its readers rely on `config` naming it. Split judges none and lists several, so a format of its own keeps both shapes exact. `tsconfig-answer` already takes the stamp 0.3.0 for the legacy refusal, so either option adds one stamp this cycle, and the split format's cost is only its documentation.

Decision: other — by operator (Rémy Loubradou), 2026-12-15
Why: Neither: split is a one-time migration command, removed in the cycle that stops reading a legacy baseline at the base. It has no --json and no answer format; its contract is its exit code, the tsconfig-baseline 0.3.0 files it writes, and its human output (§5.19, §7). Advocate: The strongest case for the new split-format: a machine-readable answer lets tooling and agents read the wiring to change without scraping human output, with its own exact shape. Principles: S5, S4. Reversibility: cheap. Revised: requirements, surface, nonGoals, acceptanceCriteria, planningNote.

## 10. Implementation-planning note

Settled:

- One baseline file per configuration, named after the configuration that `--project` names. `init`, `check`, `prune` and `raise` read and write only that file, from the folder holdline runs in.
- Every tsconfig command stays per configuration, its resolved options piped on stdin. holdline never runs `tsc`.
- Prune starts from the configuration's file at the base, capped by HEAD's, and never reads the working copy.
- A configuration enters only through `init`. A configuration whose file the base lacks is newly listed growth, and one whose file the working copy lacks is not held and is refused.
- `tsconfig-baseline` takes the stamp 0.3.0 for the new shape. The released 0.1.0 shape stays frozen, and a 0.1.0 file listing only `tsconfig.json` is read as that configuration's file.
- A legacy baseline is refused wherever `init`, `check`, `prune` or `raise` starts from it: the working copy for `init` and `check`, HEAD for `prune` and `raise`. It is read per configuration only at a base, and no command but `split` reads it in the working copy, to rewrite it.
- `tsconfig-answer` takes the stamp 0.3.0 for the legacy baseline's refusal reason, and for nothing of `split`. `grownConfigs` holds at most the named configuration, and `grown` holds only its entries.
- holdline's human lines name the configuration's file wherever they name `tsconfig-baseline.json` today: the prune line, the init line, and the raise header and its `git commit` line.
- `split` is a migration command, run once. It has no `--json` and no answer format, and `--json` on it is an unknown option (exit 64). Its contract is its exit code (0 when it wrote, 2 when it refuses, with nothing written or removed), the `tsconfig-baseline` 0.3.0 files it writes, and its human output: the summary, the `check` and `prune` pipes per configuration, the files that replace `tsconfig-baseline.json` in the wiring, and the `git add` and `git commit` lines of the split, as `raise` prints its commit line.
- The change that brings the refusal runs `holdline tsconfig split` at holdline's root, leaving `tsconfig-baseline.json` (`tsconfig.json`'s), `tsconfig.test-baseline.json` and `tsconfig.site-baseline.json`.

Left open:

- Which refusal reason each case takes. Indicatively, a missing file takes `no-baseline`, a file naming another configuration takes `not-listed`, and a legacy baseline takes a new `legacy-baseline`.
- How `holdline/schemas` reports a 0.1.0 file that lists several configurations, since no single 0.3.0 value holds it. It is never read as one configuration's file.
- The exact wording of the refusals and of `split`'s lines, and the conventional commit message `split` prints.

Constraints:

- The maintainer lifts, before the run, what holdline's own split needs: the `*-baseline.json` protected glob is narrowed to `oxlint-baseline.json` and `knip-baseline.json`, along with `prune-tsconfig`'s `protectedWrites`, `wirings.test.ts`'s expectation of it, and `src/contracts/frozen/tsconfig-baseline/` for its unreleased 0.3.0 module. The run edits neither `phax.json` nor `wirings.test.ts`. After the merge, the maintainer restores the protections, with the three files as the step's `protectedWrites`.
- Every other protected path stays untouched by the run: `oxlint-baseline.json`, `knip-baseline.json`, `guardrails.test.ts`, the tsconfigs, `history.lock.json`, and the released modules under `src/contracts/frozen/`.
- holdline's gates run holdline from source, and `prune-tsconfig` runs with HEAD at the phase's base. The phase that commits holdline's split must therefore come before any phase whose code refuses a legacy baseline at HEAD, and every phase must leave `pnpm check:full`, `pnpm tsconfig:check` and `pnpm tsconfig:prune` green.
- The chain and order criteria are tested end to end through the CLI over a real git repository, as the existing prune tests are, including a configuration in a subfolder. `split`'s printed `git add` and `git commit` lines are run as printed in a test.
- The docs the run updates: `docs/tsconfig.md`, `docs/against-the-base.md` (TypeScript growth judged per configuration, and `raise` without a commit between configurations), `docs/formats.md`, the README and `docs/index.mdx` where they name the file, and `docs/releases/0.3.0.md`. The release notes say that 0.3.0 refuses a 0.2.0 baseline listing several configurations until it is split, and that `split` prints the wiring to change.
- No `as`, `!`, `any` or silencing comment. A baseline file is decoded by the format, never trusted.

## 11. Docs page

Page: docs/tsconfig.md

Reader: A maintainer, or the agent in their project, who holds several TypeScript configurations (a `tsconfig.json` and a `tsconfig.test.json`, say) and wires their check, prune and raise by hand, in package scripts or in a phax run.

Example: After `tsconfig.json`, which `tsconfig.test.json` extends, turns `erasableSyntaxOnly` on, the reader runs one prune per configuration with no commit between them. The page shows the `✓ pruned tsconfig-baseline.json …` and `✓ pruned tsconfig.test-baseline.json …` lines, then `git status` with both files modified. It then shows the phax step that lists each file under `protectedWrites`. Last, it shows a project upgrading from 0.2.0: its check is refused, it runs `holdline tsconfig split` once, changes the wiring that `split` prints, and commits the split with the printed line.

## 12. Decision log

- 2026-12-15 q-name decided beside-derived — operator (Rémy Loubradou)
- 2026-12-15 q-format decided names-config — operator (Rémy Loubradou)
- 2026-12-15 q-legacy decided read-for-a-cycle — operator (Rémy Loubradou)
- 2026-12-15 q-legacy decided refuse — operator (Rémy Loubradou) — revised 8 sections
- 2026-12-15 q-split decided split-command — operator (Rémy Loubradou)
- 2026-12-15 q-own-wiring decided maintainer-after — operator (Rémy Loubradou)
- 2026-12-15 q-own-wiring decided in-the-run — operator (Rémy Loubradou) — revised 2 sections
- 2026-12-15 q-split-answer decided other — operator (Rémy Loubradou) — revised 5 sections
