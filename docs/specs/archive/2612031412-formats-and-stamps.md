---
status: Completed
date: 2026-12-03
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-03
  baseline: 0e1fe67
---
# Stamped formats, read forever, and the holdline/schemas library

## 1. Context

holdline has its guardrails, its boundaries and its command line (the copy of phax's command library, landed by `command-contracts`), and no adapter yet. `package.json` is at 0.0.0, private, with no `exports`; the `contracts` scope that the boundaries reserve for the schemas and the `holdline/schemas` door is empty.

holdline will write two kinds of file in its users' repositories and on stdout: each tool's baseline (`oxlint-baseline`, `knip-baseline`), committed and kept for years, and the answer of `check`, `prune` and `init` (`check-answer`). It reads two formats it does not own: Oxlint's and Knip's JSON reports (`oxlint-report`, `knip-report`). The fields of each format are settled by the adapters' specs.

phax solved the same problem for its own files in its schemas package (`@lbdremy/phax-schemas`, at phax `a5bbcf4`): each file carries a `$schema` that names its format and the release of its shape; a parse function per format returns a failure as a value; `parseDocument` names a file's format from its `$schema`; an older shape is upgraded in memory, a fact it did not carry marked unknown; each format's old shapes are frozen and their digests locked in `history.lock.json`; one JSON Schema per format is published under `json/`. phax's sources were not readable in this session; this spec relies on the brief's description of them.

The brief settles the stamp URL: `https://unpkg.com/holdline@<X.Y.Z>/json/<format>.schema.json`, served by unpkg from the published package, so no site of holdline's has to serve it.

Ground read:

- `docs/briefs/formats-and-stamps.md` — The brief: every file holdline writes names its format and the release of its shape in `$schema` (an unpkg URL); formats changed in place until the first release, then frozen and digest-locked; older shapes upgraded on read, newer ones refused; `holdline/schemas` loads `effect` and nothing of the command line; the tools' reports have a schema but no stamp. Leaves open the file names, a `$comment`, and the first release's number.
- `docs/briefs/baseline-an-agent-cannot-grow.md` — The product brief: one package, two doors (the `holdline` bin and the `holdline/schemas` library); the stamped formats taken from phax.
- `docs/briefs/oxlint-baseline.md` — The first adapter: its baseline fields, its commands `check`, `prune`, `init` and its exit codes 0, 1, 2 are settled there, not here.
- `docs/briefs/knip-baseline.md` — The second adapter: same commands and exit codes, the same entry shape for the parts both baselines share.
- `docs/briefs/npm-release.md` — Publishing: `exports` with `./schemas` and `./json/*`, the JSON Schemas shipped under `json/` that the stamps point to, the first version 0.1.0 still open there.
- `docs/briefs/boundaries.md` — The `contracts` scope holds the schemas and the `holdline/schemas` door and may import only `effect`.
- `steme.package.json` — The scopes as configured: `contracts` is `src/contracts/**`, empty today.
- `ROADMAP.md` — `formats-and-stamps` comes after `command-contracts` and before the two adapters; the formats are stamped at 0.1.0 by `npm-release`; reading phax's own baselines is a later item.
- `package.json` — Version 0.0.0, private, `files: ["dist"]`, no `exports` yet; `effect` is already a runtime dependency.
- `knip.json` — Says the `holdline/schemas` door joins Knip's entries when its code lands.
- `src/commands/contract/command.ts` — The command library's `Document`: an answer's bytes written as they are, with its format named by its `$schema` URL.
- `src/commands/contract/conformance/cases.ts` — The command library already writes an answer's `$schema` as its first key.

## 2. Problem

A baseline outlives the release that wrote it. Without a stamp, a later holdline cannot tell which shape it is reading: the day a format changes, every baseline written before is either misread (a field read under a new meaning) or refused (a user's CI breaks on a holdline upgrade with nothing to do but rewrite the file by hand). The reverse happens too: a teammate on an older holdline reads a baseline written by a newer one, and without a stamp it fails on a field it does not know, or worse, passes while ignoring it.

Other tools want to read a baseline too (a dashboard of the debt left, a review that shows which exceptions a change touched). Today they would have to copy holdline's shapes, or run the command line to get at them, and would break silently when a shape changes.

The tools' reports have the opposite problem: holdline does not own them, cannot stamp them, and a tool release that moves a field must not be read as 'no findings'.

## 3. Product goal

Every file holdline writes says which format it is and at which release that format took its shape; every holdline release reads every shape an earlier release wrote, and refuses, asking for an upgrade, a shape a later release wrote. Other tools read the same files through `holdline/schemas`, with holdline's own parse functions and verdicts, without loading the command line. The tools' reports are read against a schema of their own that names the field that moved when a tool changes its report.

> A file holdline wrote is never misread and never stranded: it is read as its stamp says, upgraded, or refused with the release to upgrade to.

## 4. Terminology

- **Format** — A named JSON document holdline reads or writes: `oxlint-baseline`, `knip-baseline`, `check-answer` (written, stamped), `oxlint-report`, `knip-report` (read, never written, unstamped).
- **Written format** — A format holdline writes: a baseline or a command's answer. Always stamped.
- **Read format** — A tool's report holdline reads and never writes. Never stamped; its schema names the tool versions it accepts.
- **Stamp** — The X.Y.Z release of holdline at which a written format took a given shape. A format keeps its stamp across releases that do not change it, so a file written by holdline 0.4.0 may carry stamp 0.1.0.
- **Stamp URL** — The `$schema` value of a written file: `https://unpkg.com/holdline@<stamp>/json/<format>.schema.json`.
- **Current shape** — The shape of a format that this release writes, under the format's current stamp.
- **Frozen shape** — An older shape of a format, kept under its stamp so that files carrying it are still read, never edited after it is frozen.
- **Upgrade** — Reading a file of a frozen shape into the current shape, in memory, without rewriting the file.
- **Unknown fact** — In an upgraded document, a value the current shape has and the frozen shape did not carry: marked as unknown, never filled with a default.
- **History lock** — The committed record of the digest of every shape at a released stamp; a shape that differs from its locked digest fails the checks.
- **Newer stamp** — A stamp greater, by X.Y.Z precedence, than the current stamp this release knows for the format.
- **Door** — The `holdline/schemas` import: the formats, their parse functions and their verdicts, loading `effect` and nothing of the command line.

## 5. Functional requirements

### 5.1 Every written file is stamped

The system shall write every file and every answer of a written format with `$schema` as its first key, set to the stamp URL of the format's current shape.

### 5.2 The stamp URL

The system shall form each stamp URL as `https://unpkg.com/holdline@<X.Y.Z>/json/<format>.schema.json`, where `<X.Y.Z>` is the format's stamp and `<format>` the format's name.

### 5.3 One stamp until the first release

WHILE holdline has not had its first release THE system SHALL stamp every written format at 0.1.0, and a change to a format's shape SHALL keep that stamp.

### 5.4 A comment in each baseline

WHERE the written format is a baseline THE system SHALL write a `$comment` as the second key, saying what the file is and that only `prune` may change its entries, and SHALL accept any `$comment` text when reading it.

### 5.5 A file's format named from its stamp

WHEN `parseDocument` is given the text of a written file THE system SHALL return the file's format, the stamp it was read from, and its value in the current shape.

### 5.6 A failure is a value

The door's parse functions shall return every failure as a value naming its kind and a message, and shall never throw on any input text.

### 5.7 Text that is not JSON

IF the text given to a parse function is not JSON THEN the system SHALL fail with kind `not-json`.

### 5.8 A written format without a recognised stamp

IF a document read as a written format carries no `$schema`, or a `$schema` that is not the stamp URL of a holdline format, THEN the system SHALL fail with kind `unstamped` or `unknown-format` respectively, naming the `$schema` it found.

### 5.9 A file from a newer release

IF a document carries a newer stamp of its format THEN the system SHALL fail with kind `newer-release`, naming the format, the document's stamp and the current stamp this release reads, and asking to upgrade holdline.

### 5.10 An older shape upgraded on read

WHEN a document carries the stamp of a frozen shape of its format THE system SHALL return it upgraded to the current shape, naming the frozen stamp it was read from.

### 5.11 A fact the older shape did not carry

WHEN an upgrade reaches a value the frozen shape did not carry THE system SHALL mark it as unknown in the result instead of filling it with a default.

### 5.12 An older stamp holdline never wrote

IF a document carries a stamp not newer than its format's current stamp that is neither the current stamp nor the stamp of a frozen shape THEN the system SHALL fail with kind `unknown-stamp`.

### 5.13 A document that does not match its shape

IF a document does not match the shape its format and stamp name THEN the system SHALL fail with kind `invalid`, naming the path of the first field that does not match and what that field must be.

### 5.14 Reports read without a stamp

The system shall parse a read format without requiring or reading a `$schema`, against the one shape holdline accepts for that tool's report.

### 5.15 One JSON Schema per format

The system shall keep one JSON Schema per format under `json/<format>.schema.json`, derived from the format's current shape, whose `$id` is the format's stamp URL for a written format and whose `description` names the tool versions accepted for a read format.

### 5.16 The JSON Schemas held fresh

IF a JSON Schema under `json/` differs from the one derived from its format's current shape THEN the checks SHALL fail naming the format.

### 5.17 Released shapes locked

IF a shape whose stamp is recorded in the history lock differs from its locked digest, or a frozen shape is missing from the lock, THEN the checks SHALL fail naming the format and the stamp.

### 5.18 The library door

The system shall expose the formats, their parse functions, `parseDocument` and their result types as `holdline/schemas`, whose import loads `effect` and no module of the command line, the command library or the adapters.

## 6. Surface

### file: the stamp of a written file — normative

Summary: Every baseline and every answer holdline writes starts with a `$schema` that names its format and the holdline release of its shape, and opens in an editor with its schema.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json",
      …
    }

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/check-answer.schema.json",
      …
    }

