---
status: Abandoned
date: 2026-12-15
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
---
# Chained tsconfig prunes keep every configuration's drops

## 1. Context

`tsconfig-baseline.json` holds the accepted looser compiler options of several configurations in one file: a `configs` list and entries keyed by configuration and option, each with a reason. `holdline tsconfig prune --base <ref>` reads one resolved configuration on stdin, named by `--project` (default `tsconfig.json`), and lowers that configuration's entries: it starts from the baseline committed at the base, keeps only what the baseline committed at HEAD also holds, drops the named configuration's entries that are no longer needed, keeps every other entry with the base's reason, and overwrites the file. It never reads the file in the working copy, so an uncommitted hand edit is erased, which the docs state.

Since stdin carries one configuration, a project with several configurations prunes them one call after another. Every documented wiring does so: holdline's own `pnpm tsconfig:prune` (three prunes joined by `&&`, then oxfmt), its phax `prune-tsconfig` before-gate step (three pipes, then oxfmt), and the phax example in `docs/tsconfig.md` (two pipes). The prunes of Oxlint and Knip hold one baseline per tool, fed by one report, and run once, so they are not affected.

The `--json` answer of prune is a `tsconfig-answer` with `pruned: { base, dropped }`, where `dropped` lists the base's entries of the named configuration that the written file no longer holds, and `baseline` counts the base's entries of that configuration. The format's refusal reasons already include `no-baseline`, `baseline-unreadable` and `duplicate-entries`.

Ground read:

- `src/core/tsconfig/prune.command.ts` — prune starts from the baseline committed at the base, capped by HEAD's, lowers only the named configuration, and overwrites the file without reading the working copy.
- `src/core/tsconfig/baseline.logic.ts` — prunedBaseline keeps every base entry HEAD also holds, with the base's reason, less the named configuration's stale options; dropped lists the named configuration's base entries no longer written; the configs list is what base and HEAD both list.
- `src/core/tsconfig/raise.command.ts` — raise already reads the working copy of tsconfig-baseline.json (absent, unreadable or read), so the reading exists for the tsconfig commands.
- `src/cli/tsconfig.composition.ts` — prune is given the baselines at the base and at HEAD; only raise is given the working copy's text.
- `src/cli/tsconfig.render.ts` — prune's human output: one `✓ pruned tsconfig-baseline.json from <base>: <config>, N dropped` line and one row per dropped option.
- `src/contracts/frozen/tsconfig-answer/v0.2.0.ts` — The released tsconfig-answer: `pruned: { base, dropped }` and a closed list of refusal reasons that already holds `no-baseline`, `baseline-unreadable` and `duplicate-entries`.
- `docs/tsconfig.md` — "Prune after turning an option on" says prune reads the baseline committed at HEAD and never the working copy; the phax example chains one prune per configuration.
- `docs/against-the-base.md` — States for every tool that prune starts from the baseline committed at the base.
- `package.json` — `tsconfig:prune` chains three prunes (tsconfig.json, tsconfig.test.json, tsconfig.site.json) with `&&`, then oxfmt.
- `phax.json` — `prune-tsconfig` runs the same three pipes one after another, then oxfmt, as the only writer of tsconfig-baseline.json.
- `tsconfig-baseline.json` — Lists three configurations; tsconfig.json and tsconfig.test.json each hold erasableSyntaxOnly, isolatedDeclarations and skipLibCheck as debt.

## 2. Problem

When prunes of several configurations run one after another, each one rewrites the whole file from the commit, so every prune erases what the ones before it dropped, and only the last one counts.

The `tsconfig-erasable-and-lib-check` run hit this on 2026-12-14. Its phase turned `erasableSyntaxOnly` on in `tsconfig.json`, which `tsconfig.test.json` extends. The `prune-tsconfig` step reported `1 dropped` for `tsconfig.json`, `1 dropped` for `tsconfig.test.json` and `0 dropped` for `tsconfig.site.json`, and the file ended exactly as it was at HEAD, both entries back. The gate's check then failed with `✗ no longer needed — run holdline tsconfig prune`, and the run cannot get past it, because only the prune step may write the baseline.

Each prune's output says it dropped the entry, and the file says otherwise. Every project with two configurations, the common `tsconfig.json` plus `tsconfig.test.json` case among them, keeps only the last prune of every documented chain. The only workaround is to commit between prunes, which a phax before-gate step cannot do.

## 3. Product goal

