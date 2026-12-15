`tsconfig-baseline-per-config`: each TypeScript configuration that holdline holds has its own baseline file, so that
one command writes one file and the prunes of several configurations, run one after another, keep every drop.

## Why

`tsconfig-baseline.json` lists several configurations in one file (`configs`), and every tsconfig command works on the
one that `--project` names. `holdline tsconfig prune` starts from the baseline committed at the base, capped by the one
at `HEAD`, and overwrites the whole file without reading the working copy (`docs/tsconfig.md`, "Prune after a fix"). So
when the prunes of several configurations run one after another, each rewrites the file from the commit, and only the
last one counts.

The `tsconfig-erasable-and-lib-check` run met this on 2026-12-14. Its phase turned `erasableSyntaxOnly` on in
`tsconfig.json`, which `tsconfig.test.json` extends, and phax's `prune-tsconfig` step ran three prunes:

```
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.json, 1 dropped
  tsconfig.json  erasableSyntaxOnly
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.test.json, 1 dropped
  tsconfig.test.json  erasableSyntaxOnly
✓ pruned tsconfig-baseline.json from HEAD: tsconfig.site.json, 0 dropped
```

The file ended as it was at `HEAD`, both entries back, and the gate's check refused it (`✗ no longer needed — run
holdline tsconfig prune`). Every documented way of pruning several configurations chains them like this: holdline's own
`pnpm tsconfig:prune`, its phax `prune-tsconfig` step, and the phax example in `docs/tsconfig.md`. So every project with
a `tsconfig.json` and a `tsconfig.test.json` loses all but the last prune.

The cause is a file with several independent writers. Oxlint and Knip hold one input in one baseline and never meet
it. The maintainer weighed two other ways out on 2026-12-15 and set them aside: reading the working copy for the other
configurations (prune would no longer depend on the commits alone), and one call taking every configuration's resolved
options (a new input channel, since stdin carries one, or holdline running `tsc` itself, which breaks its promise to
read a tool's output and never run the tool).

## What exists (read it; do not restate it)

- `src/core/tsconfig/` (`init`, `check`, `prune`, `raise`, `baseline.logic.ts`, `config.reader.ts`) and their tests;
  `src/cli/tsconfig.*`.
- The `tsconfig-baseline` format (`src/contracts/tsconfigBaseline.ts`, frozen at 0.1.0) and `tsconfig-answer`; the
  release cycle's rules for formats (`docs/briefs/formats-and-stamps.md`, `docs/release.md`).
- How Oxlint and Knip name, read and check their single baseline, a missing base file included.
- `docs/tsconfig.md`, `docs/against-the-base.md`, `docs/get-started.md`, the README.
- holdline's own wiring: `tsconfig-baseline.json`, `package.json` (`tsconfig:check`, `tsconfig:prune`), `phax.json`
  (`prune-tsconfig`, its `protectedWrites` and the gate), `guardrails.test.ts`, `wirings.test.ts`.

## Settled (do not reopen)

1. **One baseline file per configuration.** A command reads and writes only the file of the configuration that
   `--project` names; no command rewrites another configuration's file.
2. **Every tsconfig command stays per configuration**, its resolved options piped on stdin from `tsc --showConfig`, as
   today. holdline never runs `tsc`.
3. **Prune still only lowers**, from the commit, never from the working copy. An entry added by hand and not committed
   is still erased.
4. **A configuration enters only through `init`**, and a new one is growth that only the maintainer lands, as a new
   entry is.
5. **The change ships in this cycle (0.3.0)** under the release cycle's rules for formats; before 1.0 it may break
   0.2.0's baselines, saying so in the release notes.

## Open questions

- **Naming and place.** Derive each file's name from `--project` (`tsconfig.test.json` → `tsconfig.test-baseline.json`)
  or name it with an option; at the root beside the configuration, or in a folder. A configuration in a subfolder
  (`packages/a/tsconfig.json`).
- **The format.** What becomes of `configs`, and whether the file names its configuration.
- **0.2.0's baselines that list several configurations.** Refuse them with a message that says how to split, or split
  them (with which command), or read them for one cycle.
- **`check` on a new configuration**, whose file is missing at the base: how it is judged growth, and how it differs
  from a configuration that holdline does not hold at all.
- **holdline's own wiring and docs**: the three files at its root, the `prune-tsconfig` step's `protectedWrites`
  (literal paths), the guardrail and wiring tests, and the pages that name `tsconfig-baseline.json`.

## Out of scope

- Oxlint and Knip.
- Which compiler options are held, and the strictest set.
- The `tsconfig-erasable-and-lib-check` run, which runs again from `main` once this lands: its phases run holdline
  from their own source.
