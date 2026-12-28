---
status: Completed
source-spec: docs/specs/2612281417-drop-tsconfig-split.md
completes-spec: true
approved:
  date: 2026-12-28
  baseline: 1f7ea88
---
# Drop tsconfig split

`holdline tsconfig split`, the one-time migration from holdline 0.2.0, leaves the command line. A project that still holds an old `tsconfig-baseline.json` is refused as before (`legacy-baseline`, exit code 2), and is now given the command that still splits it: `npx @lbdremy/holdline@0.3.0 tsconfig split`, with that exact version, called the split command below.

Three phases, ordered so that no commit sends a person to a command that does not run. Phase 01 gives the refusals and the four helps the split command, from one constant of the core. Phase 02 removes the command with the code, tests and helpers that only it used. Phase 03 brings the living documentation and the 0.4.0 notes in line, and holds them with a test.

These hold in every phase:

- No test runs `npx` or reaches the network.
- `src/commands/` is not edited: its `jsonless` option stays.
- No format, stamp, frozen shape, JSON Schema or history lock changes.
- No protected path of `phax.json` changes.
- `holdline.usage.kdl` and `docs/cli/reference.md` are regenerated with `pnpm gen:usage-spec`, then `pnpm gen:reference`, never edited by hand.
- Oxlint's `max-lines` holds every file outside `src/commands/` to 300 lines, tests included. `src/cli/tsconfig.command.ts` and `src/cli/main.test.ts` are at 300 and `src/core/tsconfig/configBaseline.logic.test.ts` is at 299.

This run lands before 0.4.0 is cut and before `command-contract-package`.

## Gate profile

`standard`

## Required commands

- `pnpm gen:usage-spec`
- `pnpm gen:reference`

Both commands are already in `security.agentCommands` of `phax.json`, so nothing has to be added before the run. `pnpm gen:reference` needs the `usage` CLI that `mise.toml` pins.

## Technical arbitrations

- The split command's text is one constant, `SPLIT_COMMAND`, in `src/core/tsconfig/configBaseline.logic.ts`, exported through the core's facade and read by both refusals and by the four helps. Loss accepted: the helps' long strings become template literals with escaped backticks, harder to read in the source.
- The tests write the split command and the refusals as literals, and do not build them from `SPLIT_COMMAND`. Loss accepted: a change of wording is repeated in four test files. In exchange, a wrong version in the constant fails a test.
- The refusals and helps change before the command is removed. Loss accepted: for one commit, holdline has a command that its own helps no longer name, and the usage spec and the reference are regenerated twice.
- `src/cli/tsconfigSplit.test.ts` is rewritten to hold the refusal of `split` and the list of four commands, instead of being deleted. Loss accepted: a test file stays named after a command that is gone.
- A test holds the documentation criteria, reading `docs/` as `typeEscapesDocs.test.ts` does. Loss accepted: a later rewording of the upgrade section may have to change the test too. The release note is looked for in every file of `docs/releases/`, so that re-opening the cycle under another version does not break it.

---

## phase-01 — The refusals and the helps give the split command {#phase-01-refusals-and-helps}

**Recommended model:** claude-sonnet-5-6
**Recommended effort:** medium

A person who meets an old `tsconfig-baseline.json`, in a refusal or in the help of `check`, `init`, `prune` or `raise`, is given `npx @lbdremy/holdline@0.3.0 tsconfig split`. The `split` command itself still runs after this phase.

### Detailed instructions

