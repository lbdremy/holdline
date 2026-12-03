---
status: Completed
source-spec: docs/specs/2612031412-formats-and-stamps.md
completes-spec: true
approved:
  date: 2026-12-03
  baseline: c244f51
---
# Formats and stamps

This run builds the mechanism behind holdline's stamped formats. It adds no format of holdline's own (q-formats-now: mechanism-only). All of it goes under `src/contracts/`, the `contracts` scope, which imports only `effect`. The mechanism has these parts:

- the stamp URL grammar and the six failure kinds;
- the definition of a written format and a read format, with a written format's frozen shapes and upgrades, and the marker for an unknown fact;
- one factory that turns a list of definitions into `parseDocument`, a parse function per format, the writer that stamps a document, and later each format's JSON Schema.

`src/contracts/index.ts` is the `holdline/schemas` door, and `package.json`'s `exports` names it. The door exposes holdline's formats. That list is empty until `oxlint-baseline` adds the first one. Each spec criterion is proved on fixture formats in `src/contracts/testing/`. No fixture is ever in production code. The adapter that adds the first real format reruns the criteria on it.

There are four phases:

1. **phase-01:** the stamps, parsing, the failure kinds, the upgrades and the door.
2. **phase-02:** one JSON Schema per format, its generator `pnpm gen:json-schemas`, and the test that keeps `json/` fresh.
3. **phase-03:** the history lock `history.lock.json`. It records no stamp until `npm-release`, and its check runs under `pnpm test`.
4. **phase-04:** the door proved in a fresh Node process, and the docs page `docs/formats.md` (spec §11).

phax `a5bbcf4` is in this repository's object store as the local ref `refs/sources/phax`, which is never pushed. Its schemas package is `packages/schemas/` there: `src/index.ts`, `src/document.ts`, `src/parsed.ts`, `src/shapes.ts`, `src/formats/`, and `build/` with `jsonSchemas.ts`, `snapshots.ts`, `equivalence.ts`, `strictCheck.ts`, `history.lock.json`, `releases.json` and `shipped-json.json`. phax's own stamping is in `src/schemas/`. A session may run only two commands on that ref:

- `git ls-tree -r --name-only refs/sources/phax <dir>`
- `git show refs/sources/phax:<path>`

Read it to take what fits holdline's guardrails, adapted, not rewritten. Do not copy it whole: holdline's formats are its own. A phase cannot write the git index, so it never runs `git mv`, `git checkout <ref> -- <path>` or `git restore`. It writes files with its editing tools.

The run needs no change to a protected path before it starts:

- `package.json` (not protected) gains `exports` with `./schemas` → `./dist/contracts/index.js`. Knip maps that path to `src/contracts/index.ts`, as it maps the `bin`, so the door becomes Knip's entry and `knip.json` stays as it is.
- The JSON Schema generator sits in `src/contracts/testing/`. Knip's default run reaches it through its package script. The production run leaves `testing/` out, as `knip.json` already says.
- The `tests` scope already allows `node:crypto`, `node:child_process`, `node:fs`, `node:os`, `node:path` and `node:url`. The door's test watches the loaded modules through a hook passed to the child process as a `data:` URL, so no scope needs `node:module`.

If a gate still fails because of a protected file, the phase stops and its handoff says which change the maintainer must commit.

`json/` and `history.lock.json` are new files, and this run creates them. Whether they and the lock's check join `phax.json`'s protected paths is the maintainer's decision (q-protect). That change is made after the run, because a protected path cannot be created by a phase.

## Gate profile

`standard`

## Required commands

- `git show refs/sources/phax`
- `git ls-tree refs/sources/phax`

The maintainer dropped these grants in `a15c049` and re-adds them to `security.agentCommands` in `phax.json` before `phax run`. Remove them again after the run. The brief for this plan authorizes exactly these two commands, read-only, on phax `a5bbcf4`. A session uses `git ls-tree refs/sources/phax` to list phax's schemas package and `git show refs/sources/phax` to read a file of it. Granted by prefix, `git show refs/sources/phax` also lets a session read any object reachable from that ref, and write a file through `--output=<file>` wherever its sandbox already lets it write. No other command is needed. The generator `pnpm gen:json-schemas` is created in phase-02 but not run in this run, because holdline has no format to write yet. Its behaviour is tested on fixtures in a temporary folder.

## Technical arbitrations

- One factory, `defineFormats(definitions)` in `src/contracts/formats.ts`, returns an object holding the format descriptors, `parseDocument`, a parse function per format, `write` and, from phase-02, each format's JSON Schema. The door builds it from holdline's own definitions in `src/contracts/holdline.ts` and exports only what a reader needs. The tests build their own registry from the fixture formats. Knip counts every export of a non-door module that only a test uses as unused, and it does not track object members. With this design the mechanism is used in production even before holdline has a format, and the door stays narrow. Loss accepted: the writer and the JSON Schemas are reached as members of an object, which Knip cannot report as unused.
- Fixture formats live in `src/contracts/testing/`, the `tests` scope that Knip's production run leaves out. There are three:

  - `fixture-renamed`: written, a baseline with a `$comment`. Its current stamp is 0.3.0, and it has a frozen 0.1.0 shape whose upgrade only renames a field, so every fact is known.
  - `fixture-added`: written, no `$comment`. Its current stamp is 0.3.0, and its frozen 0.1.0 shape lacks a fact the current shape has.
  - `fixture-report`: read, unstamped, with the tool versions it accepts.

  Each frozen shape is a module of its own: `src/contracts/testing/frozenRenamed.ts` and `src/contracts/testing/frozenAdded.ts`. Loss accepted: the criteria are proved on shapes no user writes. Each adapter reruns them on its real formats.
