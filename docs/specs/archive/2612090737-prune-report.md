---
status: Abandoned
date: 2026-12-09
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
---
# Prune reports against the file it overwrites

## 1. Context

`holdline <tool> prune --base <ref>` exists for Oxlint, Knip and TypeScript (tsconfig). Each one reads the baseline committed at the base and the one committed at `HEAD`. It never reads the baseline file in the working copy. It writes the base's entries, capped by `HEAD`'s and lowered to what the code has, over that working-copy file, whatever the file holds. For Oxlint, each count written is the least of the base's count, `HEAD`'s count and the count found. For Knip and tsconfig, an entry is written when the base holds it, `HEAD` holds it and the code still needs it. tsconfig applies the cap to the whole file, including other configurations and the list of configurations. Only the checked configuration is lowered to the code.

The answer is computed against the base. `pruned.lowered` and `pruned.dropped` (Oxlint) and `pruned.dropped` (Knip, tsconfig) list the base's entries whose count went down or that the written file lacks. `baseline` gives the base's size before pruning (for tsconfig, the base's entries for the checked configuration). The text prints `✓ pruned <file> from <base>: N lowered, M dropped`, then one aligned row per entry. The Knip and tsconfig contracts, and docs/tsconfig.md, already admit that an entry `HEAD` holds and the base does not is erased without being listed. Each tool's docs tell the user to commit an entry before running `prune`, because an uncommitted entry is erased.

`prune --base HEAD` is the usual call. It runs as a protected writer before every gate in a phax run, so its output is the record of what happened to the baseline in that step. The answer formats are stamped 0.1.0 and not yet published, so they change in place.

Ground read:

- `src/core/oxlint/prune.command.ts` — Reads the baselines committed at the base and at HEAD, never the working copy; answers `baseline: sizeOf(base's entries)` and `pruned: { base, lowered, dropped }` computed against the base.
- `src/core/knip/prune.command.ts` — Same reading; answers `pruned: { base, dropped }` and the base's size; refuses an entry the base and HEAD both hold whose issue type no report covers.
- `src/core/tsconfig/prune.command.ts` — Same reading; `baseline` is the base's entries for the checked configuration, `dropped` only covers that configuration.
- `src/core/baseline/prune.logic.ts` — `prune` lowers the base's entries to the found counts, `cappedBy` caps those counts by HEAD's; `lowered`/`dropped` are measured against the base's counts.
- `src/core/knip/prune.logic.ts` — Written entries are the base's that HEAD holds, minus the stale ones; `dropped` lists only the stale ones.
- `src/core/tsconfig/baseline.logic.ts` — `prunedBaseline` keeps the base's entries and configurations HEAD holds, for the whole file; `dropped` lists only the checked configuration's base entries the written file lacks.
- `src/contracts/checkAnswer.ts` — `pruned: { base, lowered: Counted[], dropped: Counted[] }`, `Counted` = `{ file, rule, kind, baseline, found }`; `written: { file, entries, debt }` used by init.
- `src/contracts/knipAnswer.ts` — `pruned: { base, dropped: Reasoned[] }`; its comment says an entry HEAD holds and the base does not is erased without being listed.
- `src/contracts/tsconfigAnswer.ts` — `pruned: { base, dropped: { option, reason }[] }`; `baseline` documented as the base's entries before pruning; `written` carries init's `added` and `accepted`.
- `src/cli/oxlint.render.ts` — Header `✓ pruned <file> from <base>: N lowered, M dropped`, then one aligned row per entry, `a → b` or `a → 0, dropped`.
- `src/cli/knip.render.ts` — Header `✓ pruned knip-baseline.json from <base>: N dropped`, one row per dropped entry.
- `src/cli/tsconfig.render.ts` — Header `✓ pruned tsconfig-baseline.json from <base>: <config>, N dropped`, one row per dropped option.
- `src/adapters/system/baselineFile.ts` — `readBaseline` reads the working copy's baseline text, or null when it is missing; used by `check` and `init`, not by `prune`.
- `docs/oxlint.md` — "Prune after fixing code": prune reads the committed baseline, never the working copy, so an uncommitted entry is erased: commit it first.
- `docs/knip.md` — "Prune after removing dead code": same statement for Knip.
- `docs/tsconfig.md` — "Prune after turning an option on" states today's meaning: dropped is measured against the base, an entry HEAD holds and the base does not is erased unlisted, `baseline` counts the base's entries.
- `docs/against-the-base.md` — `prune --base HEAD` runs before the gate in phax; `check --base` compares the working copy with the base.
- `docs/formats.md` — The answers' keys that `check --base` adds, changed in place at 0.1.0 before the first release.

## 2. Problem

The report describes a file nobody holds: the base's baseline. The reader cares about the file `prune` just overwrote. The answer misleads in three ways, for all three tools:

- `dropped` can name an entry `HEAD` had already removed. Nothing left the file, yet the answer says something did.
- An entry the overwritten file holds and the base does not is erased silently. This covers an entry committed since the base and an entry added in the working copy and not committed. It is the one change a maintainer most needs to see, and in a phax run it happens before every gate. The same silence covers a count raised since the base (Oxlint), an entry of another configuration (tsconfig), a configuration listed since the base (tsconfig), and an uncommitted reason edit that the base's reason overwrites.
- `baseline` under `--json` counts the base's entries before pruning, not what the written file holds.

The reverse case is also silent. If the overwritten file lacks an entry, or holds a lower count, than what is written, `prune` puts the entry back and says nothing. With `--base HEAD` only the working copy can differ from the base. With `--base origin/main`, the base, `HEAD` and the working copy can all differ. Because of this mismatch, the report cannot be trusted as an account of what `prune` did.

## 3. Product goal

After `holdline <tool> prune`, the reader learns from the answer and the text what changed in the baseline file `prune` overwrote. That means every entry that left it or was lowered, each with one cause (fixed in the code, or capped by the base or by `HEAD`), every entry or reason the write put back, and how many entries the written file holds. The written file stays exactly what it is today, and the three tools report it the same way.

> Every difference between the file `prune` overwrites and the file it writes is listed, with its cause, and nothing else is.

## 4. Terminology

- **overwritten file** — The baseline file (`oxlint-baseline.json`, `knip-baseline.json`, `tsconfig-baseline.json`) as it stands in the working copy when `prune` starts. `prune` replaces this file, and the report is measured against it.
- **written file** — The baseline `prune` writes: the base's entries, capped by `HEAD`'s, lowered to what the code has. This is unchanged by this spec.
- **base** — The commit `--base <ref>` names. `prune` starts from the baseline committed there.
- **cap** — For an entry's key, one of the three counts the written count is the least of: the base's (`base`), `HEAD`'s (`head`) and the code's (`code`). A count is 0 where that side holds no such entry. For Knip and tsconfig, a side's count is 1 when it holds or still needs the entry and 0 otherwise. For tsconfig, `code` means the checked configuration still needs the entry. Entries of other configurations have no `code` cap.
- **cause** — Why an entry left the overwritten file or was lowered: the first cap, in the order `base`, `head`, `code`, whose count equals the count written.
- **dropped** — An entry the overwritten file holds that the written file does not.
- **lowered** — Oxlint only: an entry whose count in the written file is above 0 and below its count in the overwritten file.
- **restored** — An entry the written file holds that the overwritten file lacks, or (Oxlint) holds with a lower count. This is what the base, `HEAD` and the code all hold back from the overwritten file's edit.
- **reverted** — An entry both files hold whose reason in the written file (the base's) differs from its reason in the overwritten file.

## 5. Functional requirements

### 5.1 What prune writes does not change

The system shall write, for each tool, the same baseline file `prune` writes today from the same report, base and `HEAD`, whatever the overwritten file holds.

### 5.2 The report is measured against the overwritten file

The system shall measure every entry `prune` reports as dropped, lowered, restored or reverted against the overwritten file, never against the base's baseline.

### 5.3 What left the file is listed

WHEN the overwritten file holds an entry the written file does not THE system SHALL list it under `dropped` with its count or reason in the overwritten file and its cause.

### 5.4 What was lowered is listed (Oxlint)

WHEN the written file holds an Oxlint entry with a count above 0 and below its count in the overwritten file THE system SHALL list it under `lowered` with both counts and its cause.

### 5.5 One cause per item

The system shall give each dropped or lowered item exactly one cause, `base`, `head` or `code`: the first of the base's, `HEAD`'s and the code's caps, in that order, whose count equals the count written.

### 5.6 What did not change is not listed

IF an entry is in the overwritten file and in the written file with the same count and reason THEN the system SHALL NOT list it in any of the report's lists, even when the base held it differently.

### 5.7 What came back is listed

WHEN the written file holds an entry the overwritten file lacks, or (Oxlint) holds it with a higher count THE system SHALL list it under `restored` with its count in each file.

### 5.8 Reasons put back are listed

WHEN an entry both files hold has a different reason in the written file than in the overwritten file THE system SHALL list it under `reverted` with both reasons.

### 5.9 tsconfig reports the whole file

The system shall cover every configuration of `tsconfig-baseline.json` in `tsconfig prune`'s report, with each item naming its configuration. Configurations the overwritten file lists and the written file does not go under `droppedConfigs` with their cause. Configurations the written file lists and the overwritten file does not go under `restoredConfigs`.

### 5.10 The answer gives both files' sizes

WHEN `prune` writes THE system SHALL answer the written file's entries and `debt` count under `written`, and the overwritten file's under `baseline`. For tsconfig, both counts are the checked configuration's entries.

### 5.11 No file to overwrite

IF the working copy holds no baseline file THEN the system SHALL write the file, exit 0, answer `overwrote: "missing"` with empty lists and no `baseline`, and say on its header line that there was none.

### 5.12 A file that cannot be read as a baseline

IF the overwritten file is not JSON, does not match the baseline format, or holds two entries for one key THEN the system SHALL still write the file and exit 0. It SHALL answer `overwrote: "unreadable"` or `overwrote: "duplicate-entries"` with empty lists and no `baseline`, and name the reason on a line of its text.

### 5.13 The text, the same for the three tools

WHEN `prune` writes without `--json` THE system SHALL print a header line giving the base, how many entries were lowered, dropped, restored and reverted, and the written file's size. Under it, the system SHALL print one heading per cause or kind of change that has items, in the same order and wording for the three tools, each followed by its aligned rows.

### 5.14 Nothing changed

WHEN the written file equals the overwritten file, entry for entry, THE system SHALL print only the header line, saying nothing changed and giving the written file's size.

## 6. Surface

### cli: holdline oxlint prune — indicative

Summary: Running `holdline oxlint prune` now lists every entry that left or was lowered in oxlint-baseline.json, grouped by why, plus anything put back, and says how many entries the file now holds.

before:

    $ { oxlint -f json . || true; } | holdline oxlint prune --base HEAD
    ✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 1 dropped
      src/legacy/old.ts  unicorn/no-process-exit     line        2 → 1
      src/core/parse.ts  typescript/no-explicit-any  diagnostic  1 → 0, dropped

after:

    $ { oxlint -f json . || true; } | holdline oxlint prune --base HEAD
    ✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 2 dropped; it holds 13 entries, 2 debt
    – lowered to what the code has
      src/legacy/old.ts  unicorn/no-process-exit     line        2 → 1
      src/core/parse.ts  typescript/no-explicit-any  diagnostic  1 → 0, dropped
    – not in the baseline committed at HEAD: prune adds nothing
      src/cli/main.ts    no-console                  diagnostic  1 → 0, dropped

    $ { oxlint -f json . || true; } | holdline oxlint prune --base origin/main
    ✓ pruned oxlint-baseline.json from origin/main: 1 dropped, 1 restored; it holds 12 entries, 2 debt
    – not in the baseline committed at HEAD: prune never restores what HEAD removed
      src/a.ts  no-console  diagnostic  1 → 0, dropped
    – put back: the file held less than the base, HEAD and the code
      src/b.ts  no-alert    diagnostic  0 → 1, restored

    $ { oxlint -f json . || true; } | holdline oxlint prune --base HEAD
    ✓ pruned oxlint-baseline.json from HEAD: nothing changed; it holds 13 entries, 2 debt

### cli: holdline knip prune — indicative

Summary: Running `holdline knip prune` now lists every entry that left knip-baseline.json, grouped by why, plus anything put back, and says how many entries the file now holds.

before:

    $ … | holdline knip prune --report reports/knip-default.json --report - --base HEAD
    ✓ pruned knip-baseline.json from HEAD: 1 dropped
      src/legacy/old.ts  files  src/legacy/old.ts

after:

    $ … | holdline knip prune --report reports/knip-default.json --report - --base HEAD
    ✓ pruned knip-baseline.json from HEAD: 2 dropped; it holds 9 entries, 1 debt
    – no longer found
      src/legacy/old.ts  files    src/legacy/old.ts
    – not in the baseline committed at HEAD: prune adds nothing
      src/cli/main.ts    exports  helper

### cli: holdline tsconfig prune — indicative

Summary: Running `holdline tsconfig prune` now lists every entry and configuration that left tsconfig-baseline.json, whichever configuration it belongs to, grouped by why, and says how many entries the checked configuration now holds.

before:

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
    ✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
      tsconfig.json  skipLibCheck

after:

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD
    ✓ pruned tsconfig-baseline.json from HEAD: 2 dropped; tsconfig.json holds 2 entries, 2 debt
    – no longer needed
      tsconfig.json       skipLibCheck
    – not in the baseline committed at HEAD: prune adds nothing
      tsconfig.test.json  noUncheckedIndexedAccess

### cli: holdline <tool> prune over a missing or unreadable baseline — indicative

Summary: When the baseline in the working copy is missing or cannot be read, `prune` still writes it, but now says so instead of overwriting it silently.

before:

    $ { oxlint -f json . || true; } | holdline oxlint prune --base HEAD
    ✓ pruned oxlint-baseline.json from HEAD: 0 lowered, 0 dropped

after:

    $ { oxlint -f json . || true; } | holdline oxlint prune --base HEAD
    ✓ pruned oxlint-baseline.json from HEAD: there was none; it holds 13 entries, 2 debt

    $ { oxlint -f json . || true; } | holdline oxlint prune --base HEAD
    ✓ pruned oxlint-baseline.json from HEAD: it holds 13 entries, 2 debt
    – the file it overwrote could not be read: two entries for src/a.ts no-console diagnostic

### file: check-answer pruned (holdline oxlint prune --json) — indicative

Summary: A tool reading `holdline oxlint prune --json` gets each lowered or dropped entry with its count before and after and its cause, plus the entries and reasons put back and the sizes of the file before and after.

before:

    "baseline": { "entries": 14, "debt": 2 },
    "pruned": {
      "base": "HEAD",
      "lowered": [{ "file": "src/legacy/old.ts", "rule": "unicorn/no-process-exit", "kind": "line", "baseline": 2, "found": 1 }],
      "dropped": [{ "file": "src/core/parse.ts", "rule": "typescript/no-explicit-any", "kind": "diagnostic", "baseline": 1, "found": 0 }]
    }

after:

    "baseline": { "entries": 15, "debt": 2 },
    "written": { "file": "oxlint-baseline.json", "entries": 13, "debt": 2 },
    "pruned": {
      "base": "HEAD",
      "overwrote": "read",
      "lowered": [{ "file": "src/legacy/old.ts", "rule": "unicorn/no-process-exit", "kind": "line", "before": 2, "after": 1, "cause": "code" }],
      "dropped": [
        { "file": "src/core/parse.ts", "rule": "typescript/no-explicit-any", "kind": "diagnostic", "before": 1, "after": 0, "cause": "code" },
        { "file": "src/cli/main.ts", "rule": "no-console", "kind": "diagnostic", "before": 1, "after": 0, "cause": "base" }
      ],
      "restored": [],
      "reverted": []
    }

### file: knip-answer pruned (holdline knip prune --json) — indicative

Summary: A tool reading `holdline knip prune --json` gets each dropped entry with its reason and cause, plus the entries and reasons put back and the sizes of the file before and after.

before:

    "baseline": { "entries": 10, "debt": 1 },
    "pruned": {
      "base": "HEAD",
      "dropped": [{ "file": "src/legacy/old.ts", "type": "files", "name": "src/legacy/old.ts", "reason": "debt" }]
    }

after:

    "baseline": { "entries": 11, "debt": 2 },
    "written": { "file": "knip-baseline.json", "entries": 9, "debt": 1 },
    "pruned": {
      "base": "HEAD",
      "overwrote": "read",
      "dropped": [
        { "file": "src/legacy/old.ts", "type": "files", "name": "src/legacy/old.ts", "reason": "debt", "cause": "code" },
        { "file": "src/cli/main.ts", "type": "exports", "name": "helper", "reason": "Kept for the plugin API.", "cause": "base" }
      ],
      "restored": [],
      "reverted": []
    }

### file: tsconfig-answer pruned (holdline tsconfig prune --json) — indicative

Summary: A tool reading `holdline tsconfig prune --json` gets every dropped entry and configuration across the whole file, each with its cause, plus the size of the checked configuration before and after.

before:

    "baseline": { "entries": 3, "debt": 3 },
    "pruned": {
      "base": "HEAD",
      "dropped": [{ "option": "skipLibCheck", "reason": "debt" }]
    }

after:

    "baseline": { "entries": 3, "debt": 3 },
    "written": { "file": "tsconfig-baseline.json", "entries": 2, "debt": 2 },
    "pruned": {
      "base": "HEAD",
      "overwrote": "read",
      "dropped": [
        { "config": "tsconfig.json", "option": "skipLibCheck", "reason": "debt", "cause": "code" },
        { "config": "tsconfig.test.json", "option": "noUncheckedIndexedAccess", "reason": "debt", "cause": "base" }
      ],
      "droppedConfigs": [],
      "restored": [],
      "restoredConfigs": [],
      "reverted": []
    }

## 7. Non-goals

- Changing what `prune` writes, how it caps and lowers, or its existing refusals and their order. Reading the overwritten file adds no refusal.
- `check`'s answer and text, and the growth comparison of `shrink-against-base`.
- Warning about, or refusing, a working-copy edit before overwriting it. The report says what was erased; it does not protect it.
- Reporting formatting-only differences between the two files (key order, whitespace, entry order).
- The npm release, and any stamp other than 0.1.0 for the three answer formats.

## 8. Acceptance criteria

### The written file is today's

Given a report, a base and `HEAD` for each tool, run once over a working-copy baseline that matches `HEAD`'s and once over one with an entry added, a count raised, an entry removed and a reason edited, when `holdline <tool> prune --base <ref>` runs in each case, then both runs write byte-for-byte the same baseline file, identical to what `prune` writes today from the same report, base and `HEAD`. (refs §5.1)

### An uncommitted entry is listed as dropped by the base

Given `oxlint-baseline.json` committed at `HEAD`, and a working copy that adds an entry for `src/cli/main.ts` `no-console` `diagnostic` the code still has, when `holdline oxlint prune --base HEAD --json` runs, then `pruned.dropped` holds that entry with `before` 1, `after` 0 and `cause` `base`, and the text lists it under `– not in the baseline committed at HEAD: prune adds nothing`. (refs §5.2, §5.3, §5.5)

### An entry HEAD already removed is not listed

Given a base (`origin/main`) whose baseline holds an entry that `HEAD` and the working copy no longer hold, and code that still has the finding, when `holdline oxlint prune --base origin/main --json` runs, then none of the report's lists names that entry. (refs §5.2, §5.6)

### A fix is caused by the code

Given a working copy equal to `HEAD`'s baseline and the base's, with one Oxlint entry at count 2 the code now has once and one at count 1 the code no longer has, when `holdline oxlint prune --base HEAD --json` runs, then the first is in `pruned.lowered` with `before` 2, `after` 1, `cause` `code`, the second is in `pruned.dropped` with `cause` `code`, and the text lists both under `– lowered to what the code has`. (refs §5.4, §5.3, §5.5)

### A count raised since the base is lowered by the base

Given a base holding an entry at count 1, `HEAD` and the working copy holding it at count 3, and code that has it 3 times, when `holdline oxlint prune --base origin/main --json` runs, then `pruned.lowered` holds it with `before` 3, `after` 1 and `cause` `base`. (refs §5.4, §5.5)

### An entry HEAD removed and the working copy re-added is dropped by HEAD

Given a base holding an entry, `HEAD` not holding it, and a working copy holding it again, when `holdline knip prune --report … --base origin/main --json` runs, then `pruned.dropped` holds it with `cause` `head`, and the text lists it under `– not in the baseline committed at HEAD: prune never restores what HEAD removed`. (refs §5.3, §5.5)

### An entry removed by hand is listed as restored

Given the base and `HEAD` holding an entry the code still has, and a working copy without it, when `holdline oxlint prune --base HEAD --json` runs, then `pruned.restored` holds it with `before` 0 and `after` its written count, and the text lists it under `– put back: the file held less than the base, HEAD and the code`. (refs §5.7)

### A reason edited by hand is listed as reverted

Given a working copy whose entry has a reason different from the one the base holds for the same key, when `holdline knip prune --report … --base HEAD --json` runs, then `pruned.reverted` holds the entry with the working copy's reason and the base's reason, and the written file holds the base's reason. (refs §5.8)

### tsconfig lists another configuration's erased entry and configuration

Given a working-copy `tsconfig-baseline.json` that adds an entry under `tsconfig.test.json` and lists a configuration `tsconfig.build.json` that neither the base nor `HEAD` holds, when `tsc --showConfig -p tsconfig.json | holdline tsconfig prune --base HEAD --json` runs, then `pruned.dropped` holds the entry with `config` `tsconfig.test.json` and `cause` `base`, and `pruned.droppedConfigs` holds `tsconfig.build.json` with `cause` `base`. (refs §5.9, §5.5)

### tsconfig lists a configuration put back

Given a working copy that no longer lists a configuration the base and `HEAD` both list, when `holdline tsconfig prune --base HEAD --json` runs, then `pruned.restoredConfigs` names that configuration. (refs §5.9)

### The answer gives both files' sizes

Given a working-copy baseline of 15 entries (2 `debt`) that `prune` writes as 13 entries (2 `debt`), when `holdline oxlint prune --base HEAD --json` runs, then `baseline` is `{ entries: 15, debt: 2 }`, `written` is `{ file: "oxlint-baseline.json", entries: 13, debt: 2 }`, and the header line ends with `it holds 13 entries, 2 debt`. (refs §5.10, §5.13)

### A missing working copy is written and said

Given a base and `HEAD` that hold a baseline, and a working copy without the file, when `holdline oxlint prune --base HEAD --json` runs, then it exits 0, writes the file, answers `pruned.overwrote` `missing` with every list empty and no `baseline`, and the text header says `there was none`. (refs §5.11)

### An unreadable working copy is written and said

Given a working-copy baseline that holds two entries for one key, and, separately, one that is not JSON, when `holdline knip prune --report … --base HEAD --json` runs on each, then each run exits 0 and writes the file. The first answers `pruned.overwrote` `duplicate-entries` and the second `unreadable`, both with every list empty and no `baseline`. The text has a line beginning `– the file it overwrote could not be read` naming the reason. (refs §5.12)

### Nothing changed

Given a working copy equal to the file `prune` would write, when `holdline tsconfig prune --base HEAD` runs, then stdout is the single header line, saying `nothing changed` and the checked configuration's size. (refs §5.14, §5.6)

### The three tools share the text's structure

Given for each tool, a working copy with one entry fixed in the code and one uncommitted addition, when `holdline oxlint prune`, `holdline knip prune` and `holdline tsconfig prune` each run with `--base HEAD`, then each prints the header line, then the code cause's heading with its row, then `– not in the baseline committed at HEAD: prune adds nothing` with its row, in that order. The rows under both headings are aligned together. (refs §5.13)

## 9. Open questions

### q-reference — Which file is "the file it overwrites": the working copy's baseline, or the one committed at `HEAD`?

- working-copy — The working copy's baseline, read as `check` reads it — abandons: prune's property of reading only committed, trustworthy inputs: it gains an input that can be missing, broken or hand-edited
- head — The baseline committed at `HEAD` — abandons: the usual call: with `--base HEAD` the base and `HEAD` are the same commit, so an uncommitted addition, the one erasure a maintainer most needs to see, stays unreported

Recommendation: working-copy — The working copy is the file actually overwritten. With `--base HEAD` it is the only thing that can differ from the base, so measuring against `HEAD` would leave the report silent in exactly the call phax makes before every gate. The new input changes nothing `prune` writes, so its failures can be reported rather than refused (see q-unreadable).

### q-unreadable — When the overwritten file is missing, not a baseline, or holds two entries for one key, should `prune` refuse or still write?

- write-and-say — Write as today, exit 0, and say on the answer (`overwrote`) and in the text that the file was missing or unreadable, with no per-entry lists — abandons: a per-entry account of what an unreadable file held: the report can only say it could not read it
- refuse — Refuse with exit 2 (`baseline-unreadable`, `duplicate-entries`) and write nothing, as `check` does; write a missing file — abandons: settled point 1: a file prune overwrites today would be left broken, and phax's before-gate step would fail on an input that has no bearing on what is written

Recommendation: write-and-say — What `prune` writes must not depend on the working copy (settled 1), and `prune` is the command that repairs the file. Losing the detailed list for a file nobody can read is the smaller loss, and the report still says what happened.

### q-causes — Which causes, exactly, and does a lowered Oxlint count use the same ones?

- three-caps — Three causes, `base`, `head` and `code`, one per item, the first cap in that order equal to the written count; the same for dropped and lowered — abandons: listing every cap that applies: an entry added since the base and also fixed in the code is reported only as `base`
- two-causes — Two causes: `code`, and one `not-held` covering the base and `HEAD` — abandons: telling an entry added since the base from one `HEAD` removed and the working copy brought back, which differ when the base is not `HEAD`
- all-causes — Each item lists every cap that holds it at the written count — abandons: one heading per item in the text: an item would appear under several headings, or rows would carry a list

Recommendation: three-caps — Settled point 3 already names the base and `HEAD` separately. Putting structural caps first means an addition the code also fixed is still shown as an addition, which is the case the maintainer needs to see. With `--base HEAD`, `head` never occurs, so the usual output stays two headings at most.

### q-restored — Does the report also list what the write puts back: entries or counts the overwritten file lacked, and reasons the base's overwrite?

- every-difference — Yes: `restored` (entries, counts, and for tsconfig `restoredConfigs`) and `reverted` (reasons) — abandons: a smaller change: two more lists in each answer and two more headings in the text
- gone-only — No: only dropped and lowered, as the brief's settled points name — abandons: the guiding rule: a hand-removed entry put back, or a reason the maintainer wrote and lost, changes the file without a word, the same flaw this spec fixes

Recommendation: every-difference — Once the overwritten file is the reference, a restored entry or a reverted reason is a difference in that file, and silence about it repeats the defect. Both lists are empty in the usual case and cost nothing to read.

### q-keys — How does `pruned` carry the causes?

- lists-with-cause — Keep `lowered` and `dropped`, each item with `before`, `after` and a `cause`; add `restored`, `reverted` (and for tsconfig `droppedConfigs`, `restoredConfigs`) and `overwrote` — abandons: reading one cause's items without filtering: a consumer groups by `cause` itself
- list-per-cause — One list per cause (`fixed`, `notAtBase`, `notAtHead`), each item lowered or dropped — abandons: the split between an entry lowered and one removed, which the text and today's consumers rely on
- one-list — One `changes` list, each item with a `change` and a `cause`, like `check`'s `grown` with its `growth` — abandons: the item shapes per change: a restored item and a reverted reason would share one permissive shape with optional fields

Recommendation: lists-with-cause — It keeps the keys a reader already knows, gives each list one exact item shape (explicit over permissive), and makes the cause a closed enum on each item. `before`/`after` replace `baseline`/`found`, whose meaning was the base's count and the count written.

### q-size — Where does the written file's size go?

- baseline-and-written — `written: { file, entries, debt }` for the written file, as `init` answers it, and `baseline` for the overwritten file (absent when it is missing or unreadable); tsconfig's `written` keeps `added` and `accepted` for `init` only — abandons: one fixed `written` shape in `tsconfig-answer`: it becomes a per-command variant
- baseline-redefined — `baseline` gives the written file's size; the overwritten file's size is not given — abandons: the before size, and `baseline`'s single meaning across commands (the file the run read)
- inside-pruned — `pruned.entries` and `pruned.debt` — abandons: the reading that `written` always means what the run wrote, which `init` already answers

Recommendation: baseline-and-written — `baseline` keeps its meaning, the file the run read, which is now the overwritten file, and `written` keeps its meaning, the file the run wrote. The tsconfig variant is the only cost, and the format is not yet published.

### q-text — How does the text show the cause?

- headings — A header line with the counts and the written size, then one `–` heading per cause or change with its aligned rows, the same headings for the three tools apart from the code cause's wording (`lowered to what the code has`, `no longer found`, `no longer needed`) — abandons: one row per line with everything on it: a row's cause is read from the heading above it
- trailing-cell — Today's single block of rows, each ending with its cause (`1 → 0, dropped: not at HEAD`) — abandons: scanning by cause: an uncommitted addition hides among the fixes

Recommendation: headings — The addition erased since the base is the line the maintainer must not miss, and a heading of its own makes it stand out. Headings match how `check` already groups its failures. The code cause reuses each tool's existing `check` wording.

### q-prs — One pull request for the three tools, or one per tool?

- one-pr — One pull request for Oxlint, Knip and tsconfig — abandons: the ROADMAP's one-tool-per-pull-request rule, which keeps each review small
- three-prs — Three pull requests, one per tool — abandons: one vocabulary shipped at once: between merges, two tools would report against different files with different keys and text

Recommendation: one-pr — The change is one report shared by three commands, with shared causes, keys and headings, as `shrink-against-base` was, and that spec departed from the rule for the same reason. The plan can still split it into one phase per tool.

## 9b. Arbitrated questions

None.

## 10. Implementation-planning note

Settled:

- What `prune` writes, how it caps and lowers, and its refusals and their order do not change; the overwritten file is read only for the report.
- The reference is the overwritten file (pending q-reference). Gone and lowered are split by cause `base`, `head`, `code`, first match in that order (pending q-causes).
- The answers change in place at stamp 0.1.0: `check-answer`, `knip-answer` and `tsconfig-answer`. No back-compat: `pruned.lowered`/`dropped` items lose `baseline`/`found` for `before`/`after`, and the contracts' comments saying an entry is erased without being listed are removed.
- tsconfig's report covers the whole file, while `baseline` and `written` count the checked configuration's entries, as `check` does.
- `prune` still exits 0 once it has written, in every case this spec adds.

Left open:

- The exact header and heading wording, within the indicative sketches of §6.
- How the shared comparison of the overwritten and written files is factored across the three tools.
- Whether `overwrote` names the unreadable cases with the existing refusal reasons or its own values.

Constraints:

- Decode the overwritten file with the same readers `check` uses. No `as`, `!` or `any`.
- Keep each tool's existing refusal messages and the order in which they are checked. Reading the working copy comes after them, so it cannot preempt one.
- Update docs/oxlint.md, docs/knip.md and docs/tsconfig.md ("Prune after …", removing "commit it first" as the only warning and tsconfig's paragraph on today's meaning), and docs/formats.md for the `pruned` keys.
- The JSON Schemas shipped under `json/` follow the changed shapes.

## 11. Docs page

Page: docs/oxlint.md, docs/knip.md and docs/tsconfig.md, each tool's "Prune after …" section (with the `pruned` keys in docs/formats.md)

Reader: A maintainer who ran `prune` by hand or read its output in a phax run's before-gate step, and wants to know what left the baseline, why, and what it holds now.

Example: ✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 2 dropped; it holds 13 entries, 2 debt
– lowered to what the code has
  src/legacy/old.ts  unicorn/no-process-exit     line        2 → 1
  src/core/parse.ts  typescript/no-explicit-any  diagnostic  1 → 0, dropped
– not in the baseline committed at HEAD: prune adds nothing
  src/cli/main.ts    no-console                  diagnostic  1 → 0, dropped