- In `src/core/tsconfig/configBaseline.logic.ts`, add and export `SPLIT_COMMAND`, the string `npx @lbdremy/holdline@0.3.0 tsconfig split`, beside `LEGACY_FILE`. Its doc comment says that 0.3.0 is the last release with the command, so the version is exact and never follows `package.json`.
- In the same file, `LEGACY_REFUSAL` and `legacyRefusalAt` read `SPLIT_COMMAND` where they wrote `holdline tsconfig split`. Every other character of both messages, the reason `legacy-baseline` and the place of the refusal in the order stay as they are. The messages become: ``tsconfig-baseline.json holds configurations other than tsconfig.json alone, as holdline 0.2.0 wrote it: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split`, then commit the split.`` and ``tsconfig-baseline.json at `HEAD` holds configurations other than tsconfig.json alone: split it once with `npx @lbdremy/holdline@0.3.0 tsconfig split` and commit the split, then prune.`` (or `then raise.`).
- Export `SPLIT_COMMAND` from the facade `src/core/tsconfig/index.ts`, on the line that exports `baselineFileFor` and `LEGACY_FILE`.
- In `src/cli/tsconfig.command.ts`, import `SPLIT_COMMAND` from the facade and use it in the helps of `check`, `init`, `prune` and `raise`, wherever they name `holdline tsconfig split`: two places in each help, the paragraph on the old file and the exit-code list, eight in all. Turn those strings into template literals with their inner backticks escaped (`prefer-template` refuses `+`). Change no other word of the helps. Leave the help and the example of `split` as they are: phase 02 removes them.
- `src/cli/tsconfig.command.ts` is at Oxlint's limit of 300 lines and the import adds one. Make room by reflowing the header comment, whose fourth line holds only the word `reads`.
- Update the expected messages, as literals, in `src/core/tsconfig/configBaseline.logic.test.ts` (one message and the test's title, without adding a line that takes the file past 300), `src/cli/tsconfigLegacy.test.ts` (`WORKING`, `atHead` and the title `$command exits 2 naming holdline tsconfig split`), `src/cli/tsconfigPerConfig.test.ts` (`MESSAGE`) and `src/cli/tsconfigRaiseChain.test.ts` (`MESSAGE`).
- In `src/cli/tsconfigLegacy.test.ts`, add a test over the four commands that runs `<command> --help` with `project.holdline([command, "--help"], "")`. The help wraps at 80 columns when stdout is no terminal, so collapse every run of whitespace to one space before comparing. The text then contains `npx @lbdremy/holdline@0.3.0 tsconfig split` twice and never contains `holdline tsconfig split`.
- Run `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Planned files to create

- (none)

### Planned files to edit

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/core/tsconfig/configBaseline.logic.test.ts`
- `src/core/tsconfig/index.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfigLegacy.test.ts`
- `src/cli/tsconfigPerConfig.test.ts`
- `src/cli/tsconfigRaiseChain.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- (none)

### Boundary contracts

The command line's helps need the exact text of the split command that the core's refusals print. The core provides it as the string `SPLIT_COMMAND` of the tsconfig facade, `src/core/tsconfig/index.ts`; the command line never writes the text itself.

### Test strategy

- check and init refuse an old working copy with the message that gives the split command, with and without --json, writing nothing — medium · example · the message of the spec's Surface as a literal, exit code 2, the reason legacy-baseline and an unchanged file snapshot · in-phase · ac-refuse-working
- a 0.1.0 file that lists only tsconfig.test.json is refused by check with the same message — medium · example · the message of the spec's Surface as a literal and exit code 2 · in-phase · ac-refuse-other
- prune and raise refuse an old HEAD with the message that gives the split command, with and without --json, writing nothing — medium · example · the message of the spec's Surface as a literal, exit code 2, the reason legacy-baseline and an unchanged file snapshot · in-phase · ac-refuse-head
- the help of each of check, init, prune and raise gives the split command and never holdline tsconfig split — medium · table · the split command as a literal in the printed help, its whitespace collapsed · in-phase · ac-help
- the core's refusal of an old working copy holds the reason and the exact message — small · example · the expected refusal as a literal · in-phase

### Implementation order

1. Add `SPLIT_COMMAND` and use it in both refusals; export it from the facade.
2. Update the core test, then the three end-to-end test files.
3. Use it in the four helps, keeping `tsconfig.command.ts` within 300 lines.
4. Add the help test to `tsconfigLegacy.test.ts`.
5. Regenerate the usage spec, then the reference.

### Excluded scope

