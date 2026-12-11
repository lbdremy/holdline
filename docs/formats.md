# holdline's formats

For the author of a tool that reads holdline's files (a dashboard of the debt left, a review bot), and for anyone who
wants to know what a baseline's `$schema` promises across upgrades.

holdline's formats are added by its adapters, and come today from Oxlint's commands,
TypeScript's (`holdline tsconfig`), holdline's Knip reporter and Knip's commands (`holdline knip`):

| Format              | Kind    | Stamp or versions accepted | What it is                                                                 |
| ------------------- | ------- | -------------------------- | -------------------------------------------------------------------------- |
| `oxlint-baseline`   | written | 0.1.0                      | `oxlint-baseline.json`, the Oxlint exceptions a project accepts: a baseline, with its `$comment` |
| `check-answer`      | written | 0.1.0                      | What `holdline oxlint` answers under `--json`, a refusal included          |
| `tsconfig-baseline` | written | 0.1.0                      | `tsconfig-baseline.json`, the compiler options a project keeps looser than the strictest: a baseline, with its `$comment` |
| `tsconfig-answer`   | written | 0.1.0                      | What `holdline tsconfig` answers under `--json`, a refusal included        |
| `knip-report`       | written | 0.1.0                      | What holdline's Knip reporter prints (`knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter`), read by `holdline knip`: each finding by file, issue type and name, the reported types, the configuration hints, whether the run gave them and whether a configuration file failed to load |
| `knip-baseline`     | written | 0.1.0                      | `knip-baseline.json`, the dead code Knip finds that a project accepts, by file, issue type and name: a baseline, with its `$comment` |
| `knip-answer`       | written | 0.1.0                      | What `holdline knip` answers under `--json`, a refusal included            |
| `oxlint-report`     | read    | Oxlint 1.93.0 to 1.96.0    | Oxlint's JSON report (`oxlint -f json`), piped into `holdline oxlint`       |
| `tsconfig-resolved` | read    | tsc 7.0.2                  | What `tsc --showConfig -p <config>` prints, piped into `holdline tsconfig`  |

Each format's JSON Schema is reachable by import path as `@lbdremy/holdline/json/<format>.schema.json`.

## Reading a file

`@lbdremy/holdline/schemas` is the library door of the `holdline` package. It reads holdline's files with the parse functions
and verdicts the command line uses, and loads `effect` and nothing of the command line.

```ts
import { readFile } from "node:fs/promises";
import { parseDocument } from "@lbdremy/holdline/schemas";

const read = parseDocument(await readFile("oxlint-baseline.json", "utf8"));
if (!read.ok && read.failure.kind === "newer-release") console.error(read.failure.message);
```

- `parseDocument(text)` reads any file holdline writes: it names the format from the file's `$schema`.
- `parse["<format>"](text)` reads one format, whether holdline writes it or a tool does.
- `formats` lists the formats: each one's name, with its current stamp and stamp URL, or the tool versions it accepts.

A parse function never throws: whatever the text, it answers with a value.

A file read successfully gives:

```ts
{ ok: true, format: "oxlint-baseline", stamp: "0.1.0", upgradedFrom: null, value: { /* … */ } }
```

`stamp` is the stamp of the shape `value` is in, always the format's current one. `upgradedFrom` is the older stamp the
file carries when it was upgraded on read, and `null` otherwise.

## The stamp

Every file holdline writes, a baseline or a command's answer, starts with a `$schema`:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json"
}
```

It is the stamp URL, `https://unpkg.com/@lbdremy/holdline@<X.Y.Z>/json/<format>.schema.json`:

- `<format>` is the format's name.
- `<X.Y.Z>`, the stamp, is the holdline release at which the format's shape took that form. It is not the release that
  wrote the file: a format keeps its stamp across the releases that do not change it, so a holdline 0.4.0 may write a
  file stamped 0.1.0. A stamp has no pre-release suffix.

A baseline also carries a `$comment` as its second key, saying what the file is. Any `$comment` text is accepted on
read.

## Across upgrades

**0.1.0 was the first release**, and its shapes are locked. Before it, the formats were changed in place: nothing is
promised about a file written by an unreleased holdline.

**From the first release on**, a released shape is frozen, and its digest is locked in the repository's
`history.lock.json`, so that the checks fail if it is edited. A change to a format is a new shape under a new stamp.

- **A released shape is kept by its source.** The shape of each stamp lives in a module of its own, which exports it,
  and the lock records the digest of that module's text. The format reads the module's export itself, at its current
  stamp as at an older one, so what a stamp's files are checked against is exactly what was released, including the
  checks a JSON Schema cannot show. A copy of the shape, even field for field, fails the checks.
- **The upgrade lives beside the shape it reads into.** The function that reads a file of one stamp into the next
  stamp's shape is written in that next stamp's module, and the format takes it from there. When that stamp is
  released, the lock pins the upgrade with the shape, so a later release reads an older file exactly as the one that
  introduced the change did.

- **An older file is read forever.** Every later holdline reads it, upgraded in memory to the current shape. Reading
  does not rewrite the file.
- **A missing fact is unknown, never defaulted.** Where the current shape has a value the older shape did not carry,
  the upgraded value holds `unknownFact`. Test for it with `isUnknownFact`; no JSON document can contain it. It is a
  symbol, so `JSON.stringify` leaves it out: handle it before you serialize an upgraded value.
- **A file from a newer release is refused**, with the kind `newer-release` and a message that asks to upgrade
  holdline. It is never read in part. "Newer" compares the file's stamp with the format's current stamp, not with the
  version of holdline you installed.

