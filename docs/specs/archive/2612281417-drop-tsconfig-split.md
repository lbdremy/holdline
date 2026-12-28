---
status: Completed
date: 2026-12-28
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-28
  baseline: 9a60336
---
# Drop `holdline tsconfig split`

## 1. Context

holdline 0.2.0 wrote the exceptions of every TypeScript configuration into one `tsconfig-baseline.json`. Since 0.3.0 each configuration has its own file. An old file that lists anything but `tsconfig.json` alone is refused by `check`, `init`, `prune` and `raise` with the reason `legacy-baseline` and exit code 2, and the refusal names `holdline tsconfig split`, which rewrites the file once into one file per configuration.

The published 0.3.0 has the command. `package.json` names 0.4.0, opened and not released.

`split` answers in text alone. Every other command of holdline takes `--json`.

The refusal sentences, the helps of the four other commands, `holdline.usage.kdl`, `docs/cli/reference.md`, `docs/tsconfig.md` and `docs/formats.md` all send people to `holdline tsconfig split`.

On 2026-12-28 `npx @lbdremy/holdline@0.3.0 tsconfig split` was run from the published package on a file of two configurations, and split it.

Ground read:

- `docs/briefs/drop-tsconfig-split.md` — The maintainer's decision of 2026-12-28 and what it settles.
- `src/cli/tsconfig.command.ts` — The five tsconfig commands, their helps, and `split`, the only command declared without JSON.
- `src/core/tsconfig/configBaseline.logic.ts` — The two refusal sentences of an old file, and the per-configuration read of an old base.
- `src/cli/tsconfig.composition.ts` — The wiring of `split`: the only use of the folder check and of the file removal.
- `src/cli/tsconfigLegacy.test.ts` — The refusals end to end; two of its tests run `split` to prepare or finish a project.
- `src/cli/tsconfigSplit.test.ts` — What `split` does and prints, end to end.
- `src/commands/commander/run.ts` — How an unknown command of a group is refused, in text and under `--json`.
- `docs/tsconfig.md` — "Upgrading from 0.2.0", the exit codes, the `--json` section and the limits, which all mention `split`.
- `docs/formats.md` — Sends the reader of an old `tsconfig-baseline` to `holdline tsconfig split`.
- `holdline.usage.kdl` — Generated from the commands; docs/cli/reference.md is generated from it.
- `docs/releases/0.4.0.md` — The notes of the opened version, holding only their title.
- `docs/briefs/command-contract-package.md` — The change that waits on this one.

## 2. Problem

`split` is a migration that a project runs once, when it moves from 0.2.0 to 0.3.0. It was never meant to stay, yet it is still a command of holdline that has to be documented, tested and kept working.

It is also the only command without `--json`, and so the only reason the copied command library has an option for commands without JSON. `@lbdremy/command-contract` 0.1.0 has no such option, so holdline cannot move to that package while the command exists.

Removing the command alone would leave the refusals, the helps and the documentation naming a command that no longer runs. A project still on an old file would be stuck.

## 3. Product goal

holdline no longer has the one-time migration command. A project that still holds an old `tsconfig-baseline.json` is refused exactly as before, and the refusal gives it the exact command, from the last release that has it, that splits the file.

> The command goes, the way out stays: whoever meets an old file is given a command that works.

## 4. Terminology

- **old file** — A `tsconfig-baseline.json` in the 0.1.0 shape, as holdline 0.2.0 wrote it, that lists configurations other than `tsconfig.json` alone.
- **split** — Rewriting an old file into one baseline file per configuration, every entry and reason kept.
- **split command** — `npx @lbdremy/holdline@0.3.0 tsconfig split`, with that exact version: 0.3.0 is the last release that has the command.
- **legacy refusal** — The answer of a command that starts from an old file: reason `legacy-baseline`, exit code 2, nothing written.
- **living documentation** — The pages of `docs/` that describe holdline today: everything but `docs/briefs/`, `docs/specs/`, `docs/plans/` and `docs/releases/`.

## 5. Functional requirements

### 5.1 `split` is an unknown command

WHEN `holdline tsconfig split` is called, with or without options, THE system SHALL refuse it as it refuses any unknown command, with exit code 64, writing and removing no file.

### 5.2 Four tsconfig commands