- Removing the `split` command, its code or its tests, including the two tests of `tsconfigLegacy.test.ts` that run it: phase 02.
- `docs/tsconfig.md`, `docs/formats.md` and the release notes: phase 03.
- Any change to the order of the refusals, their reason or their exit code.
- `src/commands/`.

### Verification

In `src/`, `holdline tsconfig split` remains only in what phase 02 removes: the header of `src/core/tsconfig/split.command.ts`, the `split` command's own example in `src/cli/tsconfig.command.ts`, `src/cli/tsconfigSplit.test.ts`, and in the help test's own negative assertion. In `holdline.usage.kdl`, it remains only under `cmd split`.

### Expected handoff content

Record the name and module of the constant (`SPLIT_COMMAND`, `src/core/tsconfig/configBaseline.logic.ts`, exported by `src/core/tsconfig/index.ts`), the line count of `src/cli/tsconfig.command.ts`, and the places that still name `holdline tsconfig split`. Explain any file-plan deviation phax flags.

### Commit subject

`feat(tsconfig): name the 0.3.0 command that splits an old baseline`

### Commit body

The refusals of a tsconfig-baseline.json written by holdline 0.2.0 for several
configurations, and the helps of check, init, prune and raise, now give
`npx @lbdremy/holdline@0.3.0 tsconfig split`. The text is one constant of the
core, so the refusals and the helps cannot drift apart. The reason, the exit
code and the order of the refusals are unchanged.

---

## phase-02 — Remove the split command {#phase-02-remove-the-command}

**Recommended model:** claude-sonnet-5-6
**Recommended effort:** medium

`holdline tsconfig split` is refused as any unknown command is, with exit code 64, and `holdline tsconfig` lists `check`, `init`, `prune` and `raise` alone. The code, tests and helpers that only `split` used are gone.

### Detailed instructions

- Delete `src/core/tsconfig/split.command.ts` and `src/core/tsconfig/split.command.test.ts`.
- In `src/core/tsconfig/index.ts`, remove the exports of `split`, `Split` and `SplitInputs`. Remove `LEGACY_FILE` from the facade too: only the split's renderer read it there, and the core's own modules import it from `configBaseline.logic.ts`. Keep `baselineFileFor` and `SPLIT_COMMAND`.
- In `src/core/tsconfig/baseline.logic.ts`, `repeated` and `repeatedMessage` are now used in that file alone: drop their `export`, or Knip reports them.
- In `src/cli/tsconfig.command.ts`, remove `splitCommand`, `SplitRefused`, `applied`, `SPLIT_REFUSED`, the `split` and `removeBaseline` members of `TsconfigInputs`, the entry of the group's `commands`, and the imports left unused: `Data`, `Inputs`, `RunContext`, `split`, `Split`, `SplitInputs`, `renderSplit`.
- In `src/cli/tsconfig.composition.ts`, remove the `split` inputs, `removeBaseline`, and the imports of `baselineExists`, `folderExists` and `removeBaseline`.
- In `src/cli/tsconfig.render.ts`, remove `pipeLine`, `SplitLines`, `renderSplit`, and the imports of `LEGACY_FILE` and `splitClosingLines`.
- In `src/cli/lines.contract.ts`, remove `splitClosingLines` and `shellPath`, which only it used. Keep `shellQuoted`: `raisedClosingLines` uses it.
- In `src/adapters/system/baselineFile.ts`, remove `folderExists` and `removeBaseline` and the imports of `rmSync` and `statSync`, and bring the header comment in line. Keep `baselineExists`: the Oxlint and Knip compositions use it.
- In `src/cli/tsconfigLegacy.test.ts`, stop running `split`. Add a helper that writes, over the `preSplit` project, one 0.3.0 file per listed configuration with the old file's entries and reasons: `ownBaselineOf(config, entries)` for `tsconfig-baseline.json`, `tsconfig.site-baseline.json` and `tsconfig.test-baseline.json`. The uncommitted-split test writes those files, takes its snapshot, then expects `prune --base HEAD` to exit 2 with `atHead("prune")` and no file changed. The test of a file listing only `tsconfig.test.json` ends at the refusal, and its title no longer says that the file is then split.
- In the same file, add the case that `tsconfigSplit.test.ts` held until now: with `origin/main` at the old file and those three files in the working copy, `check --base origin/main` exits 0 for each of `tsconfig.json`, `tsconfig.site.json` and `tsconfig.test.json`, and prints `, nothing grown since origin/main (`. Pipe `STRICTEST` for `tsconfig.site.json`, whose file sets it, and `LOOSE` for the two others. Update the file's header comment.
- Rewrite `src/cli/tsconfigSplit.test.ts` whole. In a project whose working copy and `HEAD` hold an old file listing three configurations, `project.holdline(["split"], "")` answers exactly code 64, stdout empty, and stderr ``error: unknown command 'split'\nRun `holdline --help` for usage.\n``, with every file unchanged (`filesOf`, `changedFiles`).
- In that file, `split --json` answers code 64, stdout empty, and one line on stderr. Decode the line with an Effect `Schema.Struct`, never with `as`: `kind` is `refused`, `path` is `["split"]`, `expected` is `one of check, init, prune, raise`. Every file is unchanged.
- In that file, hold the lists of commands: the names of the `cmd` lines nested directly under `cmd tsconfig` in the committed `holdline.usage.kdl`, and those of the headings ``## `holdline tsconfig <name>` `` in `docs/cli/reference.md`, are exactly `check`, `init`, `prune` and `raise`, in that order. `src/cli/main.test.ts` already holds both files to their generators; it is at 300 lines, so add nothing to it.
- Do not use the library's retired words of a group, which would give `split` a sentence of its own.
- Run `pnpm gen:usage-spec`, then `pnpm gen:reference`.