### Changing a format

For a contributor to holdline. A change to a format takes the opened version's stamp, the version `package.json` names.
With `oxlint-baseline` at 0.1.0 and 0.2.0 opened:

1. Write the new shape in `src/contracts/frozen/oxlint-baseline/v0.2.0.ts`, with the `upgrade` that reads a 0.1.0 value
   into it.
2. In the format's definition, `src/contracts/oxlintBaseline.ts`, set the stamp to 0.2.0, take the shape from that
   module, and list the 0.1.0 shape as frozen, with that `upgrade`.
3. Run `pnpm gen:json-schemas`.

The released module, `v0.1.0.ts`, is never edited. When the current shape at 0.1.0 is not the one that module exports,
the history check names the stamp to take, the module to write and the upgrade it must export:

```
oxlint-baseline 0.1.0: the current shape must be the one its frozen module exports; a change takes the opened version's stamp, 0.2.0, in src/contracts/frozen/oxlint-baseline/v0.2.0.ts, which exports the upgrade from 0.1.0.
```

Until a release locks it, the 0.2.0 module may still change. No format changes in a patch cycle: when a patch is
opened, the history check names the minor to open instead, with `pnpm release:open <X.Y.Z>`.

## When a file cannot be read

The answer is `{ ok: false, failure }`. `failure.kind` is one of six, the same in every release, and `failure.message`
says what is wrong. The list of kinds is exported as `failureKinds`.

| `kind`           | What happened                                                                 | Also in `failure`            |
| ---------------- | ----------------------------------------------------------------------------- | ---------------------------- |
| `not-json`       | The text is not JSON.                                                         |                              |
| `unstamped`      | A file holdline writes has no `$schema`.                                      | `found` (`null`)             |
| `unknown-format` | The `$schema` is not the stamp URL of a format read there.                    | `found`                      |
| `unknown-stamp`  | The stamp is not newer than the current one, and no shape of the format has it. | `format`, `stamp`            |
| `newer-release`  | A later holdline wrote the shape. Upgrade holdline.                           | `format`, `stamp`, `current` |
| `invalid`        | The document does not match the shape its format and stamp name.              | `path`, `expected`           |

`path` names the first field that does not match, such as `entries[1].file`, and is empty for the document itself.
A file holdline writes may not carry a key its shape does not name.

`parse["<format>"]` answers `unknown-format` when it is given a file of another format; its message names the format it
expected and the `$schema` it found.

## What `check --base` adds to the answers

`holdline <tool> check --base <ref>` compares the baseline with the one committed at `<ref>`
([against the base](against-the-base.md)). The three answers gain keys, changed in place at 0.1.0, before the first
release; each is absent when it has no value, and every refused answer omits them:

| Key            | In                                       | What it holds                                                                                 |
| -------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| `base`         | all three answers                        | `{ ref, commit }`: the ref given, and the full commit it names                                |
| `grown`        | all three answers                        | Every entry that grew since the base, one item per way it grew                                |
| `grownConfigs` | `tsconfig-answer`                        | The configurations the baseline lists and the base does not                                   |
| `renamedFrom`  | the `grown` items of `check-answer` and `knip-answer` | The file's old path, when git saw it renamed since the base                       |
| `noBase`       | all three answers                        | Why a `check` compared with no base: `not-a-repository` or `git-not-found`; then no `base` or `grown` |

- `check-answer`: each `grown` item is `{ file, rule, kind, growth, base, count }`, with `growth` one of `new-entry`,
  `higher-count` or `debt-relabelled`, `base` the count at the base (0 for a new entry) and `count` the baseline's.
- `knip-answer`: each item is `{ file, type, name, growth }`, with `growth` one of `new-entry` or `debt-relabelled`.
- `tsconfig-answer`: each item is `{ config, option, growth }`, with `growth` one of `new-entry` or
  `debt-relabelled`, and `grownConfigs` lists the configurations newly listed.

An entry that grew in two ways is listed once per way. Growth makes `ok` false, with exit 1.

`noBase` is set only where git does not answer (the folder is in no work tree, or git does not run) and the call
named no `--base`. A `--base` given there, and every `prune` there, is refused with the reason `no-git`, which all
three answers list beside `base-unresolved`.

## The tools' reports

holdline also reads the JSON reports of the tools it holds. It does not own them, so they are never stamped: no
`$schema` is required or read. Each report has one schema, which names the tool versions it accepts, and only the
fields holdline reads: other fields are ignored.

Read one with its format's `parse` function, not with `parseDocument`. A field that a tool release moves or renames
gives `invalid`, naming its path, rather than a report with no findings.

## JSON Schemas

The package ships one JSON Schema (draft-07) per format, derived from the format's current shape, as
`json/<format>.schema.json`:

- For a file holdline writes, its `$id` is the stamp URL, which unpkg serves from the published package. An editor
  that follows `$schema` checks the file with no setup.
- For a tool's report, it has no `$id`, and its `description` names the tool versions accepted.

A key a file may leave out is absent when it has no value, never `null`: the schema does not require it, and both the
schema and the parse functions refuse `null` in its place. holdline declares such a key with `Schema.optionalKey`. A
written format whose shape lets a key hold `undefined`, as `Schema.optional` does, is refused when it is defined: JSON
has no `undefined`, and the derived schema would accept the `null` the parse function refuses.

A schema states the shape of a document. The parse functions are the verdict: use them when you can run JavaScript.
