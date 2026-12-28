# holdline's formats

This page is for the author of a tool that reads holdline's files, such as a dashboard of the debt that is left or a
review bot. It is also for anyone who wants to know what a baseline's `$schema` promises across upgrades.

Each of holdline's adapters adds its own formats. Today the formats come from the Oxlint commands, from the TypeScript
commands under `holdline tsconfig`, from holdline's Knip reporter, and from the Knip commands under `holdline knip`. A
written format is one that holdline writes, and its stamp is described under [The stamp](#the-stamp). A read format is a
report from another tool, and holdline accepts it from a range of that tool's versions. The table lists every format.

| Format              | Kind    | Stamp or versions accepted | What it is                                                                 |
| ------------------- | ------- | -------------------------- | -------------------------------------------------------------------------- |
| `oxlint-baseline`   | written | 0.1.0                      | The baseline `oxlint-baseline.json`, which lists the Oxlint exceptions that a project accepts and carries a `$comment` |
| `check-answer`      | written | 0.2.0                      | What `holdline oxlint` answers under `--json`, including a refusal          |
| `tsconfig-baseline` | written | 0.3.0                      | The baseline of one TypeScript configuration, such as `tsconfig-baseline.json` or `tsconfig.test-baseline.json`, which lists the compiler options that it keeps looser than the strictest and carries a `$comment` |
| `tsconfig-answer`   | written | 0.3.0                      | What `holdline tsconfig` answers under `--json`, including a refusal        |
| `knip-report`       | written | 0.1.0                      | The output of holdline's Knip reporter, which `knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter` prints and `holdline knip` reads. It holds each finding by file, issue type and name, the reported types, the configuration hints and whether the run gave them, and whether a configuration file failed to load |
| `knip-baseline`     | written | 0.1.0                      | The baseline `knip-baseline.json`, which lists the dead code that Knip finds and a project accepts, by file, issue type and name, and carries a `$comment` |
| `knip-answer`       | written | 0.2.0                      | What `holdline knip` answers under `--json`, including a refusal            |
| `oxlint-report`     | read    | Oxlint 1.93.0 to 1.96.0    | The JSON report that `oxlint -f json` prints, piped into `holdline oxlint`  |
| `tsconfig-resolved` | read    | tsc 7.0.2                  | What `tsc --showConfig -p <config>` prints, piped into `holdline tsconfig`  |

You can import each format's JSON Schema by the path `@lbdremy/holdline/json/<format>.schema.json`.

## Reading a file

`@lbdremy/holdline/schemas` is the library entry point of the `holdline` package. It reads holdline's files with the
same parse functions and verdicts that the command line uses. It loads `effect`, but none of the command line's code.

```ts
import { readFile } from "node:fs/promises";
import { parseDocument } from "@lbdremy/holdline/schemas";

const read = parseDocument(await readFile("oxlint-baseline.json", "utf8"));
if (!read.ok && read.failure.kind === "newer-release") console.error(read.failure.message);
```

- `parseDocument(text)` reads any file that holdline writes, and it tells the format from the file's `$schema`.
- `parse["<format>"](text)` reads one format, whether holdline writes it or a tool does.
- `formats` lists the formats. For each format it gives the name, together with either the current stamp and stamp URL
  or the tool versions that the format accepts.

A parse function never throws. Whatever the text, it answers with a value.

When a file is read successfully, the answer looks like this:

```ts
{ ok: true, format: "oxlint-baseline", stamp: "0.1.0", upgradedFrom: null, value: { /* … */ } }
```

`stamp` is the stamp of the shape that `value` is in, which is always the format's current stamp. When the file was
upgraded on read, `upgradedFrom` is the older stamp that the file carries, and otherwise it is `null`.

## `tsconfig-baseline` 0.3.0

One file holds one configuration, named under `config`, and one entry per option:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.3.0/json/tsconfig-baseline.schema.json",
  "$comment": "Written by holdline: …",
  "config": "tsconfig.test.json",
  "entries": [{ "option": "skipLibCheck", "reason": "debt" }]
}
```

The 0.1.0 shape held every configuration in one file, as `configs` and entries that each named their `config`. It is
still read:

- A 0.1.0 file that lists only `tsconfig.json`, with every entry naming it, is upgraded to that configuration's value.
- Any other 0.1.0 file is returned whole. So the value of an upgraded `tsconfig-baseline` is one of the two shapes, and
  a reader of `@lbdremy/holdline/schemas` narrows on `config` or `configs`. The commands refuse such a file, and
  [`npx @lbdremy/holdline@0.3.0 tsconfig split`](tsconfig.md#upgrading-from-020) rewrites it.

## The stamp

Every file that holdline writes, whether it is a baseline or a command's answer, starts with a `$schema` key:

```json
{
  "$schema": "https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json"
}
```

Its value is the stamp URL, which has the form `https://unpkg.com/@lbdremy/holdline@<X.Y.Z>/json/<format>.schema.json`.