- An unknown fact is a dedicated marker the door exports: a value with its type and a guard. The current shape's decoder can never produce it. An upgraded value carries the marker where the frozen shape had no value. Loss accepted: a reader of an upgraded value branches on the marker for each fact the format declares it may not know.
- A written format's parse function, given the stamp URL of another holdline format, fails with kind `unknown-format`. Its message names the format it expected and the `$schema` it found. The six kinds stay closed. Loss accepted: a reader cannot tell 'another holdline format' from 'no holdline format' by the kind alone, only by the message.
- Every parse function catches every exception, including a RangeError on deeply nested input. A failure of `JSON.parse` becomes `not-json`, and any later exception becomes `invalid` with a non-empty message. Loss accepted: a defect in the decoder is reported as `invalid` and does not crash the run.
- The JSON Schema check compares parsed JSON (deep equality), never bytes, so `pnpm format` (oxfmt) can format `json/` without making it stale. oxfmt's own check holds the formatting. A file in `json/` that names no format fails the check too. Loss accepted: two schemas that differ only in key order count as equal.
- The JSON Schema check and the history lock check are tests (`pnpm test`) with their helpers in `src/contracts/testing/`. The `contracts` scope cannot read a file, and the spec asks `pnpm test` to fail. Loss accepted: these checks are not part of the door, and a reader cannot run them.
- The door's test watches the modules a fresh Node process loads with a synchronous resolve hook (`module.registerHooks`, Node 26). The hook is passed to the child process as `--import data:text/javascript,…` and prints the resolved URLs on exit. The test then asserts that every repository module is under `contracts/` and that the only npm package is `effect`. Loss accepted: the observation relies on a Node API, which mise pins.

## Arbitrated questions

### q-digest — What does the history lock digest for a shape at a released stamp: the source of its frozen module, as phax does, or its derived JSON Schema?

- source — sha256 of the frozen (snapshot) module's source text, as phax does. At release each current shape is snapshotted into a frozen module, and a test holds the current shape at a locked stamp equal to its snapshot (by derived JSON Schema), as phax's `build/snapshots.ts` and `equivalence.ts` do — abandons: tolerance of cosmetic edits: a comment, an import path or a formatter release that touches a frozen module fails the lock until the maintainer handles it
- json-schema — sha256 of the shape's derived JSON Schema in a canonical form, the same for current and frozen shapes, with no source file read — abandons: what the JSON Schema does not express: a refinement Effect cannot render, or an upgrade function from a frozen shape, can change at a released stamp without failing the lock; and an `effect` release that changes its JSON Schema output fails every locked digest with no shape changed

Recommendation: source — The lock exists to catch a frozen shape copied or edited wrong in a pull request about something else. Only the source digest sees every change to what a released shape decodes, including its filters and its upgrade function. The JSON Schemas already have their own freshness check against `json/`. The spec asks to take phax's design where it fits, and this is phax's. The cosmetic edits it fails on are rare and visible.

Decision: source — by operator (Rémy Loubradou), 2026-12-03
Why: The lock exists to catch a frozen shape copied or edited wrong in a pull request about something else. Only the source digest sees every change to what a released shape decodes, including its filters and its upgrade function. The JSON Schemas already have their own freshness check against `json/`. The spec asks to take phax's design where it fits, and this is phax's. The cosmetic edits it fails on are rare and visible. Advocate: Digesting the derived JSON Schema treats every shape the same way, reads no source file, and never fails on a comment, an import path or a formatter release that changes nothing a reader sees. Principles: C1, C3. Reversibility: costly. Revised: none. Phase: phase-03.

### q-door-resolve — How does the `ac-door` test import `holdline/schemas` by its name before the compiled build exists?

- build-in-test — The test compiles `src/` with `tsc -p tsconfig.build.json --outDir <tmp>/dist` once, in `beforeAll`. It writes `<tmp>/package.json` with `package.json`'s `name`, `type` and `exports`, and links `<tmp>/node_modules` to the repository's. A fresh `node` in `<tmp>` then imports `holdline/schemas` by self-reference from the compiled JavaScript — abandons: a fast, compiler-free test: the test spawns the TypeScript compiler (seconds), and it fails when anything in `src/` does not build, not only the door
- source-condition — `exports["./schemas"]` gains a `holdline-source` condition naming `./src/contracts/index.ts` before `default`. The test runs `node --conditions=holdline-source --import tsx` from the repository root and filters tsx's own modules out of the list — abandons: a published `exports` that names only shipped files, and a proof on what ships: the package would name a source file it does not include, and the test reads TypeScript through tsx instead of the compiled JavaScript
- path-import — The test imports `src/contracts/index.ts` by path through tsx, and separately checks that `exports["./schemas"]` maps to that file's build output — abandons: the proof that the name `holdline/schemas` resolves in a real Node process: a wrong `exports` key or path would pass

Recommendation: build-in-test — Only this option proves what `npm-release` will publish. The name resolves through the real `exports`, the JavaScript is compiled, no loader runs, and the published `package.json` stays clean. A few seconds in one `beforeAll` is the cost, and the full build failing the test is a signal `npm-release` needs anyway.

Decision: build-in-test — by operator (Rémy Loubradou), 2026-12-03
Why: Only this option proves what `npm-release` will publish. The name resolves through the real `exports`, the JavaScript is compiled, no loader runs, and the published `package.json` stays clean. A few seconds in one `beforeAll` is the cost, and the full build failing the test is a signal `npm-release` needs anyway. Advocate: A source condition would still resolve `holdline/schemas` by its name through `exports`, with no compiler spawned, so the test would stay fast and fail only for reasons that concern the door. Principles: C4, C5. Reversibility: cheap. Revised: none. Phase: phase-04.

### q-protect — After this run, do `history.lock.json` and the check that reads it become protected paths of `phax.json`? (The spec leaves this to the maintainer. A phase cannot create a protected file, so the change comes after the run.)

- lock-and-check — Protect `history.lock.json`, `src/contracts/history.test.ts` and `src/contracts/testing/history.ts`, and add them to `guardrails.test.ts`'s list. `json/` stays unprotected: it is generated and its freshness test holds it — abandons: a phase's ability to record a release's digests or fix the lock's check: every lock change, `npm-release`'s 0.1.0 entries included, is a maintainer commit
- lock-only — Protect `history.lock.json` only — abandons: the check's integrity: a session can edit the check's test or helper so that an edited released shape passes against an untouched lock
- none — Protect nothing; the lock and its check are ordinary files — abandons: the lock as a guard against an agent: a session that edits a released shape can rewrite its digest in the same change, and the check passes

Recommendation: lock-and-check — The lock is a guardrail against exactly the agent that edits a released shape. Like every other guardrail of holdline, it holds only if neither the record nor the code that checks it can be changed in the same pull request. Recording digests is a release step, which is the maintainer's already.

Decision: lock-and-check — by operator (Rémy Loubradou), 2026-12-03
Why: The lock is a guardrail against exactly the agent that edits a released shape. Like every other guardrail of holdline, it holds only if neither the record nor the code that checks it can be changed in the same pull request. Recording digests is a release step, which is the maintainer's already. Advocate: Protecting only the lock keeps the recorded digests out of an agent's reach while leaving the check's code open to ordinary phases, so a defect in it can be fixed without a maintainer commit. Principles: C2, C4. Reversibility: cheap. Revised: none. Phase: phase-03.