The system SHALL list `check`, `init`, `prune` and `raise`, and no other command, under `holdline tsconfig` in its help, its usage spec and its CLI reference.

### 5.3 An old file in the working copy

IF `check` or `init` finds an old file in the working copy, THEN the system SHALL answer the legacy refusal with a message that gives the split command.

### 5.4 An old file at HEAD

IF `prune` or `raise` finds an old file committed at `HEAD`, THEN the system SHALL answer the legacy refusal with a message that gives the split command.

### 5.5 The helps give the split command

The help of each of `check`, `init`, `prune` and `raise` SHALL give the split command wherever it says that an old file is refused.

### 5.6 An old base is still read

WHILE the base that `--base` names holds an old file, THE system SHALL read the named configuration's entries from it.

### 5.7 A file of `tsconfig.json` alone

WHILE a `tsconfig-baseline.json` in the 0.1.0 shape lists only `tsconfig.json`, THE system SHALL accept it as that configuration's own file.

### 5.8 No format changes

The system SHALL keep the shapes and stamps of `tsconfig-baseline` and `tsconfig-answer`, and the history lock, as they are.

### 5.9 The upgrade stays documented

The section "Upgrading from 0.2.0" of the TypeScript page SHALL give the split command, the output it prints, and the steps that follow in their current order.

### 5.10 No page names the removed command

The living documentation SHALL present the split only as something the split command does, and never as a command of the current holdline.

### 5.11 The release notes say it

The notes of the next release SHALL name the removal of `holdline tsconfig split` as a breaking change and give the split command.

## 6. Surface

### cli: holdline tsconfig split — normative

Summary: Running `holdline tsconfig split` is refused as an unknown command, with exit code 64.

before:

    $ holdline tsconfig split
    ✓ split tsconfig-baseline.json (0.1.0) into 3 files, every entry and reason kept
      tsconfig.json       tsconfig-baseline.json       3 entries
      tsconfig.site.json  tsconfig.site-baseline.json  0 entries
      tsconfig.test.json  tsconfig.test-baseline.json  3 entries
    …
    $? = 0

after:

    $ holdline tsconfig split
    error: unknown command 'split'
    Run `holdline --help` for usage.
    $? = 64

### cli: holdline tsconfig check, init (an old file in the working copy) — normative

Summary: The refusal of a baseline written by holdline 0.2.0 for several configurations now gives the exact `npx` command that splits it.

before:

    ✗ tsconfig-baseline.json holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with `holdline tsconfig split`, then commit the split.

after:

    ✗ tsconfig-baseline.json holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split`, then commit the split.

### cli: holdline tsconfig prune, raise (an old file at HEAD) — normative

Summary: The refusal of an old baseline committed at `HEAD` now gives the exact `npx` command that splits it.

before:

    ✗ tsconfig-baseline.json at `HEAD` holds configurations other than tsconfig.json alone: split it once with `holdline tsconfig split` and commit the split, then prune.

after:

    ✗ tsconfig-baseline.json at `HEAD` holds configurations other than tsconfig.json alone: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split` and commit the split, then prune.

### cli: holdline tsconfig check, init, prune, raise --help — indicative

Summary: The help of each tsconfig command gives the `npx` command that splits an old baseline, both in its text and in its exit codes.

before:

    - 2, when:
      - tsconfig-baseline.json lists configurations other than tsconfig.json alone. Split it with `holdline tsconfig split`

after:

    - 2, when:
      - tsconfig-baseline.json lists configurations other than tsconfig.json alone. Split it with `npx @lbdremy/holdline@0.3.0 tsconfig split`

### file: holdline.usage.kdl — normative

Summary: The usage spec, and the CLI reference generated from it, list four commands under `holdline tsconfig`.

before:

    cmd tsconfig help="…" {
        cmd check help="…"
        cmd init help="…"
        cmd prune help="…"
        cmd raise help="…"
        cmd split help="…"
    }

after:

    cmd tsconfig help="…" {
        cmd check help="…"
        cmd init help="…"
        cmd prune help="…"
        cmd raise help="…"
    }

### file: docs/releases/0.4.0.md — indicative

Summary: The release notes say that `holdline tsconfig split` is gone and which command replaces it.

before:

    # holdline 0.4.0