### file: oxlint-baseline.json — indicative

Summary: A baseline committed in the repository says, at its top, what it is, which format and release wrote its shape, and who may change it.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json",
      "$comment": "Written by holdline: the Oxlint findings and disable directives this repository accepts, each with its reason. Fix the code and run `holdline oxlint prune` to remove an entry; never add one by hand.",
      …
    }

### cli: holdline oxlint check --json — indicative

Summary: The answer of `check`, `prune` and `init` on stdout carries the stamp of the `check-answer` format, so a script knows which shape it parses.

    $ oxlint --type-aware -f json . | holdline oxlint check --json
    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/check-answer.schema.json",
      …
    }

### package: holdline/schemas — indicative

Summary: A dashboard or a review tool reads a baseline with holdline's own parse function and verdicts, upgraded to the current shape, without loading the command line.

    import { parseDocument } from "holdline/schemas";

    const read = parseDocument(await readFile("oxlint-baseline.json", "utf8"));

    // read as it is, or upgraded
    { ok: true, format: "oxlint-baseline", stamp: "0.1.0", upgradedFrom: null, value: { … } }

    // a failure, as a value; kind is one of
    // not-json | unstamped | unknown-format | unknown-stamp | newer-release | invalid
    { ok: false, failure: {
        kind: "newer-release", format: "oxlint-baseline", stamp: "0.5.0",
        message: "oxlint-baseline.json is stamped 0.5.0; this holdline reads oxlint-baseline up to 0.3.0. Upgrade holdline." } }