## Decision log

- 2026-12-03 q-digest decided source — operator (Rémy Loubradou)
- 2026-12-03 q-door-resolve decided build-in-test — operator (Rémy Loubradou)
- 2026-12-03 q-protect decided lock-and-check — operator (Rémy Loubradou)

---

## phase-01 — Stamps, parsing and upgrades behind the holdline/schemas door {#phase-01-stamps-and-parsing}

**Recommended model:** claude-opus-5-5
**Recommended effort:** high
**Assignment reason:** The phase designs a mechanism the code does not show yet: the parse order of the failure kinds, frozen shapes and their upgrades, an unknown-fact marker that is typed without escapes, and a factory whose typing keeps per-format values. It must also stay Knip-clean with no format in production and fit Oxlint's strictest categories.

A tool reading holdline's files can import `holdline/schemas` and parse a document by its stamp. It gets one of three results: a value in the current shape, an older shape upgraded with its missing facts marked unknown, or a failure returned as a value with one of six kinds. Every rule is proved on fixture formats, while the door exposes holdline's own formats, of which there are none yet.

### Detailed instructions

- Read phax's schemas package before designing: `git ls-tree -r --name-only refs/sources/phax packages/schemas`, then `git show refs/sources/phax:packages/schemas/src/document.ts`, `src/parsed.ts`, `src/shapes.ts`, `src/index.ts` and one or two modules of `src/formats/`. Also skim phax's own stamping under `src/schemas/`. Take its structure where it fits holdline's guardrails (no `as`, `!` or `any`, readonly parameters, every Oxlint category but nursery). Adapt it, do not rewrite it from scratch, and do not copy phax's formats.
- Read the Effect 4 Schema API from `node_modules/effect` (the installed version, ^4.1.4). You need three things from it: decoding unknown input to a result value without throwing, the path of the first issue and what was expected there, and encoding a value back. Everything read from outside is decoded with Effect Schema, never narrowed with a cast.
- `src/contracts/stamp.ts`: `stampUrl(format, stamp)` returns `https://unpkg.com/holdline@<stamp>/json/<format>.schema.json`. `readStampUrl(text)` returns `{ format, stamp }`, or a value meaning 'not a holdline stamp URL', through an anchored regex with named groups (`prefer-named-capture-group` is on): `^https://unpkg\.com/holdline@(?<stamp>\d+\.\d+\.\d+)/json/(?<format>[a-z][a-z0-9-]*)\.schema\.json$`. A stamp is X.Y.Z only, with no pre-release suffix. `compareStamps(a, b)` compares by numeric precedence, so 0.10.0 is greater than 0.9.0.
- `src/contracts/failure.ts`: `failureKinds`, the readonly tuple `not-json`, `unstamped`, `unknown-format`, `unknown-stamp`, `newer-release`, `invalid` in that order, and its `FailureKind` type. A `Failure` holds `{ kind, message }` plus the facts its kind names: `format`, `stamp` and `current` for `newer-release`; `found` (the `$schema` read) for `unstamped`/`unknown-format`; `path` and `expected` for `invalid`. The result types follow spec §6. A written format answers `{ ok: true, format, stamp, upgradedFrom, value } | { ok: false, failure }`, where `stamp` is the current stamp and `upgradedFrom` is `null` or the frozen stamp. A read format answers `{ ok: true, format, value } | { ok: false, failure }`.
- `src/contracts/format.ts`: the definition types. A written format is `{ kind: 'written', name, stamp, shape, comment, frozen }`. `stamp` is the current stamp, `shape` the Effect Schema of the document's body, `comment` the `$comment` text for a baseline or `null` otherwise, and `frozen` the older shapes, each `{ stamp, shape, upgrade }`. A read format is `{ kind: 'read', name, shape, accepts }`, where `accepts` is the sentence that names the tool versions accepted, for phase-02's JSON Schema `description`. Also export the unknown-fact marker: a value, its type and a guard, never producible by a current shape's decoder. Each `upgrade` maps a decoded frozen value to the current shape's value and puts the marker on each fact the frozen shape did not carry. Choose between a chain (0.1.0 → next → current) and a direct upgrade to current the way phax does, and say which in the handoff.
- `src/contracts/formats.ts`: `defineFormats(definitions)` returns `{ formats, parseDocument, parse, write }`. `formats` lists the descriptors (name, kind, and for a written format its stamp and stamp URL). `parse` holds one parse function per format, by name. Check the definitions once: a duplicate name, or a frozen stamp not lower than the current stamp, is a defect the factory refuses when it is called. A written document is read in this order:

  1. Text that `JSON.parse` refuses → `not-json`.
  2. Not an object, or no `$schema` key → `unstamped`, naming what it found.
  3. A `$schema` that is not a string, does not match the grammar, or names a format that is not registered → `unknown-format`, its message naming the URL found.
  4. A stamp newer than the format's current stamp → `newer-release`, with the message `<format> is stamped <stamp>; this holdline reads <format> up to <current>. Upgrade holdline.`
  5. The current stamp → decode the current shape.
  6. A frozen stamp → decode that frozen shape, upgrade it, and set `upgradedFrom`.
  7. Any other stamp → `unknown-stamp`.
  8. A decode that fails → `invalid`, naming the path of the first field that does not match (for example `entries[1].file` or `entries.1.file`) and what that field must be (for example 'a string').

  On a baseline, `$comment` is accepted with any string text and is not part of the decoded value.