- `<format>` is the format's name.
- `<X.Y.Z>` is the stamp. It is the holdline release at which the format's shape took that form, and not the release
  that wrote the file. A format keeps its stamp across the releases that do not change it, so holdline 0.4.0 may write a
  file stamped 0.1.0. A stamp has no pre-release suffix.

A baseline also carries a `$comment` as its second key, which says what the file is. On read, any `$comment` text is
accepted.

## Across upgrades

**0.1.0 was the first release**, and its shapes are locked. Before that release, the formats were changed in place, so
nothing is promised about a file that an unreleased holdline wrote.

**From the first release on**, a released shape is frozen. Its digest is locked in the repository's `history.lock.json`,
so the checks fail if the shape is edited. Any change to a format becomes a new shape under a new stamp.

- **A released shape is kept by its source.** The shape of each stamp lives in its own module, which exports it, and the
  lock records the digest of that module's text. The format reads the shape from the module's export itself, both at its
  current stamp and at an older one. So the shape that a stamp's files are checked against is exactly the one that was
  released, including the checks that a JSON Schema cannot show. A copy of the shape fails the checks, even when it
  matches field for field.
- **The upgrade lives beside the shape it reads into.** An upgrade is the function that reads a file of one stamp into
  the next stamp's shape. It is written in the next stamp's module, and the format takes it from there. When that stamp
  is released, the lock pins the upgrade together with the shape. A later release then reads an older file exactly as
  the release that introduced the change did.

- **An older file is read forever.** Every later holdline reads it and upgrades it in memory to the current shape.
  Reading does not rewrite the file.
- **A missing fact is unknown, never defaulted.** When the current shape has a value that the older shape did not carry,
  the upgraded value holds `unknownFact` in its place. You can test for it with `isUnknownFact`, and no JSON document
  can contain it. Because `unknownFact` is a symbol, `JSON.stringify` leaves it out, so handle it before you serialize
  an upgraded value.
- **A file from a newer release is refused.** The failure has the kind `newer-release` and a message that asks you to
  upgrade holdline. The file is never read in part. Here "newer" compares the file's stamp with the format's current
  stamp, not with the version of holdline that you installed.

### Changing a format

This section is for contributors to holdline. A change to a format takes the stamp of the opened version, which is the
version that `package.json` names. For example, when `oxlint-baseline` is at 0.1.0 and 0.2.0 is opened, the steps are
these:

1. Write the new shape in `src/contracts/frozen/oxlint-baseline/v0.2.0.ts`, together with the `upgrade` function that
   reads a 0.1.0 value into it.
2. Edit the format's definition in `src/contracts/oxlintBaseline.ts`. Set the stamp to 0.2.0, take the shape from the
   new module, and list the 0.1.0 shape as frozen with that `upgrade`.
3. Run `pnpm gen:json-schemas`.

The released module `v0.1.0.ts` is never edited. If the current shape at 0.1.0 is not the one that this module exports,
the history check names the stamp to take, the module to write and the upgrade that the module must export:

```
oxlint-baseline 0.1.0: the current shape must be the one its frozen module exports; a change takes the opened version's stamp, 0.2.0, in src/contracts/frozen/oxlint-baseline/v0.2.0.ts, which exports the upgrade from 0.1.0.
```

The 0.2.0 module may still change until a release locks it. No format changes in a patch cycle, so when a patch is
opened, the history check names the minor version to open instead, with `pnpm release:open <X.Y.Z>`.

## When a file cannot be read

When a file cannot be read, the answer is `{ ok: false, failure }`. `failure.kind` is one of six kinds, which are the
same in every release, and `failure.message` says what is wrong. The list of kinds is exported as `failureKinds`.

| `kind`           | What happened                                                                 | Also in `failure`            |
| ---------------- | ----------------------------------------------------------------------------- | ---------------------------- |
| `not-json`       | The text is not JSON.                                                         |                              |
| `unstamped`      | A file that holdline writes has no `$schema`.                                 | `found`, which is `null`     |
| `unknown-format` | The `$schema` is not the stamp URL of a format that the parse function reads. | `found`                      |
| `unknown-stamp`  | The stamp is not newer than the current one, but no shape of the format has it. | `format`, `stamp`          |
| `newer-release`  | A later holdline wrote the shape, so holdline must be upgraded.               | `format`, `stamp`, `current` |
| `invalid`        | The document does not match the shape that its format and stamp name.         | `path`, `expected`           |

`path` names the first field that does not match, such as `entries[1].file`. It is empty when the document itself does
not match. A file that holdline writes may not carry a key that its shape does not name.

When `parse["<format>"]` is given a file of another format, it answers `unknown-format`. Its message names the format
that it expected and the `$schema` that it found.

## What `check --base` adds to the answers

`holdline <tool> check --base <ref>` compares the baseline with the one committed at `<ref>`, as [against the
base](against-the-base.md) describes. For this comparison, the three answers gain the keys below. These keys were
changed in place at 0.1.0, before the first release. Each key is absent when it has no value, and every refused answer
omits them all.