### Planned files to create

- (none)

### Planned files to edit

- `src/core/tsconfig/split.command.ts`
- `src/core/tsconfig/split.command.test.ts`
- `src/core/tsconfig/index.ts`
- `src/core/tsconfig/baseline.logic.ts`
- `src/cli/tsconfig.command.ts`
- `src/cli/tsconfig.composition.ts`
- `src/cli/tsconfig.render.ts`
- `src/cli/lines.contract.ts`
- `src/adapters/system/baselineFile.ts`
- `src/cli/tsconfigLegacy.test.ts`
- `src/cli/tsconfigSplit.test.ts`
- `holdline.usage.kdl`
- `docs/cli/reference.md`

### Optional files that may be edited

- `src/core/tsconfig/configBaseline.logic.ts`
- `src/cli/testing/tsconfigProject.ts`
- `src/cli/testing/tsconfigCalls.ts`

### Boundary contracts

The tsconfig commands need from the composition the inputs of four use cases and one way to write a decided file. `TsconfigInputs` becomes `{ check, init, prune, raise, writeFile }`, and no tsconfig command removes a file any more.

### Test strategy

- holdline tsconfig split is refused as an unknown command, writing and removing no file — medium · smoke · exit code 64, empty stdout, the two stderr lines of the spec and an unchanged file snapshot · in-phase · ac-unknown
- holdline tsconfig split --json is refused with one refused line that lists the four commands, writing and removing no file — medium · smoke · the decoded line's kind, path and expected, exit code 64 and an unchanged file snapshot · in-phase · ac-unknown-json
- the committed usage spec and reference are fresh and list check, init, prune and raise alone under tsconfig — medium · example · what the generators write, and the list of four names · in-phase · ac-listed
- prune refuses an old HEAD while the split files are written and not committed, leaving them byte for byte — medium · example · the message of an old HEAD, exit code 2 and an unchanged file snapshot · in-phase · ac-refuse-uncommitted
- each of three split configurations passes check against a base that holds the old file — medium · example · exit code 0 and the words nothing grown since origin/main · in-phase · ac-base
- a 0.1.0 file that lists only tsconfig.json passes check, then prune — medium · example · exit code 0 for both · in-phase · ac-single
- the formats, their frozen shapes, the JSON Schemas and the history lock are those of before the change — medium · example · the existing history and JSON Schema tests against the committed history.lock.json and json/ · in-phase · ac-formats