- `parse.<name>` for a written format applies the same rules, restricted to that format. A stamp URL of another holdline format is `unknown-format`, and its message names the expected format and the URL found. `parse.<name>` for a read format never requires or reads a `$schema`: it decodes the whole document against the format's shape, and a failure is `invalid` with the path of the field. No function ever throws. Wrap the whole path so that any exception becomes a failure value (`not-json` from `JSON.parse`, `invalid` afterwards), always with a non-empty message.
- `write(name, value)` encodes a written format's current-shape value. It returns JSON text with `$schema` (the current stamp URL) as the first key, `$comment` as the second key on a baseline, then the body's keys, indented by two spaces and ending with a newline. Only the current shape is ever written. A value holding the unknown marker cannot be written: make this a type error if the types allow it, otherwise a defect.
- `src/contracts/holdline.ts`: holdline's definitions, an empty list today, with one comment saying that each adapter's spec adds its formats here. Export the registry `defineFormats(...)` returns, typed so that adding a format later keeps per-format value types. `src/contracts/index.ts` is the door. It exports `parseDocument`, the parse functions, the `formats` descriptors, `failureKinds`, the unknown marker with its guard, and the result, failure and format-descriptor types. Export nothing else, and do not export the factory. The door's import graph reaches only `src/contracts/` and `effect`.
- `package.json`: add `"exports": { "./schemas": "./dist/contracts/index.js", "./json/*": "./json/*" }` after `bin`, and set `files` to `["dist", "json"]` (spec §6). Keep `private` and `version` as they are; publishing belongs to `npm-release`. `pnpm knip` must pass in both modes without touching `knip.json`. Every export of a non-door module must be used by production code. A mechanism that only tests reach goes through the fixture registry's members, not through a new export. If Knip reports something about `./json/*` that only a protected file could fix, drop that one key and report it in the handoff, keeping `./schemas`.
- Fixtures in `src/contracts/testing/`. `fixtureFormats.ts` builds `fixtures = defineFormats([...])` from three formats.

  - `fixture-renamed`: written, with a `$comment`. Current 0.3.0: `{ entries: [{ file: string, count: number, reason: string }] }`. Frozen 0.1.0 in `frozenRenamed.ts`: `{ entries: [{ path: string, count: number, reason: string }] }`; its upgrade renames `path` to `file`, so every fact is known.
  - `fixture-added`: written, no comment. Current 0.3.0: `{ entries: [{ file: string, count: number, owner: string }] }`. Frozen 0.1.0 in `frozenAdded.ts`: `{ entries: [{ file: string, count: number }] }`; its upgrade marks `owner` unknown.
  - `fixture-report`: read, `{ files: [{ path: string, diagnostics: number }] }`, with `accepts` naming 'Fixture tool 1.0 to 1.2'.

  Adjust field names if needed, but keep one frozen shape per module, because phase-03 digests those modules.
- Tests, each beside its module:

  - `src/contracts/stamp.test.ts`: the grammar as a table, and stamp precedence at its boundaries.
  - `src/contracts/formats.test.ts`: each example of the spec's criteria on the fixture registry.
  - `src/contracts/formats.property.test.ts`: fast-check on a fixed seed, following `src/commands/testing/property/harness.ts`. It covers arbitrary strings, arbitrary JSON values, objects with random `$schema` values, and one deeply nested array or object (at least 10,000 levels), passed to `parseDocument` and to each parse function of the fixture registry and the door.
  - `src/contracts/holdline.test.ts`: the door's `formats` equal `holdline.ts`'s registry. Every written format the door exposes has a stamp URL matching the grammar with its own name, at stamp 0.1.0. The list is empty today, so also prove the assertion on the fixture formats' URLs (grammar only).
- No `as`, `!`, `any`, `oxlint-disable` or `@ts-*` comment, and no overload looser than its signature. A failing gate is fixed in the code. Run `phax brief <path>` before editing a path outside this phase's planned files.

### Planned files to create

- `src/contracts/stamp.ts`
- `src/contracts/stamp.test.ts`
- `src/contracts/failure.ts`
- `src/contracts/format.ts`
- `src/contracts/formats.ts`
- `src/contracts/formats.test.ts`
- `src/contracts/formats.property.test.ts`
- `src/contracts/holdline.ts`
- `src/contracts/holdline.test.ts`
- `src/contracts/index.ts`
- `src/contracts/testing/fixtureFormats.ts`
- `src/contracts/testing/frozenRenamed.ts`
- `src/contracts/testing/frozenAdded.ts`

### Planned files to edit

- `package.json`

### Optional files that may be edited

- `src/contracts/upgrade.ts`
- `src/contracts/decode.ts`

### Boundary contracts

