`holds-itself`: holdline's own lint and dead-code gates go through holdline. Oxlint's and Knip's reports are piped into
`holdline oxlint check` and `holdline knip check`, run from source, against baselines committed at the root that
start empty. This lasts until the first release, after which holdline could run its published self.

## Why

holdline's guardrails run the tools bare today:
- `pnpm lint` is `oxlint --type-aware --deny-warnings …`, which fails on any diagnostic;
- `pnpm knip` is `knip && knip --production --strict`, which fails on any finding or hint.

That is right while nothing is accepted. But the day a finding has to be accepted, the only way out is a disable
comment or a looser configuration, both of which `AGENTS.md` forbids. holdline exists to give that way out: a reasoned
entry in a committed file that only shrinks. Running its own gates through itself also makes holdline its own first
user. Every release is then checked on a real project (this one) before anyone else runs it, and the docs' phax wiring
is checked by `phax validate` and by use rather than by reading.

## What exists (read it; do not restate it)

- `docs/oxlint.md`, `docs/tsconfig.md`, `docs/knip.md`: each tool's commands, the invocations for a shell and for CI,
  and the section "In a phax run". That section covers `prune` as a protected writer before the gate, and `check` as a
  gate step with a pipe.
- `package.json`'s scripts (`lint`, `knip`, `check:full`, `holdline`), `.github/workflows/ci.yml`, and `phax.json`'s
  `standard` profile, which run the gates today.
- `AGENTS.md`, "The guardrails are the maintainer's": holdline's own baselines list the accepted exceptions, and they
  start empty.

## Measured on `main` (2026-12-08)

- `oxlint --type-aware --report-unused-disable-directives-severity=error -f json . | pnpm holdline oxlint check` exits 2
  with no baseline. `init` would write an empty one: holdline carries no debt.
- `knip --no-exit-code --reporter ./src/cli/knipReporter.composition.ts` loads holdline's reporter **from source**
  (Knip loads TypeScript through jiti) and prints a stamped `knip-report` with no findings.
- `knip --reporter holdline/knip-reporter` fails inside holdline's own repository. The package's `exports` map the
  specifier to `dist/`, which only a build holds.

## Settled (do not reopen)

1. **From source until the first release.** `pnpm holdline` (`tsx src/cli/main.ts`) runs the commands. No step
   builds or installs a published holdline. After the first release, using the published package is a later item.
2. **The baselines start empty.** No finding is accepted when this lands. Each later exception is an entry with its
   reason, added by the maintainer.
3. **One gate everywhere.** `pnpm check:full`, CI and phax's `standard` profile run the same checks through holdline.
4. **The baselines stay the maintainer's.** They are already protected paths (`*-baseline.json`). In a phax run,
   only `prune`, as the protected writer the docs show, may lower them, and nothing raises them.

## Open questions

- **Which tools.** Oxlint and Knip, as the ROADMAP says, and also `holdline tsconfig`, which landed after the ROADMAP
  item (`strictest-tsconfig`). If tsconfig is in, which configurations does it check (`tsconfig.json`,
  `tsconfig.test.json`, `tsconfig.build.json`)?
- **The scripts' names and shape.** Either `pnpm lint` and `pnpm knip` become the holdline pipes, or the raw tools
  keep their scripts and new ones run the pipes. Also: what a contributor runs to prune locally.
- **`--deny-warnings`.** Oxlint's flag fails on warnings today. Under holdline, decide whether a warning is a finding
  the baseline holds, or whether the configuration keeps every rule at `error` so the question never arises.
- **Knip's reporter from source.** Either name it by path (`--reporter ./src/cli/knipReporter.composition.ts`), which
  differs from the docs' `holdline/knip-reporter`, or build before Knip runs, which adds a step and its time to every
  gate.
- **phax's wiring.** Either phax's `standard` profile takes the docs' "In a phax run" sections as they stand (a
  before-gate `prune` per tool, `check` in the gate), or holdline wires itself differently. Running `prune` before
  every gate makes stale entries disappear without a word. That may be what the maintainer wants, or it may hide a
  change that should be seen.
- **How it lands.** Most of the change is in protected paths (`phax.json`, `.github/`, the baselines). Either a phax run
  whose plan names those changes for the maintainer, or a change the maintainer makes directly with the spec as its
  contract.

## Out of scope

- `shrink-against-base`: the check against the git base. Until then, the protected paths keep the baselines from
  growing in a run.
- `prune`'s report, the npm release, and phax using holdline.
- Accepting any finding: this item lands with empty baselines.