### Implementation order

1. Rewrite `tsconfigSplit.test.ts` and the tests of `tsconfigLegacy.test.ts` that ran `split`, so that no lost coverage goes unseen.
2. Remove the command from `tsconfig.command.ts` and `tsconfig.composition.ts`.
3. Remove the renderer, the closing lines and the two adapter functions.
4. Delete the core's use case and its test, and trim the facade and the exports of `baseline.logic.ts`.
5. Regenerate the usage spec, then the reference.

### Excluded scope

- `src/commands/`, `jsonless` included: it goes with `command-contract-package`.
- An alias, a deprecation period or a special sentence for `split`.
- `isLegacy`, the slice read of an old base and the 0.1.0 frozen shape: all stay.
- `splitProject` and the other test helpers whose name speaks of a project already split.
- The pages of `docs/` other than the generated reference: phase 03.

### Verification

Knip in both modes reports no export, file or dependency left behind by the removal, with `knip-baseline.json` still empty. `git diff` shows no change under `src/commands/`, `src/contracts/`, `json/` or in `history.lock.json`.

### Expected handoff content

List what was removed and any export dropped beyond the instructions, say where the coverage of the old-base check now lives (`src/cli/tsconfigLegacy.test.ts`), and confirm that `src/commands/`, `src/contracts/`, `json/` and `history.lock.json` are untouched. Explain any file-plan deviation phax flags.

### Commit subject

`feat(tsconfig)!: remove holdline tsconfig split`

### Commit body

The one-time migration from holdline 0.2.0 leaves the command line, with the
code, tests and helpers that only it used. `holdline tsconfig split` is refused
as any unknown command is, with 64. An old baseline is still refused with the
same reason and code, and an old base is still read per configuration.

BREAKING CHANGE: `holdline tsconfig split` is removed. Split an old
tsconfig-baseline.json once with `npx @lbdremy/holdline@0.3.0 tsconfig split`.

---

## phase-03 — The documentation and the release notes {#phase-03-docs-and-release-notes}

**Recommended model:** claude-sonnet-5-6
**Recommended effort:** medium

The TypeScript page keeps its upgrade path from 0.2.0 with a command that works, no living page presents `split` as a command of the current holdline, and the notes of 0.4.0 name the breaking change.

### Detailed instructions