Running `holdline tsconfig prune` once per configuration, one after another and in any order, lowers the baseline in one pass: the written file keeps what every prune of the chain dropped, and holds what pruning each configuration from the base would keep. The existing wirings work unchanged. Prune still only lowers, still erases uncommitted additions and reason edits, and its answer keeps its format.

> A prune decides its own configuration from the commit and never brings back what an earlier prune of the working copy dropped.

## 4. Terminology

- **named configuration** — The configuration `--project` names (default `tsconfig.json`), whose resolved form is piped on stdin. Prune judges only its entries.
- **other configuration** — Any configuration of the baseline that is not the named configuration in a given prune call.
- **base baseline** — The `tsconfig-baseline.json` committed at the ref `--base` names.
- **HEAD baseline** — The `tsconfig-baseline.json` committed at HEAD. It caps what prune writes.
- **working copy** — The `tsconfig-baseline.json` on disk when prune runs, committed or not. In a chain, this is the file the previous prune wrote, possibly reformatted.
- **held entry** — An entry, keyed by configuration and option, that both the base baseline and the HEAD baseline hold. It is written with the base's reason.
- **chain** — Several prune calls, one per configuration, run one after another from the same base without a commit between them, as `pnpm tsconfig:prune` and phax's `prune-tsconfig` do.
- **drop** — A held entry that the written file no longer holds.

## 5. Functional requirements

### 5.1 The named configuration is decided from the commit

WHEN `holdline tsconfig prune` writes the baseline THE system SHALL give the named configuration exactly its held entries less those no longer needed, whatever the working copy holds for that configuration.

### 5.2 Other configurations keep the working copy's drops

WHEN `holdline tsconfig prune` writes the baseline from a readable working copy THE system SHALL keep a held entry of an other configuration only if the working copy holds an entry for that configuration and option.

### 5.3 Prune only lowers

The system shall write no entry that is not a held entry and list no configuration that the base baseline and the HEAD baseline do not both list, whatever the working copy holds.

### 5.4 Reasons come from the base

The system shall write every entry with the reason the base baseline gives it, whatever reason the working copy gives it.

### 5.5 A chain gives one file, in any order

WHEN prunes of several configurations run as a chain from the same base THE system SHALL leave a file holding, for each pruned configuration, the entries a lone prune of it from that base would keep, and for every configuration not pruned, its held entries, whatever the order of the calls.

### 5.6 No working copy

IF there is no `tsconfig-baseline.json` in the working copy THEN the system SHALL give every other configuration all its held entries and write the file, without a warning.

### 5.7 A working copy that cannot be read

IF the working copy cannot be read as a tsconfig baseline (not JSON, not the format, a newer format, or two entries for one configuration and option) THEN the system SHALL give every other configuration all its held entries and write the file.

### 5.8 The fallback is said

IF prune fell back for a working copy it could not read THEN the human output SHALL carry a warning line that names `tsconfig-baseline.json` and why it could not be read.

### 5.9 The answer keeps its meaning and format

The system shall report under `pruned.dropped` only the named configuration's base entries that the written file no longer holds, and `baseline` as the base's count for that configuration, in a `tsconfig-answer` with no new key.

### 5.10 Refusals are unchanged

The system shall refuse prune for the same reasons, in the same order and with the same exit code as today, and never refuse because of the working copy.

## 6. Surface

### cli: holdline tsconfig prune — normative

Summary: Running `holdline tsconfig prune` once per configuration, one after another, now keeps what every prune dropped, so a project with several configurations lowers its baseline in one pass.

before:

    $ pnpm tsconfig:prune
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  erasableSyntaxOnly
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.test.json, 1 dropped
      tsconfig.test.json  erasableSyntaxOnly
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.site.json, 0 dropped
    $ git diff --stat -- tsconfig-baseline.json
    $ # nothing: both erasableSyntaxOnly entries are back

after:

    $ pnpm tsconfig:prune
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  erasableSyntaxOnly
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.test.json, 1 dropped
      tsconfig.test.json  erasableSyntaxOnly
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.site.json, 0 dropped
    $ git diff -U0 -- tsconfig-baseline.json
    -    {
    -      "config": "tsconfig.json",
    -      "option": "erasableSyntaxOnly",
    -      "reason": "debt"
    -    },
    -    {
    -      "config": "tsconfig.test.json",
    -      "option": "erasableSyntaxOnly",
    -      "reason": "debt"
    -    },

