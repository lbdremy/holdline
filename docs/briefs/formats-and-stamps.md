`formats-and-stamps`: every file holdline writes (each tool's baseline, the answers of its commands) names its
format and the holdline release that wrote it in `$schema`; every release stays able to read what an earlier one wrote.
The formats and their parse functions are exposed as a library, `holdline/schemas`. Taken from phax's schemas
package. The tools' reports holdline reads have a schema too, but no stamp: they are the tools' formats.

## Why

A baseline is committed in the user's repository and lives there for years, across many holdline releases. Without
a stamp, a later release cannot tell which shape it is reading, and the day a format changes, every baseline written
before is either misread or refused. phax solved this for its own files: each one says which format and which release
wrote it, an older shape is upgraded when it is read, and a file from a newer release asks to upgrade.

A baseline is also something other tools want to read: a dashboard of the debt left, a review that shows which
exceptions a change touched. They should read it with holdline's own types and verdicts, without the command line.

## What phax has (read it; do not restate it)

All links are to phax at `a5bbcf4`.

- **The package:** [`packages/schemas/README.md`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/packages/schemas/README.md),
  `@lbdremy/phax-schemas`: a parse function per format, a failure returned as a value, `parseDocument` that names a
  file's format from its `$schema`, the old shapes upgraded in memory (a fact they did not carry marked unknown), one
  JSON Schema per format under `json/`.
- **The frozen history:** each format's old shapes kept as modules whose digest is locked in
  [`history.lock.json`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/packages/schemas/history.lock.json).
- **The document parser:** [`packages/schemas/src/document.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/packages/schemas/src/document.ts).
- **The promise:** phax's brief [`format-stability-promise`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/briefs/format-stability-promise.md).

## Settled (do not reopen)

1. **Stamped:** what holdline writes. `$schema` names the format and the release:
   `https://unpkg.com/holdline@<X.Y.Z>/json/<format>.schema.json`, so no site has to serve them.
2. **Changed in place until the first release.** That release stamps every format; from then on a format is stamped
   at the release that changes it, its older shape frozen and its digest locked.
3. **Read forever:** a file of an older shape is upgraded when read; a file stamped by a newer release fails and asks
   to upgrade holdline.
4. **One package, one door for the library:** `holdline/schemas` loads `effect` and nothing of the command line
   (the `boundaries` brief holds it).
5. **The tools' reports are not stamped.** Each has a schema in holdline that says which tool versions it accepts;
   when a tool changes its report, the check fails on the field that moved.

## The formats (to settle in each adapter's brief)

- `oxlint-baseline`, `knip-baseline`: the baseline files.
- `check-answer`: what `check`, `prune` and `init` answer on stdout.
- `oxlint-report`, `knip-report`: the tools' reports, read, never written.

## Open questions

- **The file names in the user's repository:** `oxlint-baseline.json` and `knip-baseline.json`, or under a folder.
- **A `$comment`** in each baseline, as phax writes, that tells a reader what the file is and who may change it.
- **The first release's number:** 0.1.0 for every format.

## Out of scope

- The adapters' own fields (`oxlint-baseline`, `knip-baseline`).
- Publishing (`npm-release`).