- In `docs/tsconfig.md`, section `## Upgrading from 0.2.0`, keep the heading as it is: other pages link to its anchor. Quote both refusals as holdline now prints them.
- In the same section, introduce the command with `Split it once, before any `prune` or `raise`, with 0.3.0, the last release that has the command:` and replace the `sh` block's `holdline tsconfig split` with `npx @lbdremy/holdline@0.3.0 tsconfig split`. Keep the whole output block below it unchanged, then the three steps in their order: change the wiring, format the files, commit the split.
- Keep the paragraph that says a base holding the old file is read per configuration. Drop everything after it in the section, from `` `split` reads the working copy only`` to the sentence on the removal of the old file (the operator's decision `trim` on q-split-details). Put one sentence there instead: `npx @lbdremy/holdline@0.3.0 tsconfig split --help` says what the command reads, what it refuses and when it removes the old file.
- In `## Exit codes`, the row of code 0 lists `init`, `prune` and `raise` without `split`. In ``## `--json` ``, the first sentence says that `check`, `init`, `prune` and `raise` take `--json`, with no mention of `split`. In `## What holdline does not do`, the last item says that holdline never commits a raise, without the split. Reread the page for any other sentence that presents the split as something the current holdline does.
- In `docs/formats.md`, section `` `tsconfig-baseline` 0.3.0 ``, the last sentence gives the split command, `npx @lbdremy/holdline@0.3.0 tsconfig split`, and keeps the link to `tsconfig.md#upgrading-from-020`.
- `docs/against-the-base.md` links the word split to the upgrade section and names no command: leave it.
- In `docs/releases/0.4.0.md`, under the title, add the entry of the spec's Surface: marked `**Breaking:**`, saying that `holdline tsconfig split` is removed, that an old file is still refused (`legacy-baseline`), that `npx @lbdremy/holdline@0.3.0 tsconfig split` splits it once, 0.3.0 being the last release with the command, with the link to https://holdline.lesecretairedefernand.co/tsconfig#upgrading-from-020.
- Create `src/cli/tsconfigDocs.test.ts`, following `src/cli/typeEscapesDocs.test.ts` in how it reads the repository's files. It holds the three points below.
- The upgrade section, from its heading to the next `## `: it contains `✗ ` followed by the message of `LEGACY_REFUSAL`, the same for `legacyRefusalAt("HEAD", "prune")` (both from `src/core/tsconfig/configBaseline.logic.ts`), an `sh` block holding the split command alone, directly followed by a block that starts with `✓ split tsconfig-baseline.json (0.1.0) into 3 files`, and the numbered steps starting `Change the wiring`, `Format the files` and `Commit the split`, in that order.
- The living documentation, every `.md` and `.mdx` file under `docs/` outside `briefs/`, `specs/`, `plans/` and `releases/`: none contains `holdline tsconfig split`, even when a line break falls inside it (collapse whitespace first). List the files found in the failure, and check that the walk reaches `tsconfig.md`, `formats.md` and `cli/reference.md`, so that an empty walk does not pass. The exit-codes and `--json` sections of `docs/tsconfig.md` do not contain `` `split` ``.
- The notes: some file of `docs/releases/`, its whitespace collapsed, holds an item that starts with ``- **Breaking:** `holdline tsconfig split` is removed`` and gives the split command before the next item. Search every file, not `0.4.0.md` by name, since `pnpm release:open` may rename it.
- `docs/` is outside oxfmt's reach: keep the pages' line width of about 120 columns by hand.

### Planned files to create

- `src/cli/tsconfigDocs.test.ts`

### Planned files to edit

- `docs/tsconfig.md`
- `docs/formats.md`
- `docs/releases/0.4.0.md`

### Optional files that may be edited

- `docs/against-the-base.md`

### Test strategy

- the upgrade section quotes both refusals as holdline prints them, gives the split command and its output, and keeps the three steps in order — medium · example · the core's refusal messages, the split command as a literal and the order of the steps · in-phase · ac-upgrade-doc
- no living page names holdline tsconfig split, and the exit-codes and --json sections do not list split — medium · example · an empty list of offending files, over a walk that reaches the known pages · in-phase · ac-doc-clean
- the release notes hold a breaking entry that names the removal and gives the split command — medium · example · the entry's opening words and the split command as literals · in-phase · ac-notes

### Implementation order

1. Write `tsconfigDocs.test.ts` and see its three points fail on the current pages.
2. Edit `docs/tsconfig.md`, then `docs/formats.md`.
3. Write the entry of `docs/releases/0.4.0.md`.

### Excluded scope

- The archived briefs, specs and plans, and the notes of past releases, which say what was true.
- `ROADMAP.md`: the maintainer ticks the item once the change has landed.
- `docs/cli/reference.md`: generated, and already without `split`.
- Any other rewording of the TypeScript page.

### Verification

Read the upgrade section from top to bottom as a maintainer coming from 0.2.0: each command it gives runs either on the current holdline or as the `npx` command of 0.3.0, and nothing in it describes the removed command's inner behaviour.

### Expected handoff content

Summarise what the upgrade section kept and dropped, name the other sentences changed on the page, and say that `docs/against-the-base.md` was left or why it changed. Explain any file-plan deviation phax flags.

### Commit subject

`docs(tsconfig): split an old baseline with holdline 0.3.0`

### Commit body

"Upgrading from 0.2.0" gives `npx @lbdremy/holdline@0.3.0 tsconfig split`, its
output and the steps that follow, and points to that release's help for the
rest. No living page names the removed command any more, and the notes of 0.4.0
say that it is gone. A test holds the three.