### cli: holdline tsconfig prune, over an unreadable working copy — indicative

Summary: When the baseline in the working copy cannot be read, `holdline tsconfig prune` still writes the file from the commit and says so in a warning line.

before:

    $ echo '{' > tsconfig-baseline.json
    $ tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  erasableSyntaxOnly

after:

    $ echo '{' > tsconfig-baseline.json
    $ tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
    ! tsconfig-baseline.json in the working copy cannot be read (parse): every other configuration starts from HEAD
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  erasableSyntaxOnly

### file: docs/tsconfig.md — indicative

Summary: The TypeScript page says that prune keeps what the working copy already dropped for the other configurations, so chaining one prune per configuration works.

before:

    `prune` reads the baseline **committed at `HEAD`**, and never the file in your working copy. For the configuration that
    `--project` names, it drops the entries that are no longer needed. It keeps every other entry and every listed
    configuration with their reasons, adds nothing, and overwrites `tsconfig-baseline.json`. So an entry that you added or
    edited by hand and did not commit is erased, which is why you should commit it first.

after:

    `prune` decides the configuration that `--project` names from the baseline **committed at `HEAD`**: it drops the
    entries that are no longer needed, whatever your working copy holds for it. For every other configuration, it keeps the
    committed entries that your working copy still holds, so one prune per configuration, run one after another in any
    order, lowers the file in one pass. It adds nothing and overwrites `tsconfig-baseline.json`, with the committed reasons.
    So an entry that you added or edited by hand and did not commit is still erased, which is why you should commit it first.

## 7. Non-goals

- The prunes of Oxlint and Knip, which hold one baseline per tool and run once.
- `check`, `init` and `raise`.
- One prune call that takes several configurations: stdin keeps carrying one resolved configuration.
- Changing the wirings: `pnpm tsconfig:prune`, phax's `prune-tsconfig` step and the phax example in `docs/tsconfig.md` stay as they are and start working.
- Keeping uncommitted additions, reason edits or newly listed configurations of the working copy: they are still erased.
- Keeping a configuration's removal from `configs` made by hand: the `configs` list stays what the base and HEAD both list.
- Re-running the `tsconfig-erasable-and-lib-check` run, which runs again from `main` once this lands.
- A new refusal reason or any other change to the `tsconfig-answer` or `tsconfig-baseline` formats.

## 8. Acceptance criteria

### The incident's chain keeps both drops

Given a repository whose `tsconfig-baseline.json` at HEAD lists `tsconfig.json`, `tsconfig.site.json` and `tsconfig.test.json`, with `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck` as `debt` for `tsconfig.json` and `tsconfig.test.json`, and whose `tsconfig.json`, which `tsconfig.test.json` extends, now sets `erasableSyntaxOnly: true`, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then with `--project tsconfig.test.json`, then with `--project tsconfig.site.json`, with no commit between them, then each exits 0, the file holds neither `erasableSyntaxOnly` entry and every other entry with its reason `debt`, still lists the three configurations, and `holdline tsconfig check --base HEAD` for `tsconfig.json` and for `tsconfig.test.json` reports nothing under `✗ no longer needed`. (refs §5.2, §5.1, §5.5)

### The order of the chain does not matter

Given the repository of the incident's chain, when the three prunes run as a chain in each of the six orders, each order from a fresh checkout of HEAD, then the six written files are byte-identical, and identical to the file the incident's chain writes. (refs §5.5)

### Running the chain again changes nothing

Given the file the incident's chain wrote, uncommitted, when the same three prunes run again as a chain, then the file is byte-identical to the one before, and each prune reports the same `dropped` as on its first run. (refs §5.5, §5.1, §5.9)

### The named configuration is decided from the commit

Given a working copy from which the `tsconfig.json` entry for `skipLibCheck` was removed by hand, while `tsconfig.json` still sets `skipLibCheck: true`, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then the written file holds the `tsconfig.json` entry for `skipLibCheck` with HEAD's reason, and `pruned.dropped` does not list it. (refs §5.1)

### A drop of another configuration survives

Given a working copy from which the `tsconfig.test.json` entry for `isolatedDeclarations` was removed, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then the written file holds no `tsconfig.test.json` entry for `isolatedDeclarations`, and holds every other `tsconfig.test.json` entry of HEAD. (refs §5.2)

### An uncommitted entry or configuration is erased