Reader → contracts: a tool outside holdline needs the formats, a parse function per format, `parseDocument`, the six failure kinds, the unknown marker and the result types. It gets them from `holdline/schemas` (`src/contracts/index.ts`, mapped by `package.json`'s `exports`). The door loads only `src/contracts/` and `effect`. Future adapters and cli → contracts: an adapter that adds a format puts its definition in `src/contracts/holdline.ts`, then writes through the registry's `write` and reads through its parse function. Tests → contracts: the tests build their own registry with `defineFormats` from fixture definitions and never add a format to the door.

### Test strategy

- write puts $schema first, set to the stamp URL of the format's current shape — small · example · the first key of the parsed output and the URL built from the format's name and stamp · in-phase · ac-stamp-first
- a stamp URL is accepted or refused exactly as the grammar says, and stamps order by X.Y.Z precedence — small · table · a table of URLs (pre-release, wrong host, wrong folder, upper case, 0.10.0 against 0.9.0) with their expected reading · in-phase · ac-stamp-url-grammar
- every written format the door exposes has a stamp URL matching the grammar with its own name, at 0.1.0 — small · example · the anchored regex of the spec with the format's own name, and the stamp 0.1.0 · in-phase · ac-stamp-url-grammar
- a written baseline has $comment as its second key, and a copy with its comment edited by hand parses to the same value — small · metamorphic · the value parsed from the original and from the edited copy are deeply equal · in-phase · ac-comment
- a file written in a current shape parses to its format, the current stamp, upgradedFrom null and the value written — small · property · round trip: parseDocument(write(value)) yields the generated value · in-phase · ac-parse-current
- no text makes parseDocument or a parse function throw, and every failure names one of the six kinds and a non-empty message — small · fuzz · a returned value whose failure kind is in failureKinds with a non-empty message, on a fixed seed and on a 10,000-level nested input · in-phase · ac-never-throws
- the text {oops fails with kind not-json — small · example · the failure kind not-json · in-phase · ac-not-json
- an object without $schema fails unstamped, and one stamped for eslint-baseline fails unknown-format naming that URL — small · example · the failure kinds and the URL in the message · in-phase · ac-unstamped
- a document stamped 0.5.0 for a format at 0.3.0 fails newer-release naming the format, both stamps and the upgrade — small · example · the failure kind and a message holding the format, 0.5.0, 0.3.0 and Upgrade holdline · in-phase · ac-newer
- a document of a frozen 0.1.0 shape parses at 0.3.0 with upgradedFrom 0.1.0 and a value that decodes as the current shape — small · example · the result's stamps, and the current shape's decoder accepting the value · in-phase · ac-upgrade
- a fact the frozen shape lacks is the unknown marker after upgrade, never a value the current shape could carry — small · example · the marker's guard is true on that fact, and the current shape's decoder refuses the marker · in-phase · ac-unknown-fact
- a stamp at or below the current stamp that names neither it nor a frozen shape fails unknown-stamp — small · boundary · the failure kind for 0.2.0, against success for 0.1.0 and 0.3.0 · in-phase · ac-unknown-stamp
- a number where the second entry needs a string fails invalid, naming that field's path and the expected type — small · example · the failure kind, and a message holding the path of entries' second item's field and the word string · in-phase · ac-invalid-path
- a report without $schema parses, and a copy with one field renamed fails invalid naming the missing field's path — small · example · ok true on the original, then the failure kind and the missing field's path · in-phase · ac-report-unstamped
- the door's formats are exactly holdline.ts's registry, and defineFormats refuses duplicate names and a frozen stamp not below the current one — small · example · equality with the registry's descriptors, and the factory's refusal · in-phase

### Implementation order

1. Read phax's schemas package through refs/sources/phax and Effect 4's Schema API.
2. stamp.ts and failure.ts with their tests.
3. format.ts (definitions, unknown marker), then formats.ts (defineFormats: parse, parseDocument, write).
4. The fixture formats and their frozen modules, then formats.test.ts and the property test.
5. holdline.ts, the door index.ts, holdline.test.ts.
6. package.json exports and files, then make Knip pass in both modes and steme clean.

### Excluded scope

- Any real holdline format (oxlint-baseline, knip-baseline, check-answer, oxlint-report, knip-report): each adapter's spec adds its own (q-formats-now).
- Routing the command library's answers through check-answer.
- JSON Schemas and json/ (phase-02), the history lock (phase-03), the fresh-process proof of the door and docs/formats.md (phase-04).
- Any edit to a protected path of phax.json (knip.json, the tsconfigs, .oxlintrc.json, steme files, vitest.config.ts).
- A command that rewrites an older file to the current shape; pre-release stamps.

### Verification

The fixture registry passes every example of the spec's criteria §5.1–§5.14 in `formats.test.ts`. The property test passes on its fixed seed, including the deeply nested input. `src/contracts/index.ts` imports only modules under `src/contracts/` and `effect`. `package.json` has `exports` with `./schemas` and `./json/*`, and `files` with `dist` and `json`. Knip passes in both modes with `knip.json` unchanged.

### Expected handoff content

The handoff must cover:

- The exact module paths and exported names: `stampUrl`, `readStampUrl`, `compareStamps`, `failureKinds`, the result and failure types, the format definition types, the unknown marker and its guard, `defineFormats`, the registry in `src/contracts/holdline.ts`, and what the door exports.
- The shape of the registry's members (`formats`, `parseDocument`, `parse`, `write`) and how a later phase adds a member (phase-02 adds the JSON Schemas).
- Whether upgrades chain or go straight to the current shape.
- How a frozen shape is held, one module per frozen stamp, which phase-03 digests, and the exact fixture modules.
- The exact message format of each failure kind.
- Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.
- Anything Knip or steme forced, including a dropped `./json/*` export.

### Commit subject

`feat(contracts): stamp, parse and upgrade documents behind holdline/schemas`

### Commit body

Add the stamped-format mechanism in the contracts scope. It holds the stamp URL grammar, the six failure kinds returned as values, the definitions of written and read formats with their frozen shapes, and the unknown-fact marker. defineFormats builds parseDocument, a parse function per format and a writer that puts $schema first and a baseline's $comment second. src/contracts/index.ts is the holdline/schemas door, named by package.json's exports. It exposes holdline's formats, none yet, because each adapter adds its own. Every rule is proved on fixture formats under src/contracts/testing/, including a property test that no input makes a parse function throw.

---

## phase-02 — One JSON Schema per format, generated and held fresh {#phase-02-json-schemas}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The phase adds a derivation the repository does not have yet: Effect 4's JSON Schema output, extended with the stamp's $id, $schema and $comment. It also adds a generator that Knip must accept in both modes without a configuration change. That is more design than the default effort covers.

An editor or a validator can fetch each format's JSON Schema at the URL its stamp names. The schema's `$id` is the stamp URL for a written format, and its `description` names the accepted tool versions for a read format. `pnpm test` fails, naming the format, when a file under `json/` no longer matches the format's current shape.

### Detailed instructions

- Read phax's `packages/schemas/build/jsonSchemas.ts` (`git show refs/sources/phax:packages/schemas/build/jsonSchemas.ts`) and `shipped-json.json`. Read Effect 4's JSON Schema derivation in `node_modules/effect`. Take phax's approach where it fits.
- In `src/contracts/formats.ts`, add a `jsonSchemas` member to the registry `defineFormats` returns: each format's JSON Schema as a plain JSON value, derived from its current shape. A written format's schema has:

  - the JSON Schema dialect in its own `$schema` keyword;
  - `$id` set to the format's stamp URL;
  - `title` set to `holdline <format>`;
  - the body's properties, plus a `$schema` property whose `const` is the stamp URL;
  - for a baseline, a `$comment` property of type string.

  A read format's schema has `title` `holdline <format>` and a `description` that quotes its `accepts` sentence and says it is read, never written, and carries no stamp. It has no `$id`. Keep the derivation pure, so it stays in the `contracts` scope and imports only `effect`. Do not add it to the door's exports: a reader fetches the files.
- `src/contracts/testing/jsonSchemaFiles.ts` (tests scope: `node:fs`, `node:path`, `node:url`) provides two functions. `writeJsonSchemaFiles(registry, dir)` writes `<dir>/<format>.schema.json` for every format of the registry, as `JSON.stringify(schema, null, 2)` plus a newline, and creates the folder only when there is a file to write. `staleJsonSchemaFiles(registry, dir)` returns the problems, each naming its format: a missing file, a file whose parsed JSON differs from the derived schema, or a `.schema.json` file in `dir` that names no format of the registry. Compare parsed JSON for deep equality, never bytes, because `pnpm format` (oxfmt) formats `json/`. A missing `dir` with no format to expect is not a problem.
- `src/contracts/testing/writeJsonSchemas.ts`: a script with a top-level await. It writes holdline's registry (`src/contracts/holdline.ts`) into `json/` at the repository root, resolved from `import.meta.url`, with no argument and no `process.env`. Add the script `"gen:json-schemas": "tsx src/contracts/testing/writeJsonSchemas.ts"` to `package.json`. Knip's default run takes the file as an entry through the script, and its production run leaves `testing/` out. Do not run it in this phase: holdline has no format yet, and the command is not granted.
- `src/contracts/jsonSchemas.test.ts` has three parts:

  1. Holdline's registry against the committed `json/` folder at the repository root, expected to have no problem. The folder is absent today, so the test must pass without it. On failure, the message lists each stale format and says to run `pnpm gen:json-schemas`.
  2. The fixture registry written into a temporary folder with `writeJsonSchemaFiles`, then checked with `staleJsonSchemaFiles`: no problem. Each file exists and parses. A written format's `$id` equals its stamp URL. The read format's `description` contains its `accepts` sentence.
  3. Staleness: build a second registry with `defineFormats` from a copy of one fixture definition whose current shape has one more field, keeping the same name and stamp. Check it against the folder written from the original. The result is one problem naming that format. A deleted file is reported as missing, and an extra file named after no format is reported too.
- Keep `src/contracts/index.ts` unchanged unless a type the tests need is exported from a module the door already re-exports. Every export of a non-door module must be used by production code or live under `testing/`. Run `pnpm knip` in both modes. Do not touch `knip.json`, `.oxfmtrc.json` or any protected path. Run `phax brief <path>` before editing a path outside this phase's planned files.

### Planned files to create

- `src/contracts/testing/jsonSchemaFiles.ts`
- `src/contracts/testing/writeJsonSchemas.ts`
- `src/contracts/jsonSchemas.test.ts`

### Planned files to edit

- `src/contracts/formats.ts`
- `package.json`

### Optional files that may be edited

- `src/contracts/format.ts`
- `src/contracts/testing/fixtureFormats.ts`
- `src/contracts/formats.test.ts`
- `src/contracts/index.ts`

### Boundary contracts

Editor or validator → `json/`: a consumer fetches `https://unpkg.com/holdline@<stamp>/json/<format>.schema.json`, which `npm-release` publishes from `json/`. The file must be the JSON Schema of the format's current shape, with `$id` set to that URL. Tooling → contracts: the generator script and the freshness test in `src/contracts/testing/` read each format's JSON Schema from the registry's `jsonSchemas` member, which the `contracts` scope derives with `effect` alone. The file system work stays in the tests scope.

### Test strategy

- every format of a registry gets a JSON Schema file that exists, parses and equals its derivation, with $id the stamp URL of a written format and description naming a read format's accepted versions — medium · example · the registry's derived schema, the stamp URL, and the format's accepts sentence · in-phase · ac-json-schema
- holdline's own json/ folder has no stale, missing or extra file — medium · example · an empty problem list for holdline's registry against the committed json/ folder · in-phase · ac-json-schema
- a format whose shape changed while its file stayed as it was fails the check, naming that format — medium · metamorphic · the files written from the original registry, checked against a registry whose one shape gained a field: exactly one problem naming that format · in-phase · ac-json-stale
- a missing file and a file named after no format are each reported with the format or file they concern — medium · example · the problem list naming the deleted format and the extra file · in-phase · ac-json-stale
- reformatting a schema file without changing its JSON keeps it fresh — medium · metamorphic · an empty problem list after re-serialising a written file with other whitespace · in-phase

### Implementation order

1. Read phax's build/jsonSchemas.ts and Effect's JSON Schema derivation.
2. The jsonSchemas member of defineFormats, with $id, title, $schema and $comment properties, and the read-format description.
3. src/contracts/testing/jsonSchemaFiles.ts (write and compare).
4. src/contracts/jsonSchemas.test.ts on the fixture registry, then on holdline's.
5. The writeJsonSchemas.ts script and the gen:json-schemas package script, then Knip in both modes.

### Excluded scope

- Running pnpm gen:json-schemas or committing any file under json/: holdline has no format yet.
- The history lock (phase-03) and the door's fresh-process test (phase-04).
- Publishing json/ (npm-release).
- Any edit to a protected path (knip.json, .oxfmtrc.json, the tsconfigs, vitest.config.ts, steme files).

### Verification

In a temporary folder, the fixture registry's files round-trip with no problem, and a registry whose shape changed is reported stale by name. Holdline's registry passes against the absent `json/` folder. `package.json` has the `gen:json-schemas` script, and Knip accepts `src/contracts/testing/writeJsonSchemas.ts` in both modes.

### Expected handoff content

The handoff must cover:

- The `jsonSchemas` member's type and how it is keyed.
- The exact JSON Schema produced for one written and one read fixture format.
- The signatures of `writeJsonSchemaFiles` and `staleJsonSchemaFiles` and the problem type.
- How the first adapter regenerates `json/` (`pnpm gen:json-schemas`, which needs a grant in `phax.json`).
- Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.

### Commit subject

`feat(contracts): derive one JSON Schema per format and hold json/ fresh`

### Commit body

Each registry now derives the JSON Schema of every format's current shape. A written format's $id is its stamp URL and its schema includes the $schema and, for a baseline, $comment properties. A read format's description names the tool versions it accepts. pnpm gen:json-schemas writes holdline's schemas into json/, and a test fails, naming the format, when a file there is missing, extra or no longer equal to its derivation. The comparison is on parsed JSON, so oxfmt's formatting never makes a file stale. Proved on the fixture formats in a temporary folder.

---

## phase-03 — The history lock: released shapes cannot be edited {#phase-03-history-lock}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The phase designs the lock's check, the convention mapping a stamp to its frozen module, and the comparison of a current shape with its snapshot. No code in the repository shows any of these yet, which is more than the default effort covers.

The maintainer sees in `history.lock.json`, for each format, the digest of every released shape. `pnpm test` fails, naming the format and the stamp, when a locked shape is edited or a frozen shape is missing from the lock. The lock records no stamp until the first release, so shapes still change in place at 0.1.0.

### Detailed instructions

- Read phax's lock and its build checks: `git show refs/sources/phax:packages/schemas/history.lock.json`, `build/snapshots.ts`, `build/equivalence.ts`, `build/strictCheck.ts`, `releases.json`. Adapt their design to the decision on q-digest. The instructions below follow the recommended option, `source`. If the operator chose `json-schema`, digest the canonical derived JSON Schema of each shape (current and frozen) from the registry's `jsonSchemas` and frozen shapes instead, read no source file, and drop the snapshot-equivalence step.
- Create `history.lock.json` at the repository root as `{ "formats": {} }`, the lock before the first release, with no stamp recorded. The format is `{ formats: { <format>: { <stamp>: "sha256-<base64>" } } }`, as spec §6 shows. `npm-release` records the 0.1.0 entries. This phase records none.
- `src/contracts/testing/history.ts` (tests scope: `node:crypto`, `node:fs`, `node:path`, `node:url`):

  - Decode the lock with Effect Schema (no cast).
  - `digestOf(source)` returns `sha256-<base64>` of the module's text.
  - `checkHistory({ registry, lock, sourceOf })` returns failures, each naming its format and stamp. `sourceOf(format, stamp)` returns the source text of the module that holds that frozen (snapshot) shape, or nothing.

  The failures are:

  - a locked (format, stamp) whose module source no longer has its digest;
  - a locked (format, stamp) with no module, or a locked format the registry no longer has;
  - a frozen shape of the registry whose stamp the lock does not record;
  - a format whose current stamp is locked but whose current shape differs from the snapshot at that stamp (compare their derived JSON Schemas, as phax's equivalence check does).

  Define the repository convention that maps a real format's (format, stamp) to its frozen module under `src/contracts/`. Choose names that `unicorn/filename-case` (camelCase) accepts and that map back to a stamp unambiguously, so 0.1.0 and 0.10.0 never collide. Write the convention in one comment beside the function that applies it.
- `src/contracts/history.test.ts` has three parts:

  1. **Holdline's registry** with the committed `history.lock.json` and the convention's `sourceOf` reading files: no failure. While the lock records no stamp, every written format of holdline is stamped 0.1.0. Move that assertion here from `src/contracts/holdline.test.ts`, or make the one there depend on the lock, so the 0.1.0 rule holds exactly before the first release.
  2. **Fixtures (ac-lock).** Use the fixture registry, with `sourceOf` reading `src/contracts/testing/frozenRenamed.ts` and `frozenAdded.ts`. A lock that records both frozen 0.1.0 shapes with their digests passes. The same lock checked with an edited copy of one module's source (for example a field added to the text read) fails, naming that format and 0.1.0. With the edit reverted and one frozen shape removed from the lock, it fails, naming the frozen shape missing from the lock.
  3. **Fixtures (ac-lock-empty).** An empty lock with a fixture registry whose formats have no frozen shape passes, before and after a shape changes in place. A frozen shape against an empty lock fails, because a frozen shape exists only after a release.

  Failure messages name the format and the stamp, for example `fixture-renamed 0.1.0: the frozen shape differs from its locked digest`.
- Do not add `history.lock.json` or the check to `phax.json`'s protected paths: that is q-protect, the maintainer's change after the run. Do not touch any protected path. Keep Knip green in both modes: everything new is under `testing/` or a test. Run `phax brief <path>` before editing a path outside this phase's planned files.

### Planned files to create

- `history.lock.json`
- `src/contracts/testing/history.ts`
- `src/contracts/history.test.ts`

### Planned files to edit

- `src/contracts/holdline.test.ts`

### Optional files that may be edited

- `src/contracts/testing/fixtureFormats.ts`
- `src/contracts/testing/frozenRenamed.ts`
- `src/contracts/testing/frozenAdded.ts`
- `src/contracts/formats.ts`
- `src/contracts/format.ts`

### Boundary contracts

Maintainer and release → lock: `npm-release` records each format's 0.1.0 digest in `history.lock.json`. From then on, a change to a format adds a new stamp and freezes the old shape into its module, by the convention this phase defines. Tests → contracts: the check reads the registry's formats, frozen stamps and derived JSON Schemas, and reads modules' source through a `sourceOf` the test supplies. The `contracts` scope stays free of any file access.

### Test strategy

- an edited locked shape fails naming its format and stamp, and with the edit reverted a frozen shape missing from the lock fails naming it — medium · example · the failure list naming fixture format and 0.1.0 in each case, against an empty list for the matching lock · in-phase · ac-lock
- the digest of a frozen module changes with any change to its source and not otherwise — small · metamorphic · digestOf of the same text twice is equal, and of the text with one character changed is different · in-phase · ac-lock
- with no stamp in the lock, a format whose shape changed in place at 0.1.0 passes the check — small · example · an empty failure list before and after the shape change · in-phase · ac-lock-empty
- holdline's registry passes against the committed history.lock.json, and while it records no stamp every written format of holdline is stamped 0.1.0 — medium · example · an empty failure list and the stamp 0.1.0 on each written format · in-phase · ac-stamp-url-grammar
- a lock that is not of the lock's shape is refused with a typed failure, never a crash — small · example · the decoder's refusal naming the path that does not match · in-phase

### Implementation order

1. Read phax's lock, snapshots and equivalence checks.
2. history.lock.json with no stamp.
3. src/contracts/testing/history.ts: lock decoder, digest, the frozen-module convention, checkHistory.
4. src/contracts/history.test.ts on the fixtures, then on holdline's registry; move or condition the 0.1.0 assertion of holdline.test.ts.

### Excluded scope

- Recording any digest in history.lock.json (npm-release).
- Protecting history.lock.json or its check (q-protect, the maintainer's change after the run).
- JSON Schemas (phase-02) and the door's fresh-process test (phase-04).
- Any edit to a protected path.

### Verification

The fixture checks fail on an edited source and on a frozen shape missing from the lock, each naming the format and the stamp, and pass on the matching lock. Holdline's registry passes against the committed `{ "formats": {} }`. The 0.1.0 rule depends on the lock recording no stamp.

### Expected handoff content

The handoff must cover:

- The lock's format and digest encoding.
- The convention mapping (format, stamp) to a frozen module, with one example path.
- How the current shape at a locked stamp is compared with its snapshot.
- The exact steps a format change after the first release takes: freeze the old shape into its module, add the upgrade, bump the stamp, and leave the lock alone except at a release.
- Which option of q-digest the phase applied.
- Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.

### Commit subject

`feat(contracts): lock released shapes in history.lock.json`

### Commit body

Add history.lock.json, which records no stamp before the first release, and a check under pnpm test. The check fails, naming the format and the stamp, when a locked shape's source no longer has its digest, when a locked shape is gone, when a frozen shape is missing from the lock, or when the current shape at a locked stamp differs from its snapshot. Formats still change in place at 0.1.0 while the lock is empty, and holdline's written formats are held to that stamp until then. Proved on the fixture formats' frozen modules.

---

## phase-04 — The door proved in a fresh Node process, and the formats page {#phase-04-door-and-docs}

**Recommended model:** claude-sonnet-5-5
**Recommended effort:** high
**Assignment reason:** The test builds an observation no code in the repository shows yet: a compile into a temporary package, a self-referencing import in a child process, and a resolve hook passed as a data URL. Getting it right without loosening any guardrail needs more than the default effort.

A dependent tool's `import { parseDocument } from "holdline/schemas"` works in a fresh Node process and loads only `effect` and the contracts. A tool author or a user can read in `docs/formats.md` what a baseline's `$schema` promises across upgrades.

### Detailed instructions

- These instructions follow the recommended option of q-door-resolve, `build-in-test`. If the operator chose `source-condition`, add the `holdline-source` condition to `package.json`'s `./schemas` export and run the child as `node --conditions=holdline-source --import tsx` from the repository root, filtering tsx's own modules from the list. If the operator chose `path-import`, import `src/contracts/index.ts` by path through tsx and assert the `exports` mapping separately.
- Write `src/contracts/door.test.ts` (tests scope: `node:child_process`, `node:fs`, `node:os`, `node:path`, `node:url`). In one `beforeAll`:

  1. Make a temporary folder.
  2. Run the repository's TypeScript compiler on `tsconfig.build.json` with `--outDir <tmp>/dist` (`node_modules/.bin/tsc`, spawned with an argument array and no shell).
  3. Write `<tmp>/package.json` with the repository `package.json`'s `name`, `type` and `exports`, read and decoded, never cast.
  4. Symlink `<tmp>/node_modules` to the repository's `node_modules`.

  Remove the folder in `afterAll`. Pass no per-test timeout. If the default hook timeout is too short for the build, report it in the handoff rather than editing `vitest.config.ts`.
- Run a fresh `node` in `<tmp>` with `--import` set to a `data:text/javascript,…` module. That module calls `registerHooks` from `node:module` with a synchronous `resolve` hook that records every resolved URL, and prints them as JSON on exit. Use `--input-type=module -e` to `import('holdline/schemas')`, then print whether `parseDocument` is a function. Keep the hook's source as a string in the test, so the test file itself never imports `node:module`.
- Assert four things. The import succeeds by self-reference, resolved by `exports` to `<tmp>/dist/contracts/index.js`. `parseDocument` is a function. Every resolved `file:` URL inside `<tmp>/dist` is under `<tmp>/dist/contracts/`, so none is under `cli/`, `commands/` or `adapters/`. Every resolved URL inside a `node_modules` folder belongs to the package `effect`. List the offending URLs in the failure message. Also call the imported `parseDocument` on `{oops` and assert that it returns the `not-json` failure, to prove the compiled door works and not only loads.
- Write `docs/formats.md` (spec §11) for the author of a tool that reads holdline's files and for a user who wants to know what a baseline's `$schema` promises. Cover:

  - the stamp URL and what its X.Y.Z means: the release at which the shape took its form, not the release that wrote the file;
  - that the formats are changed in place until the first release, then frozen and locked;
  - that an older file is read forever (upgraded in memory, with missing facts marked unknown), and that a file from a newer release is refused, asking to upgrade holdline;
  - the six failure kinds;
  - that the tools' reports are read against a schema and never stamped;
  - the JSON Schemas under `json/` at the stamp URL;
  - the spec's §11 example with `parseDocument`.

  Say that holdline's formats are added by its adapters and the list is empty until then. Say nothing about the boundaries checker (the boundaries brief keeps it out of the docs). Write it in the style of the existing docs, with no generated content.
- Change no code under `src/contracts/` unless the door test reveals a real defect, and if it does, report it in the handoff. Do not touch any protected path. Run `phax brief <path>` before editing a path outside this phase's planned files.

### Planned files to create

- `src/contracts/door.test.ts`
- `docs/formats.md`

### Planned files to edit

- (none)

### Optional files that may be edited

- `package.json`
- `src/contracts/index.ts`

### Boundary contracts

A dependent package → the door: a fresh Node process needs `holdline/schemas` to resolve through `package.json`'s `exports` to the compiled `contracts/index.js`, and to expose `parseDocument` while loading nothing but the contracts and `effect`. The test is the consumer and runs the compiled JavaScript that `npm-release` will publish.

### Test strategy

- a fresh Node process imports holdline/schemas by name, gets parseDocument, and loads no module of the command line, the command library or the adapters and no package but effect — medium · smoke · the resolved-URL list recorded by the resolve hook: every repository module under dist/contracts, every package module under effect · in-phase · ac-door
- the compiled door parses as the source does — medium · smoke · parseDocument on {oops returning the not-json failure in the child process · in-phase · ac-door

### Implementation order

1. The temporary build and package folder in beforeAll.
2. The child process with the data: URL resolve hook and the self-referencing import.
3. The assertions on the loaded modules and on parseDocument.
4. docs/formats.md.

### Excluded scope

- Publishing, the release workflow, removing private from package.json, the README (npm-release).
- Adding holdline's real formats to the door (the adapters).
- Any edit to a protected path, vitest.config.ts's timeouts included.

### Verification

The child process prints the resolved URLs, and the test proves from them that the door loads only `dist/contracts/` and `effect`. Breaking the boundary deliberately in a scratch run (for example a temporary import of `src/cli/usage.ts` from the door, reverted before commit) makes the test fail and list that module. `docs/formats.md` holds the §11 example.

### Expected handoff content

The handoff must cover:

- How long the `beforeAll` build takes.
- The exact hook source passed to the child process.
- Which option of q-door-resolve was applied, and any change to `package.json` it needed.
- The list of modules the door loads today.
- Every file created or edited beyond the planned lists, and every change to code the phase did not plan to touch, each with its reason.

### Commit subject

`test(contracts): prove holdline/schemas loads only effect in a fresh process`

### Commit body

The test compiles src/ into a temporary folder, imports holdline/schemas there by self-reference through package.json's exports, and records every resolved module with a synchronous resolve hook. It asserts that the door exposes parseDocument, parses as the source does, and loads only the contracts and effect: nothing of the command line, the command library or the adapters. Add docs/formats.md for readers of holdline's files: the stamp URL, read-forever upgrades, the six failure kinds and the JSON Schemas.