| Key            | In                                       | What it holds                                                                                 |
| -------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| `base`         | all three answers                        | `{ ref, commit }`, which holds the ref that was given and the full commit that it names        |
| `grown`        | all three answers                        | Every entry that grew since the base, with one item for each way it grew                      |
| `grownConfigs` | `tsconfig-answer`                        | The named configuration, when the base does not hold its baseline file                        |
| `renamedFrom`  | the `grown` items of `check-answer` and `knip-answer` | The file's old path, when git saw that the file was renamed since the base       |
| `noBase`       | all three answers                        | Why a `check` compared with no base, either `not-a-repository` or `git-not-found`. When it is set, the answer has no `base` or `grown` |

- In `check-answer`, each `grown` item is `{ file, rule, kind, growth, base, count }`. `growth` is one of `new-entry`,
  `higher-count` or `debt-relabelled`. `base` is the count at the base, which is 0 for a new entry, and `count` is the
  baseline's count.
- In `knip-answer`, each item is `{ file, type, name, growth }`, and `growth` is one of `new-entry` or
  `debt-relabelled`.
- In `tsconfig-answer`, each item is `{ config, option, growth }`, and `growth` is one of `new-entry` or
  `debt-relabelled`. `grown` and `grownConfigs` cover the configuration that the answer's `config` names, and no other.

An entry that grew in two ways is listed once for each way. Growth makes `ok` false, and the command exits with 1.

`noBase` is set only when git does not answer and the call named no `--base`. Git does not answer when the folder is in
no work tree or when git does not run. In that case, a `--base` is refused with the reason `no-git`, and so is every
`prune`. All three answers list `no-git` beside `base-unresolved`.

## What `raise` adds to the answers

`holdline <tool> raise` raises the baseline committed at `HEAD` to what the code has
([Raising a baseline](against-the-base.md#raising-a-baseline)). It moves the three answers, `check-answer`,
`knip-answer` and `tsconfig-answer`, to 0.2.0. Their 0.1.0 shapes are frozen, and a 0.1.0 answer is upgraded
unchanged. `raise` changed no baseline format.

`tsconfig-answer` is now at 0.3.0, which adds the refusal reason `legacy-baseline`: a `tsconfig-baseline.json` that
holds configurations other than `tsconfig.json` alone, as holdline 0.2.0 wrote it. A 0.2.0 answer is upgraded
unchanged.

At 0.2.0, `command` may be `raise`, and each answer's closed list of refusal reasons gains `baseline-modified`: the
working copy's baseline differs from `HEAD`'s. A `raise` that was not refused sets `raised`:

| Key of `raised` | In                | What it holds                                                                    |
| --------------- | ----------------- | -------------------------------------------------------------------------------- |
| `from`          | all three answers | `{ ref, commit }`: `HEAD`, and the full commit it names                          |
| `reason`        | all three answers | The `--reason` text, or `debt`                                                   |
| `added`         | all three answers | The entries added, each with its reason                                          |
| `raised`        | `check-answer`    | The entries whose count went up                                                  |
| `gone`          | all three answers | The entries of `HEAD`'s baseline the code no longer has, kept in the file        |

Each row of `added`, `raised` and `gone`:

| Answer            | Fields                                  | Notes                                                                           |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| `check-answer`    | `{ file, rule, kind, baseline, found }` | `baseline` is the count at `HEAD` (0 when added), `found` the count in the code; an `added` row also has `reason`: the `--reason` text, `debt`, or its directives' own |
| `knip-answer`     | `{ file, type, name, reason }`          |                                                                                 |
| `tsconfig-answer` | `{ option, reason }`                    | Of the configuration the answer's `config` names                                |

## The tools' reports

holdline also reads the JSON reports of the tools that it holds. Because holdline does not own these reports, they are
never stamped, so no `$schema` is required or read. Each report has one schema, which names the tool versions that it
accepts. The schema covers only the fields that holdline reads, and other fields are ignored.

Read a report with its format's `parse` function, not with `parseDocument`. When a tool release moves or renames a
field, the answer is `invalid` and names the field's path, rather than a report with no findings.

## JSON Schemas

The package ships one JSON Schema per format, in draft-07, as `json/<format>.schema.json`. Each schema is derived from
the format's current shape.

- For a file that holdline writes, the schema's `$id` is the stamp URL, which unpkg serves from the published package.
  So an editor that follows `$schema` checks the file with no setup.
- For a tool's report, the schema has no `$id`, and its `description` names the tool versions that it accepts.

When a file may leave a key out, the key is absent when it has no value, and it is never `null`. The schema does not
require such a key, and both the schema and the parse functions refuse `null` in its place. holdline declares such a key
with `Schema.optionalKey`. A written format whose shape lets a key hold `undefined`, as `Schema.optional` does, is
refused when the format is defined. That is because JSON has no `undefined`, so the derived schema would accept the
`null` that the parse function refuses.

A schema states the shape of a document, but the parse functions give the verdict. Use them when you can run JavaScript.