Given a working copy that adds a `tsconfig.test.json` entry for `noUnusedLocals` and lists a configuration `tsconfig.e2e.json` with one entry, none of which HEAD holds, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then the written file holds neither entry and does not list `tsconfig.e2e.json`. (refs §5.3)

### An edited reason is put back

Given a working copy that changes the reason of the `tsconfig.test.json` entry for `skipLibCheck` from `debt` to `kept for the fixtures`, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then the written file holds that entry with the reason `debt`. (refs §5.4)

### Another base still caps every configuration

Given `--base origin/main`, where the baseline at `origin/main` has no `tsconfig.test.json` entry for `isolatedDeclarations` and HEAD and the working copy still hold it, when `holdline tsconfig prune --base origin/main` runs for `tsconfig.json`, then the written file holds no `tsconfig.test.json` entry for `isolatedDeclarations`. (refs §5.3, §5.2)

### A missing file is written from the commit

Given a repository where `tsconfig-baseline.json` was deleted from the working copy and is committed at HEAD, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then it exits 0 without a warning line, and the file holds every held entry of the other configurations. (refs §5.6)

### An unreadable file is written from the commit, with a warning

Given a working copy whose `tsconfig-baseline.json` is `{`, and in another case one that holds two entries for `tsconfig.test.json` and `skipLibCheck`, when `holdline tsconfig prune --base HEAD` runs for `tsconfig.json`, then again with `--json`, then each exits 0, the file holds every held entry of the other configurations, the human output carries a `!` line naming `tsconfig-baseline.json` and why it cannot be read, and the `--json` answer holds no key that the `tsconfig-answer` format lacks today. (refs §5.7, §5.8, §5.9)

### The answer names only its configuration's drops

Given the incident's repository after the `tsconfig.json` prune of the chain, when `holdline tsconfig prune --project tsconfig.test.json --base HEAD --json` runs, then `pruned.dropped` is exactly `[{ "option": "erasableSyntaxOnly", "reason": "debt" }]`, `baseline` is `{ "entries": 3, "debt": 3 }`, and the human output of the same call is `✓ pruned tsconfig-baseline.json from HEAD: tsconfig.test.json, 1 dropped` followed by the row `tsconfig.test.json  erasableSyntaxOnly`. (refs §5.9)

### The working copy never refuses and never comes first

Given a working copy that cannot be read, and a baseline at HEAD that does not list `tsconfig.e2e.json`, when `holdline tsconfig prune --project tsconfig.e2e.json --base HEAD` runs with that configuration piped, then it exits 2 with the refusal `not-listed`, as today, and the working copy is left as it was. (refs §5.10)

## 9. Open questions

### q-start — Where does prune start for the configurations it does not name?

- working-held — From the working copy, held to the base and HEAD: an entry is kept only if both commits and the working copy hold it, with the base's reason — abandons: The rule that prune's result depends only on the commits and the piped configuration. The working copy now shapes the file, so a hand-removed entry of another configuration stays removed.
- one-call-many — Keep reading only the commit, and let one call prune several configurations — abandons: Every existing wiring. stdin carries one resolved configuration, so the call needs another input channel, and `pnpm tsconfig:prune`, phax's `prune-tsconfig` and the docs example would all have to change, phax.json being a protected path.

Recommendation: working-held — The working copy only ever loses entries relative to the commits under this rule, so prune still only lowers, and the chains that already exist start working without a change. The lost purity costs little: a hand removal of another configuration's entry is a lowering, which `check` judges anyway. The requirements are written for this option.

### q-named — Is the named configuration also held to the working copy?

- named-from-commit — No: the named configuration is decided from the base held to HEAD, whatever the working copy holds for it — abandons: A hand removal of a still-needed entry of the named configuration. Prune puts it back, so the working copy's state for that configuration does not survive its own prune.
- named-held-too — Yes: every configuration, the named one included, keeps only what the working copy holds — abandons: Prune as the way to repair its own configuration. A needed entry removed by mistake stays removed, and only `git restore` brings it back.

Recommendation: named-from-commit — Prune owns the configuration it judges, so deciding it from the commit keeps that configuration's result the same as today, and a re-run of the chain gives the same file. Both options satisfy order independence. Restoring a needed entry is not a raise, because the entry is held at the base and at HEAD.

### q-unreadable — What does prune do with a working copy it cannot read (missing, unparsable, another or newer format, duplicate entries)?

