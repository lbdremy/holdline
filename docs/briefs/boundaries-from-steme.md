`boundaries-from-steme`: holdline's architecture takes the vocabulary of steme's TypeScript standards where it fits a
tool that reads a report and writes a file: explicit ports in the core and the one place that chooses the adapters,
a command line cut into commands, renderers and its composition, the adapters split by what they drive, the tooling
cut into configuration and build, and the public door as a library's api. The vocabulary only: no guarantee pack,
no application, no `extends`.

## Why

`boundaries` (2026-12-03) wrote holdline's scopes from scratch: `contracts`, `core` cut in modules, `adapters`,
`commands`, `cli`, `tests`, `tooling`. steme's standards for TypeScript, written for the same stack (Effect, a command
library on commander, tests beside the code), already had that skeleton and more, and they name what holdline left
implicit:

- **What the core depends on.** holdline's `core` is pure, but nothing names its ports: the `oxlint-baseline` plan
  had to improvise them ("each input is a function returning an `Effect`"). steme's `standard-core` declares them in
  the core, `core.readers` (what changes nothing outside: a file read, a git listing, a parser) and `core.writers`
  (what may change something), implemented by the adapters, and `core.composition` as the one place where the
  adapters are chosen.
- **A thin command line, checked.** steme's `standard-cli` cuts `cli` into `cli.commands` (one definition per
  command: its contracts, its exit codes, its run calling a facade), `cli.renderers` (pure views: a reduced output in,
  text out) and `cli.composition` (the program handed to the runner), with `mustBeImportedBy` duties. phax holds the
  same rule as a skill an agent should follow (`cli-view-layer`); steme checks it.
- **Adapters by what they drive.** `adapters.system` (the machine: files, processes, git, the environment) and
  `adapters.engines` (a library driven in process: `oxc-parser`).
- **The tooling.** `config` (the compiler's, the test runner's configuration, `package.json`) and `build`, where
  holdline has one `tooling` scope.
- **A public door.** steme's `standard-library` has `api` (the entry files `package.json` exports) over `internal`:
  the shape of `holdline/schemas`.

The first commands land with `oxlint-baseline`; `knip-baseline` will repeat their pattern. The boundaries should hold
the pattern before it is repeated.

## The sources (read them; do not restate them)

- steme's standards, `steme-process/code/standards/typescript/`: `standard-core`, `standard-cli` (it extends
  `standard-core`), `standard-library`, each `steme.standard.json` with its `vocabulary` and `defaults`.
- holdline's `standard/steme.standard.json` and `steme.package.json`, and the brief `boundaries`.

## Settled (do not reopen)

1. **The vocabulary only, copied.** steme's scopes and concepts are copied into holdline's own standard where they
   fit; holdline's standard keeps `packs` and `apply` empty. No `extends`: a child standard inherits its parent's
   packs and applications (`standard-core` has 11 packs and 45 applications), which `boundaries` refuses.
2. **Not the domain-driven part.** `core.aggregates`, `core.entities`, `core.events`, `core.actors`,
   `core.processes`, `core.commands`/`core.queries` as `defineWrite`/`defineRead` programs, and the `@steme-lab/*`
   libraries they import: holdline has no entity with a lifecycle and no event. Its core decides from a report and a
   baseline.
3. **After `oxlint-baseline`.** The boundaries' files are protected: a run cannot take a change to them once started,
   and the `oxlint-baseline` run holds them now. This lands once it has merged, before `knip-baseline`, so the audit
   reads holdline's first real code.

## Open questions

- **Which concepts holdline takes.** `core.readers`, `core.writers`, `core.composition`, `core.facades` (or keep
  `core.facade` per module), `cli.commands`, `cli.renderers`, `cli.composition`, `cli.contracts`, `adapters.system`,
  `adapters.engines`, `config`, `build`, `utils`, and `api`/`internal` for the door: one by one, against the code
  `oxlint-baseline` lands.
- **The command library's scope.** steme's `standard-cli` imports the command library as packages
  (`@steme-lab/cli-command`, `@steme-lab/cli-command-commander`, not published); holdline keeps its copy in
  `commands` until phax publishes it. Whether `cli.composition` and `cli.commands` name `commands` the way steme's name
  those packages.
- **The door.** `holdline/schemas` as `api` over `contracts`, or `contracts` keeping its own entry.
- **Direct or spec.** The change to the two files is the maintainer's, direct as `boundaries` was; moving the code
  the audit then refuses is a run of its own, through a spec and a plan, if it is more than a few files.

## Out of scope

- Any guarantee pack, steme's or holdline's own.
- The domain-driven concepts above.
- Running steme in CI: still a gate on the maintainer's machine, as `boundaries` settles.