### package: holdline/schemas failure kinds — normative

Summary: A reader branches on six named failure kinds, the same in every release.

    not-json
    unstamped
    unknown-format
    unknown-stamp
    newer-release
    invalid

### file: json/<format>.schema.json — indicative

Summary: An editor or a validator fetches each format's JSON Schema from the URL its stamp names, and a report's schema says which tool versions it accepts.

    $ curl -s https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json | jq '{"$id", title}'
    {
      "$id": "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json",
      "title": "holdline oxlint-baseline"
    }

    $ jq .description json/oxlint-report.schema.json
    "Oxlint's JSON report (`-f json`), as Oxlint 1.93 to 1.96 write it. Read, never written; carries no stamp."

### config: package.json — indicative

Summary: A dependent package can import `holdline/schemas` and reach the JSON Schemas shipped under `json/`.

before:

    "bin": { "holdline": "./dist/cli/main.js" },
    "files": ["dist"],

after:

    "bin": { "holdline": "./dist/cli/main.js" },
    "exports": {
      "./schemas": "./dist/contracts/index.js",
      "./json/*": "./json/*"
    },
    "files": ["dist", "json"],

### internal: history.lock.json — indicative

Summary: The maintainer sees, for each format, the digest of every released shape, and a phase that edits a released shape fails the checks.

    {
      "formats": {
        "oxlint-baseline": { "0.1.0": "sha256-…" },
        "knip-baseline": { "0.1.0": "sha256-…" },
        "check-answer": { "0.1.0": "sha256-…" }
      }
    }

## 7. Non-goals