- fallback-warn — Fall back to the commit for every configuration and write the file. A missing file is silent; an unreadable one prints a `!` warning line — abandons: The drops of earlier prunes in a chain whose file was mangled between calls. They are lost, and only the human output says so, not the `--json` answer.
- refuse-unreadable — Refuse an unreadable working copy with the existing `baseline-unreadable` or `duplicate-entries` reason, exit 2, and fall back only when the file is missing — abandons: Prune's promise to overwrite whatever the file holds. A hand-broken baseline blocks every prune until it is restored by hand, and inside a phax run only the operator can restore a protected path.

Recommendation: fallback-warn — Between chained prunes the file is one holdline wrote, possibly reformatted, so it is always readable. An unreadable one is a hand edit, and settled point 2 says hand edits are erased as today. Falling back keeps that and keeps the refusals unchanged. The warning means the loss is not silent to the person running prune.

### q-answer — What do the answer and the output say about the other configurations' entries that the working copy had already dropped?

- say-nothing — Nothing: `dropped` and the human output stay the named configuration's, as today — abandons: A view, in one answer, of everything the written file lacks compared with the commit. A reader of one prune's answer alone does not see the drops of the other configurations, which earlier prunes already reported.
- name-kept-drops — Add a list of the other configurations' drops that were kept, as a new key in `tsconfig-answer` and a line in the output — abandons: An unchanged format. `tsconfig-answer` takes a new stamp in this cycle, and every prune of a chain repeats the drops of the prunes before it.

Recommendation: say-nothing — Each drop is reported once, by the prune that made it, and settled point 4 allows a format change only if the spec shows it must. Nothing here requires one.

### q-docs — Which docs say that prune now reads the working copy?

- tsconfig-and-base-page — `docs/tsconfig.md`, plus one sentence in `docs/against-the-base.md` linking to it. `oxlint.md` and `knip.md` say nothing — abandons: Keeping the cross-tool page free of a TypeScript-only nuance.
- tsconfig-only — Only `docs/tsconfig.md` — abandons: Accuracy of `docs/against-the-base.md`, which would still say that every prune starts from the baseline committed at the base.

Recommendation: tsconfig-and-base-page — The cross-tool page states the prune rule for all three tools, so leaving it unchanged would leave a false sentence. Oxlint and Knip run one prune over one report and never meet the problem, so their pages need no word.

## 9b. Arbitrated questions

None.

## 10. Implementation-planning note

Settled:

- Prune only lowers: it writes only held entries and lists only configurations both commits list, whatever the working copy says.
- Uncommitted additions, reason edits and newly listed configurations are erased, as today.
- A chain of prunes from one base, in any order, gives the file that pruning each configuration from that base and keeping every drop gives.
- The `configs` list stays what the base and HEAD both list.
- `pruned.dropped`, `pruned.base` and `baseline` keep their meaning, and the `tsconfig-answer` format does not change.
- The refusals, their order and their exit codes do not change, and the working copy is read only once every existing refusal has passed.
- The wirings (`pnpm tsconfig:prune`, phax.json's `prune-tsconfig`, the docs' phax example) do not change.

Left open:

- Pending the verdicts of q-start, q-named, q-unreadable, q-answer and q-docs. The requirements follow the recommended options, and another verdict revises the requirements it names.
- The exact wording of the warning line for an unreadable working copy.

Constraints:

- `tsconfig-baseline.json`, `phax.json`, the tsconfigs and `src/contracts/frozen/` are protected paths: the run touches none of them.
- The order-independence criterion is tested end to end through the CLI, over a real git repository, the way the existing prune tests are.
- The `$comment` and `$schema` that holdline writes in the baseline are unchanged.
- No `as`, `!`, `any` or silencing comment. The working copy's text is decoded with the baseline reader that `raise` already uses.

## 11. Docs page

Page: docs/tsconfig.md

Reader: A maintainer or agent of a project with several TypeScript configurations who lowers the baseline after turning an option on, by hand or in a phax before-gate step.

Example: After `tsconfig.json`, which `tsconfig.test.json` extends, turns `erasableSyntaxOnly` on, the reader runs one prune per configuration, one after another, with no commit between them. The page shows the three `✓ pruned` outputs and the resulting `git diff` with both `erasableSyntaxOnly` entries gone. It then explains that prune decides its own configuration from the commit, keeps what the working copy already dropped for the others, and still erases uncommitted additions and reason edits.