after:

    # holdline 0.4.0

    - **Breaking:** `holdline tsconfig split` is removed. A `tsconfig-baseline.json` written by holdline 0.2.0 that lists
      configurations other than `tsconfig.json` alone is still refused (`legacy-baseline`). Split it once with
      `npx @lbdremy/holdline@0.3.0 tsconfig split`, the last release that has the command. See
      [Upgrading from 0.2.0](https://holdline.lesecretairedefernand.co/tsconfig#upgrading-from-020).

## 7. Non-goals

- The `jsonless` option and the rest of `src/commands/`: they go with `command-contract-package`.
- An alias, a deprecation period, or a special sentence for the word `split`: it is refused as any unknown word is.
- A JSON answer for the split.
- Reading an old file from the working copy or `HEAD` without a split.
- Any other command, option, answer, exit code or format.
- The archived specs, plans and briefs, and the notes of past releases, which say what was true.
- A change to the published 0.3.0.

## 8. Acceptance criteria

### `split` is refused as an unknown command

Given a project whose working copy and `HEAD` hold an old file, when `holdline tsconfig split` runs, then it exits 64 with nothing on stdout, stderr is ``error: unknown command 'split'`` then ``Run `holdline --help` for usage.``, and every file is as it was. (refs §5.1)

### `split --json` is refused as an unknown command

Given the same project, when `holdline tsconfig split --json` runs, then it exits 64 with nothing on stdout and one line on stderr of kind `refused`, whose `path` is `["split"]` and whose `expected` is `one of check, init, prune, raise`, and every file is as it was. (refs §5.1)

### The usage spec and the reference have four tsconfig commands

Given the committed `holdline.usage.kdl` and `docs/cli/reference.md`, when they are compared with what `holdline --usage` and the reference's generator write, then both are fresh, and under `tsconfig` they hold `check`, `init`, `prune` and `raise` and no `split`. (refs §5.2)

### `check` and `init` refuse an old working copy

Given a project whose `tsconfig-baseline.json` in the working copy lists three configurations, when `check` or `init` runs, with and without `--json`, then it exits 2 and writes nothing; the message is the one the Surface shows for `check` and `init`, with ``split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split`, then commit the split.``; and under `--json` `refused` holds the reason `legacy-baseline` and that message. (refs §5.3)

### An old file listing one other configuration is refused too

Given a `tsconfig-baseline.json` in the 0.1.0 shape that lists only `tsconfig.test.json`, when `holdline tsconfig check --project tsconfig.test.json --base HEAD` runs, then it exits 2 with the same message, which gives the split command. (refs §5.3)

### `prune` and `raise` refuse an old `HEAD`

Given a project whose `tsconfig-baseline.json` at `HEAD` lists three configurations, when `prune --base HEAD` or `raise` runs, with and without `--json`, then it exits 2 and writes nothing; the message is the one the Surface shows for `prune` and `raise`, ending with `then prune.` or `then raise.`; and under `--json` `refused` holds the reason `legacy-baseline` and that message. (refs §5.4)

### An uncommitted split is not enough for `prune`

Given an old file at `HEAD`, and one baseline file per configuration in the working copy, not committed, when `prune --base HEAD` runs, then it exits 2 with the message of an old `HEAD`, and the working copy's files are byte for byte as they were. (refs §5.4)

### Each help gives the split command

Given the four tsconfig commands, when the help of each is printed, then each contains `npx @lbdremy/holdline@0.3.0 tsconfig split`, and none contains `holdline tsconfig split`. (refs §5.5)

### A split project passes against an old base

Given a base that holds an old file, and a working copy that holds one 0.3.0 file per configuration with the same entries and reasons, when `holdline tsconfig check --base origin/main` runs for each configuration, then each exits 0 and says that nothing has grown since the base. (refs §5.6)

### An old file of `tsconfig.json` alone needs nothing

Given a committed `tsconfig-baseline.json` in the 0.1.0 shape that lists only `tsconfig.json`, when `check --base HEAD`, then `prune --base HEAD`, run, then both exit 0. (refs §5.7)

### The formats and the lock are untouched

Given the change applied, when the history checks run and `json/` is regenerated, then the checks pass, and `history.lock.json`, the frozen shapes and the JSON Schemas are the same as before the change. (refs §5.8)

### The upgrade section stands

Given `docs/tsconfig.md`, when its section `## Upgrading from 0.2.0` is read, then the heading is unchanged; the two refusals are quoted as holdline prints them; the split command stands where `holdline tsconfig split` stood, followed by its output; and the steps are, in order, change the wiring, format the files, commit the split. (refs §5.9)

### No living page names the removed command

Given the living documentation, when it is searched for `holdline tsconfig split`, and the exit codes and `--json` sections of `docs/tsconfig.md` are read, then the search finds nothing, and neither section lists `split` among holdline's commands. (refs §5.10)

### The notes name the breaking change

Given the notes of the opened version under `docs/releases/`, when they are read, then an entry marked `**Breaking:**` says that `holdline tsconfig split` is removed and gives `npx @lbdremy/holdline@0.3.0 tsconfig split`. (refs §5.11)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-split-details — After its output and steps, "Upgrading from 0.2.0" describes how the split behaves: what it reads, its missing `--json`, the six cases it refuses, how it names configurations, and when it removes the old file. What becomes of those paragraphs?

- trim — Drop them, and point to `npx @lbdremy/holdline@0.3.0 tsconfig split --help`, which says the same — abandons: The list of refusals on the site: someone whose split is refused has only the refusal's own message and the help of 0.3.0.
- keep — Keep them, reworded as what 0.3.0's command does — abandons: A page about the current holdline: about twenty lines describe in detail a command that it no longer has.

Recommendation: trim — What `trim` gives up is small. Each refusal of 0.3.0 already names its cause, most name the remedy too, and its help lists every case. The command, its output and the order of the steps stay either way.

Decision: trim — by operator (Rémy Loubradou), 2026-12-28
Why: Each refusal of 0.3.0 names its own cause, and its help lists every case. The command, its output and the steps stay on the page. Advocate: The strongest case for keep: someone stuck on a refused split can read every case on the site without installing or running an old release to find its help. Principles: S1, C5. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The command is removed with the code, tests and helpers that only it used. No alias, no deprecation period.
- The legacy refusal keeps its reason, its exit code 2 and its place in the order of refusals. Only the command it names changes.
- The split command is `npx @lbdremy/holdline@0.3.0 tsconfig split`, with that exact version.
- No format, frozen shape or lock changes.
- The change is breaking, and the next release's notes say it.

Left open:

- The exact wording of the helps and of the release note, as long as they give the split command.
- Where the split command's text lives, so that the refusals and the helps cannot drift apart.

Constraints:

- This lands before the next release is cut. Otherwise 0.3.0 is not the last release with the command, and the text is wrong.
- This lands before `command-contract-package`.
- The heading `Upgrading from 0.2.0` keeps its anchor: the notes of 0.3.0, `docs/formats.md` and `docs/against-the-base.md` link to `#upgrading-from-020`.
- No test runs `npx` or reaches the network. The tests that ran `split` to prepare a project write the split files themselves. That 0.3.0 still splits rests on the run of 2026-12-28.
- `src/commands/` is not edited: its option for commands without JSON stays, covered by the library's own tests.
- The library can answer a retired word of a group with its own sentence. It is not used here: `split` is refused as any unknown word is.
- `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated with `pnpm gen:usage-spec` and then `pnpm gen:reference`, never edited by hand.
- No protected path of `phax.json` needs to change.

## 11. Docs page

Page: docs/tsconfig.md

Reader: A maintainer who moves a project from holdline 0.2.0 and whose `tsconfig-baseline.json` lists several configurations.

Example: Split it once, before any `prune` or `raise`, with 0.3.0, the last release that has the command:

npx @lbdremy/holdline@0.3.0 tsconfig split

✓ split tsconfig-baseline.json (0.1.0) into 3 files, every entry and reason kept
  tsconfig.json       tsconfig-baseline.json       3 entries
  tsconfig.site.json  tsconfig.site-baseline.json  0 entries
  tsconfig.test.json  tsconfig.test-baseline.json  3 entries
…

Then, in this order: change the wiring, format the files, commit the split.

`docs/formats.md` names the same command where it says that an old file is rewritten.

## 12. Decision log

- 2026-12-28 q-split-details decided trim — operator (Rémy Loubradou)