- The fields of each format (the baselines' entries, the answer's counts, the reports' fields): each adapter's spec settles them and adds its formats to the door.
- The commands' exit code and message when a baseline fails to parse: each adapter's spec maps the failure kinds to its exit codes.
- Publishing, the compiled build and the release that records the first stamps in the history lock: `npm-release`.
- Reading phax's unstamped baselines: the 'phax uses holdline' item, after the first release.
- A command that rewrites a file of an older shape to the current one (phax's `schema upgrade`): `prune` and `init` write the current shape; no other command writes a baseline.
- Stamping the tools' reports, or detecting the tool version from a report.
- Pre-release stamps (`0.1.0-rc.1`): a stamp is X.Y.Z only.
- A site serving the schemas, or a package of its own for `holdline/schemas` (ROADMAP, Later).
- Validating a `$comment`'s text on read.

## 8. Acceptance criteria

### A written file starts with its stamp

Given a written format of holdline, when holdline writes a document of that format, then the document's first key is `$schema` and its value is `https://unpkg.com/holdline@0.1.0/json/<format>.schema.json` with `<format>` the format's name. (refs §5.1, §5.2, §5.3)

### Every written format's stamp follows the grammar

Given every written format the door exposes, when its stamp URL is read, then it matches `^https://unpkg\.com/holdline@\d+\.\d+\.\d+/json/<format>\.schema\.json$` with its own name, and, before the first release, its stamp is 0.1.0. (refs §5.2, §5.3)

### A baseline carries its comment, and any comment is read

Given a baseline format, when holdline writes a baseline, then the door parses a copy whose `$comment` was edited by hand, then the written file's second key is `$comment`, and the edited copy parses with the same value as the original. (refs §5.4)

### A current file names its format and stamp

Given a file written in a format's current shape, when `parseDocument` reads its text, then it returns `ok: true`, the format's name, the current stamp, `upgradedFrom: null`, and a value equal to what was written. (refs §5.5)

### No input makes a parse function throw

Given arbitrary text, including empty text, binary garbage and deeply nested JSON (a property test), when `parseDocument` and each format's parse function read it, then each returns a value, never throws, and every failure names one of `not-json`, `unstamped`, `unknown-format`, `unknown-stamp`, `newer-release`, `invalid` and a non-empty message. (refs §5.6)

### Text that is not JSON

Given the text `{oops`, when `parseDocument` reads it, then it fails with kind `not-json`. (refs §5.7)

### No stamp, or a stamp of no holdline format

Given a JSON object without `$schema`, and one whose `$schema` is `https://unpkg.com/holdline@0.1.0/json/eslint-baseline.schema.json`, when `parseDocument` reads each, then the first fails with kind `unstamped` and the second with kind `unknown-format`, its message naming that URL. (refs §5.8)

### A file from a newer release asks for an upgrade

Given a format whose current stamp is 0.3.0 and a document stamped 0.5.0 for it, when `parseDocument` reads it, then it fails with kind `newer-release`, and its message names the format, 0.5.0, 0.3.0 and says to upgrade holdline. (refs §5.9)

### An older shape is upgraded

Given a format whose current stamp is 0.3.0 with a frozen shape at 0.1.0, and a document stamped 0.1.0, when `parseDocument` reads it, then it returns `ok: true`, the current stamp 0.3.0, `upgradedFrom: "0.1.0"`, and a value that decodes as the current shape. (refs §5.10)

### A missing fact is unknown, not defaulted

Given a frozen shape that lacks a value the current shape has, when a document of the frozen shape is upgraded, then that value is marked unknown in the result, distinguishable from every value the current shape could carry. (refs §5.11)

### An older stamp holdline never wrote

Given a format whose current stamp is 0.3.0 with a frozen shape at 0.1.0, and a document stamped 0.2.0, when `parseDocument` reads it, then it fails with kind `unknown-stamp`. (refs §5.12)

### A wrong field is named by its path

Given a document correctly stamped whose second entry has a number where its shape requires a string, when `parseDocument` reads it, then it fails with kind `invalid`, and its message names that field's path and the expected type. (refs §5.13)

### A report is read without a stamp, and a moved field is named

Given a read format, a report without `$schema` that matches its shape, and a copy of it with one field renamed, when the read format's parse function reads each, then the first parses with `ok: true`, and the second fails with kind `invalid`, naming the path of the field that is missing. (refs §5.14, §5.13)

### Each format has its JSON Schema

Given every format the door exposes, when `json/<format>.schema.json` is read, then it exists, equals the schema derived from the format's current shape, its `$id` is the stamp URL for a written format, and its `description` names the accepted tool versions for a read format. (refs §5.15)

### A stale JSON Schema fails the checks

Given a format's shape changed and its file under `json/` left as it was, when `pnpm test` runs, then it fails, naming the format. (refs §5.16)

### A released shape cannot be edited

Given a shape whose stamp is recorded in the history lock, and a frozen shape absent from it, when the locked shape is edited and `pnpm test` runs, then it fails naming the format and the stamp; and with the edit reverted, it still fails naming the frozen shape missing from the lock. (refs §5.17)

### Before the first release, shapes change in place

Given the history lock records no stamp, when a format's current shape changes while keeping stamp 0.1.0 and its JSON Schema is regenerated, then `pnpm test` passes. (refs §5.3, §5.17)

### The door loads nothing of the command line

Given a fresh Node process, when it imports `holdline/schemas`, then the import succeeds, exposes `parseDocument`, and the modules it loaded include none from the command line, the command library or the adapters, and no package but `effect`. (refs §5.18)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-formats-now — Does this spec land the five formats with placeholder bodies, or only the mechanism, each adapter adding its formats to the door?

- mechanism-only — The mechanism, the door, the lock and the JSON Schema check now, exercised on fixture formats; each adapter's spec adds its formats — abandons: an end-to-end proof on a real format until `oxlint-baseline` lands
- envelopes-now — The five formats registered now with only their envelope (`$schema`, `$comment`), the adapters filling in their fields — abandons: honest formats: five shapes shipped as placeholders, each reshaped by its adapter in the same change as its logic

Recommendation: mechanism-only — The brief leaves each format's fields to its adapter, and a format is changed in place until the first release anyway: a placeholder adds nothing a fixture does not test, and its shape would be rewritten by the next spec. The adapter that adds the first real format reruns every criterion here on it.

Decision: mechanism-only — by operator (Rémy Loubradou), 2026-12-03
Why: The brief leaves each format's fields to its adapter, and a format is changed in place until the first release anyway: a placeholder adds nothing a fixture does not test, and its shape would be rewritten by the next spec. The adapter that adds the first real format reruns every criterion here on it. Advocate: Registering the five envelopes now would prove the door, the stamps, the JSON Schemas and the lock end to end on the real format names before any adapter depends on them. Principles: S1. Reversibility: cheap. Revised: none.

### q-file-names — What are the baselines' file names in the user's repository?

- root-by-format — `oxlint-baseline.json` and `knip-baseline.json` at the root, named after their format — abandons: one place for holdline's files: two more files at a repository's root, and a third per future adapter
- folder — `.holdline/oxlint.json` and `.holdline/knip.json` — abandons: the file naming its own format, and the names phax's users already know (`lint-baseline.json`, `knip-baseline.json`)

Recommendation: root-by-format — A baseline is a file a reviewer must see in a diff; a dotted folder hides it, and the name that equals the format is the one a reader matches to its `$schema` without a lookup. Two files per repository is the expected count.

Decision: root-by-format — by operator (Rémy Loubradou), 2026-12-03
Why: A baseline is a file a reviewer must see in a diff; a dotted folder hides it, and the name that equals the format is the one a reader matches to its `$schema` without a lookup. Two files per repository is the expected count. Advocate: One `.holdline/` folder keeps the root clean, gives every future adapter a home, and offers a single path to protect or to give code owners. Principles: S1, S10. Reversibility: costly. Revised: none.

### q-comment — Does each baseline carry a `$comment`, as phax's files do?

- write-ignore — Written by holdline as the second key, any text accepted on read — abandons: a guarantee that the comment says what holdline wrote: a hand edit stands until the next `prune`
- write-check — Written by holdline, and a different text refused on read — abandons: a user's harmless edit: a reworded comment fails the check like a bad entry
- none — No `$comment` — abandons: the one line that tells an agent or a reviewer, in the file, that entries are never added by hand

Recommendation: write-ignore — The comment speaks to whoever opens the file, the agent first; refusing a reworded comment fails a gate on text that changes no verdict. `prune` rewrites it anyway.

Decision: write-ignore — by operator (Rémy Loubradou), 2026-12-03
Why: The comment speaks to whoever opens the file, the agent first; refusing a reworded comment fails a gate on text that changes no verdict. `prune` rewrites it anyway. Advocate: Checking the text on read guarantees an agent cannot rewrite the rule that tells it not to add entries. Principles: S1, C1. Reversibility: cheap. Revised: none.

### q-first-stamp — Which stamp do the formats carry until the first release, and at it?

- v0-1-0 — 0.1.0, the first version `npm-release` proposes — abandons: a semver signal that the formats are stable: a reader may read 0.x as 'may break'
- v1-0-0 — 1.0.0 — abandons: the match with the package's first version: the first published release would stamp a version it is not

Recommendation: v0-1-0 — The stamp names the release where the shape's schema is published; it must exist on unpkg. Stability is promised by 'read forever', not by the major number.

Decision: v0-1-0 — by operator (Rémy Loubradou), 2026-12-03
Why: The stamp names the release where the shape's schema is published; it must exist on unpkg. Stability is promised by 'read forever', not by the major number. Advocate: A 1.0.0 stamp would tell every reader of a committed baseline that its format is a contract that will keep being read. Principles: S1, C1. Reversibility: costly. Revised: none.

### q-upgrade-now — Is the upgrade of a frozen shape built now, or with the first format change after the first release?

- now — Now, tested on fixture formats with a frozen shape — abandons: code no real format uses until a format first changes after 0.1.0
- at-first-change — At the first change after release; only the lock and the newer-release refusal now — abandons: the promise in place before it is needed: the first change, made in an adapter's pull request, also builds the machine that reads its old shape

Recommendation: now — The first change will come in a pull request about something else, and that is where a frozen shape gets copied wrong; with the upgrade and its tests already in place, the change is a frozen module and a function.

Decision: now — by operator (Rémy Loubradou), 2026-12-03
Why: The first change will come in a pull request about something else, and that is where a frozen shape gets copied wrong; with the upgrade and its tests already in place, the change is a frozen module and a function. Advocate: Waiting avoids carrying unused code, and lets the upgrade be designed against a real change instead of a fixture's guess. Principles: S1, C3. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The stamp URL grammar and the six failure kinds are normative.
- Written formats: `oxlint-baseline`, `knip-baseline`, `check-answer`; read formats: `oxlint-report`, `knip-report`. Their fields are the adapters'.
- A format's stamp is the release at which it took its shape, not the release that wrote the file; 'newer' is relative to the format's current stamp, never to `package.json`'s version (0.0.0 today).
- Before the first release the history lock records no stamp, so in-place changes pass; `npm-release` records the 0.1.0 shapes.
- The command library already writes an answer's `$schema` first; the `check-answer` stamp goes through it.

Left open:

- How the tests declare fixture formats (current shape, frozen shape, upgrade) and reach `parseDocument` with them, while the door exposes only holdline's formats.
- How `holdline/schemas` resolves before the compiled build exists (self-reference from source for the tests), in line with `npm-release`'s `exports`.
- The digest of a shape: of its frozen module's source, as phax, or of its derived JSON Schema.
- How `ac-door` observes the loaded modules.

Constraints:

- The code goes in the `contracts` scope, importing only `effect`; the boundaries are the maintainer's.
- No `as`, `!` or `any`: everything read is decoded with Effect Schema.
- `json/` and `history.lock.json` are new files; whether they join `phax.json`'s protected paths is the maintainer's decision, to ask, never to make in a phase.
- Knip in both modes must accept the door as an entry (`knip.json` names it when its code lands); a fixture format lives in the tests' scope, not in production code.
- Taken from phax's schemas package and adapted, not rewritten, where phax's code fits holdline's guardrails.

## 11. Docs page

Page: docs/formats.md

Reader: The author of a tool that reads holdline's files (a dashboard of the debt left, a review bot), and a user who wants to know what a baseline's `$schema` promises across upgrades.

Example: import { parseDocument } from "holdline/schemas";

const read = parseDocument(await readFile("oxlint-baseline.json", "utf8"));
if (!read.ok && read.failure.kind === "newer-release") console.error(read.failure.message);

## 12. Decision log

- 2026-12-03 q-formats-now decided mechanism-only — operator (Rémy Loubradou)
- 2026-12-03 q-file-names decided root-by-format — operator (Rémy Loubradou)
- 2026-12-03 q-comment decided write-ignore — operator (Rémy Loubradou)
- 2026-12-03 q-first-stamp decided v0-1-0 — operator (Rémy Loubradou)
- 2026-12-03 q-upgrade-now decided now — operator (Rémy Loubradou)
