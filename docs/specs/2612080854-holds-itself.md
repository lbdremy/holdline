---
status: Draft
date: 2026-12-08
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
---
# holdline holds itself: its own lint and dead-code gates through holdline

## 1. Context

holdline's guardrails run Oxlint and Knip bare today. `pnpm lint` is `oxlint --type-aware --deny-warnings --report-unused-disable-directives-severity=error` and `pnpm knip` is `knip && knip --production --strict`, so any diagnostic, finding or hint fails. `pnpm check:full` runs `pnpm typecheck && pnpm test && pnpm lint && pnpm format:check && pnpm knip`. CI runs the same five scripts as separate steps. phax's `standard` profile runs `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm knip` and `steme audit --format phax` as gate steps, with one top-level before-gate step, `pnpm format`.

holdline now ships `holdline oxlint` and `holdline knip` (`init`, `check`, `prune`) and its own Knip reporter. Their docs end with an 'In a phax run' section: `prune` runs as a protected writer before the gate, and `check` runs as a gate step whose command is a pipe object `{ "pipe": [producer, consumer], "exit": ... }`. phax 0.46 runs a step's command without a shell.

Measured on main (2026-12-08):
- `oxlint --type-aware --report-unused-disable-directives-severity=error -f json . | pnpm holdline oxlint check` exits 2, because no baseline exists yet.
- `knip --no-exit-code --reporter ./src/cli/knipReporter.composition.ts` loads the reporter from source (Knip loads TypeScript through jiti) and prints a stamped `knip-report` with no findings.
- `knip --reporter holdline/knip-reporter` fails in this repository. The `./knip-reporter` export points at `dist/`, which only a build creates.

`pnpm holdline` is `tsx src/cli/main.ts`. The package's `bin` points at `dist/`, so `pnpm exec holdline` does not resolve here. `*-baseline.json` is already a protected path of `phax.json`. `.oxlintrc.json` keeps every rule at `error` or `off`. `tsconfig.json` sets `skipLibCheck: true` and `declaration: true` without `isolatedDeclarations`, and leaves `erasableSyntaxOnly` unset.

Ground read:

- `docs/briefs/holds-itself.md` — The brief: settled points (from source, empty baselines, one gate everywhere, baselines stay the maintainer's), open questions, measurements on main.
- `AGENTS.md` — The guardrails are the maintainer's; holdline's own baselines list the accepted exceptions and start empty; commands list.
- `ROADMAP.md` — The holds-itself item and what follows it (shrink-against-base, prune's report, npm-release, phax uses holdline).
- `docs/oxlint.md` — The Oxlint pipe with `|| true`, check/prune/init, exit codes, and the 'In a phax run' wiring with `"exit": "last"`.
- `docs/knip.md` — Knip's two runs, `--report` file and `-`, hints, and the 'In a phax run' wiring with `"exit": "first-failure"`.
- `docs/tsconfig.md` — The tsconfig pipe per configuration and its strictest set, used to judge whether tsconfig can start with an empty baseline.
- `package.json` — Scripts `lint`, `knip`, `check:full`, `holdline` (tsx src/cli/main.ts); `bin` and `./knip-reporter` export point at dist/.
- `.github/workflows/ci.yml` — CI runs pnpm typecheck, test, lint, format:check, knip as separate steps.
- `phax.json` — Protected paths include `*-baseline.json`; top-level beforeGate `pnpm format`; standard profile gate steps typecheck, lint, format:check, test, knip, steme.
- `.oxlintrc.json` — Every category on as `error`, no rule at `warn`: 'A rule is an error or it is off: there is no warning.'
- `knip.json` — `treatConfigHintsAsErrors: true`; comment says 'until holdline holds itself, any finding fails'.
- `tsconfig.json` — Sets `skipLibCheck: true` and `declaration: true`, leaves `erasableSyntaxOnly` and `isolatedDeclarations` unset.
- `.oxfmtrc.json` — oxfmt formats root JSON files, so a baseline holdline writes is under `pnpm format:check`.
- `src/contracts/oxlintBaseline.ts` — The `$comment` and `entries` shape of `oxlint-baseline` 0.1.0.
- `src/contracts/knipBaseline.ts` — The `$comment` and `entries` shape of `knip-baseline` 0.1.0.

## 2. Problem

On the day a finding has to be accepted, holdline's own repository has no allowed way to accept it. The bare tools fail on every finding, and `AGENTS.md` forbids the two ways out: a disable comment, or a looser configuration. holdline exists to give a third way, a reasoned entry in a committed file that only shrinks, but holdline does not use it on itself.

So the product's main path (pipe the report into `check`, prune before the gate) has no real user. The phax wiring in the docs has only been checked by reading it, never by `phax validate` or by a run. A release could ship a wiring or a reporter that fails on the first real project.

The lint and dead-code gates are also spelled out only in `package.json`, which is not a protected path. phax's gate calls `pnpm lint` and `pnpm knip`, so a phase that edits those scripts edits the gate.

## 3. Product goal

holdline's lint and dead-code gates go through holdline, run from source, against baselines committed at the root that start empty and are written by `init`. A contributor's `pnpm check:full`, CI, and phax's `standard` profile all run the same producers and the same holdline commands. Today's code passes. A new finding, a stale entry, a hint or a failed tool run fails the gate. A phax run can lower a baseline only through `prune` and can never raise one. This holds until the first release; after that, holdline may run its published self.

> holdline judges its own code exactly as its docs tell its users to be judged, and accepts nothing while doing it.

## 4. Terminology

- **gate** — A check whose failure blocks the change: a package script run by `pnpm check:full`, a CI step, or a gate step of phax's `standard` profile.
- **producer** — The tool run whose report holdline reads on stdin or through `--report`: Oxlint with `-f json .`, or Knip with holdline's reporter. holdline never runs it.
- **baseline** — `oxlint-baseline.json` or `knip-baseline.json` at the repository root. It is stamped with `$schema`, carries holdline's `$comment`, and lists the accepted entries.
- **empty baseline** — A baseline whose `entries` is `[]`, as `init` writes it on code with no finding.
- **from source** — holdline runs through the `pnpm holdline` script (`tsx src/cli/main.ts`), and Knip loads holdline's reporter from its TypeScript file. Nothing is built or installed from npm.
- **stale entry** — An entry above what the code has. Oxlint check lists it as 'above what the code has' and Knip check as 'no longer found'. `prune` removes it.
- **hint** — A configuration hint from Knip's default run, such as an `entry` that matches no file. holdline fails `check` on a hint and refuses `init` and `prune`.
- **protected writer** — A phax before-gate step that names a protected path in `protectedWrites`. It is the only step allowed to rewrite that path during a phase.

## 5. Functional requirements

### 5.1 The lint gate goes through holdline

WHEN the lint gate runs THE system SHALL pipe Oxlint's JSON report of the whole project, with the same flags as every other Oxlint invocation of the gate, into `holdline oxlint check` run from source, and take holdline's exit as the gate's.

### 5.2 The dead-code gate goes through holdline

WHEN the dead-code gate runs THE system SHALL run Knip's default run and its `--production --strict` run, both with `--no-exit-code` and holdline's reporter loaded from source, and pass both reports to `holdline knip check`.

### 5.3 Baselines start empty

The repository SHALL hold `oxlint-baseline.json` and `knip-baseline.json` at its root, written by `holdline … init` on today's code, formatted by oxfmt, stamped, and with no entries.

### 5.4 Today's code passes

WHILE the code has no Oxlint diagnostic, disable directive, Knip finding or hint beyond the baselines THE system SHALL pass the lint and dead-code gates.

### 5.5 A new finding fails

IF the code has an Oxlint diagnostic or disable directive, or a finding of either Knip run, that the baseline does not hold THEN the gate SHALL fail and name the file and the rule or issue.

### 5.6 A warning is a finding

IF Oxlint reports a diagnostic at warning severity that the baseline does not hold THEN the lint gate SHALL fail as it does for an error.

### 5.7 A stale entry fails check

IF a baseline holds an entry above what the code has THEN the gate's `check` SHALL fail and name the entry and the prune command to run.

### 5.8 A hint fails

IF Knip's default run reports a configuration hint THEN the dead-code gate SHALL fail and name the hint.

### 5.9 A failed tool run fails

IF Oxlint or Knip fails to produce its report THEN the gate SHALL fail without judging any report an earlier run left behind.

### 5.10 A contributor prunes locally

WHEN a contributor runs the prune script of a tool THE system SHALL lower that tool's baseline from the one committed at HEAD to what the code has, and leave the file formatted so that `pnpm format:check` passes.

### 5.11 One gate everywhere

The system SHALL run the same producer commands and the same holdline commands in `pnpm check:full`, in CI, and in phax's `standard` profile.

### 5.12 check:full order

WHEN `pnpm check:full` runs THE system SHALL run typecheck, test, lint, format:check and knip in that order, stopping at the first failure.

### 5.13 phax prunes before the gate

WHILE a phax phase runs its before-gate steps THE system SHALL prune each baseline from the baseline committed at the phase's base, through one protected-writer step per tool that names only that tool's baseline in `protectedWrites`.

### 5.14 phax checks in the gate

WHEN phax's `standard` gate runs THE system SHALL run `holdline oxlint check` and `holdline knip check` as gate steps whose commands are pipe objects spelled out in `phax.json`.

### 5.15 A phax run cannot raise a baseline

IF a phax phase adds an entry to a baseline or raises an entry's count THEN phax SHALL refuse the change, since the baseline is a protected path and the only step allowed to write it is `prune`, which never adds or raises.

## 6. Surface

### config: package.json scripts — indicative

Summary: `pnpm lint` and `pnpm knip` now judge the code through holdline against the committed baselines, and `pnpm lint:prune` and `pnpm knip:prune` lower those baselines after a fix.

before:

    "lint": "oxlint --type-aware --deny-warnings --report-unused-disable-directives-severity=error",
    "lint:fix": "oxlint --type-aware --fix",
    "knip": "knip && knip --production --strict",
    "check:full": "pnpm typecheck && pnpm test && pnpm lint && pnpm format:check && pnpm knip",
    "holdline": "tsx src/cli/main.ts"

after:

    "lint": "{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | pnpm holdline oxlint check",
    "lint:prune": "{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | pnpm holdline oxlint prune && oxfmt oxlint-baseline.json",
    "lint:fix": "oxlint --type-aware --fix",
    "knip": "mkdir -p reports && rm -f reports/knip-default.json && knip --no-exit-code --reporter ./src/cli/knipReporter.composition.ts --output-file reports/knip-default.json && knip --production --strict --no-exit-code --reporter ./src/cli/knipReporter.composition.ts | pnpm holdline knip check --report reports/knip-default.json --report -",
    "knip:prune": "mkdir -p reports && rm -f reports/knip-default.json && knip --no-exit-code --reporter ./src/cli/knipReporter.composition.ts --output-file reports/knip-default.json && knip --production --strict --no-exit-code --reporter ./src/cli/knipReporter.composition.ts | pnpm holdline knip prune --report reports/knip-default.json --report - && oxfmt knip-baseline.json",
    "check:full": "pnpm typecheck && pnpm test && pnpm lint && pnpm format:check && pnpm knip",
    "holdline": "tsx src/cli/main.ts"

### cli: pnpm lint — normative

Summary: Running `pnpm lint` prints holdline's verdict on Oxlint's report instead of Oxlint's own output.

before:

    $ pnpm lint
    Found 0 warnings and 0 errors.
    Finished in 1.2s on 164 files with 412 rules using 8 threads.

after:

    $ pnpm lint
    ✓ oxlint: nothing past the baseline (0 entries, 0 debt)

    $ pnpm lint        # after adding `debugger;` to src/cli/main.ts
    ✗ past the baseline
      src/cli/main.ts  no-debugger  diagnostic  0 → 1
    $? = 1

### cli: pnpm knip — normative

Summary: Running `pnpm knip` checks both Knip runs through holdline and prints one verdict.

before:

    $ pnpm knip
    ✂️  Excellent, Knip found no issues.
    ✂️  Excellent, Knip found no issues.

after:

    $ pnpm knip
    ✓ knip: nothing past the baseline (0 entries, 0 debt)

    $ pnpm knip        # after adding an export only a test imports
    ✗ past the baseline
      src/core/parse.ts  exports  parseLegacy
    $? = 1

### cli: pnpm lint:prune and pnpm knip:prune — indicative

Summary: A contributor who fixed an accepted finding runs `pnpm lint:prune` or `pnpm knip:prune` to drop its entry from the committed baseline.

    $ pnpm lint:prune
    ✓ pruned oxlint-baseline.json from HEAD: 0 lowered, 1 dropped
      src/legacy/old.ts  unicorn/no-process-exit  line  1 → 0, dropped

    $ pnpm knip:prune
    ✓ pruned knip-baseline.json from HEAD: 1 dropped
      src/legacy/old.ts  files  src/legacy/old.ts

### file: oxlint-baseline.json — normative

Summary: The repository root holds holdline's Oxlint baseline, stamped and empty: holdline accepts no lint finding of its own.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/oxlint-baseline.schema.json",
      "$comment": "Written by holdline: the Oxlint findings and disable directives this repository accepts, each with its reason. Fix the code and run `holdline oxlint prune` to remove an entry; only the maintainer adds one, by hand, with its reason.",
      "entries": []
    }

### file: knip-baseline.json — normative

Summary: The repository root holds holdline's Knip baseline, stamped and empty: holdline accepts no dead code of its own.

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/knip-baseline.schema.json",
      "$comment": "Written by holdline: the dead code Knip finds that this repository accepts, each with its reason. Remove the code and run `holdline knip prune` to remove an entry; only the maintainer adds one, by hand, with its reason.",
      "entries": []
    }

### config: .github/workflows/ci.yml — indicative

Summary: CI's Lint and Knip steps keep their names and commands but now judge through holdline against the committed baselines.

before:

          - name: Lint
            run: pnpm lint

          - name: Format check
            run: pnpm format:check

          - name: Knip
            run: pnpm knip

after:

          - name: Lint
            run: pnpm lint          # ✓ oxlint: nothing past the baseline (0 entries, 0 debt)

          - name: Format check
            run: pnpm format:check  # also checks the two baselines' formatting

          - name: Knip
            run: pnpm knip          # ✓ knip: nothing past the baseline (0 entries, 0 debt)

### config: phax.json gateProfiles.standard — normative

Summary: A phax run prunes each baseline before the gate and checks lint and dead code through holdline, with the pipes spelled out in the protected `phax.json`.

before:

    "beforeGate": [{ "id": "format", "command": "pnpm format" }],
    "gateProfiles": {
      "standard": {
        "protectedPaths": [],
        "beforeGate": [],
        "steps": [
          { "command": "pnpm typecheck", "surface": "local", "firing": "every-phase" },
          { "command": "pnpm lint", "surface": "local", "firing": "every-phase" },
          { "command": "pnpm format:check", "surface": "local", "firing": "every-phase" },
          { "command": "pnpm test", "surface": "local", "firing": "every-phase", "partial": { … } },
          { "command": "pnpm knip", "surface": "structural", "firing": "every-phase" },
          { "command": "steme audit --format phax", "surface": "structural", "firing": "every-phase", "output": "gate-report" }
        ]
      }
    }

after:

    "beforeGate": [{ "id": "format", "command": "pnpm format" }],
    "gateProfiles": {
      "standard": {
        "protectedPaths": [],
        "beforeGate": [
          {
            "id": "prune-lint",
            "command": [
              { "pipe": ["pnpm exec oxlint --type-aware --report-unused-disable-directives-severity=error -f json .", "pnpm holdline oxlint prune"], "exit": "last" },
              "pnpm exec oxfmt oxlint-baseline.json"
            ],
            "protectedWrites": ["oxlint-baseline.json"],
            "runsFrom": [".oxlintrc.json"]
          },
          {
            "id": "prune-dead-code",
            "command": [
              "rm -f reports/knip-default.json",
              "pnpm exec knip --no-exit-code --reporter ./src/cli/knipReporter.composition.ts --output-file reports/knip-default.json",
              { "pipe": ["pnpm exec knip --production --strict --no-exit-code --reporter ./src/cli/knipReporter.composition.ts", "pnpm holdline knip prune --report reports/knip-default.json --report -"], "exit": "first-failure" },
              "pnpm exec oxfmt knip-baseline.json"
            ],
            "protectedWrites": ["knip-baseline.json"],
            "runsFrom": ["knip.json"]
          }
        ],
        "steps": [
          { "command": "pnpm typecheck", "surface": "local", "firing": "every-phase" },
          { "command": { "pipe": ["pnpm exec oxlint --type-aware --report-unused-disable-directives-severity=error -f json .", "pnpm holdline oxlint check"], "exit": "last" }, "surface": "local", "firing": "every-phase" },
          { "command": "pnpm format:check", "surface": "local", "firing": "every-phase" },
          { "command": "pnpm test", "surface": "local", "firing": "every-phase", "partial": { … } },
          { "command": { "pipe": ["pnpm exec knip --production --strict --no-exit-code --reporter ./src/cli/knipReporter.composition.ts", "pnpm holdline knip check --report reports/knip-default.json --report -"], "exit": "first-failure" }, "surface": "structural", "firing": "every-phase" },
          { "command": "steme audit --format phax", "surface": "structural", "firing": "every-phase", "output": "gate-report" }
        ]
      }
    }

### file: AGENTS.md, Commands — indicative

Summary: An agent reads that `pnpm lint` and `pnpm knip` judge through holdline's empty baselines, and which script prunes them.

before:

    - `pnpm lint`: **Oxlint** (not ESLint), type-aware, every category but `nursery`, as errors.
    - `pnpm knip`: dead code and unused dependencies, in default and `--production --strict` mode.

after:

    - `pnpm lint`: **Oxlint** (not ESLint), type-aware, every category but `nursery`, as errors, judged by
      `holdline oxlint check` against `oxlint-baseline.json`. `pnpm lint:prune` lowers the baseline after a fix.
    - `pnpm knip`: dead code and unused dependencies, in default and `--production --strict` mode, judged by
      `holdline knip check` against `knip-baseline.json`. `pnpm knip:prune` lowers the baseline after a fix.

## 7. Non-goals

- `shrink-against-base`, the check of a baseline against the git base. Until it lands, the protected paths are what keep a run from growing a baseline.
- `prune`'s report: what `prune` says it dropped stays as the docs state it today.
- The npm release, running a published holdline, and building `dist/` for the gates.
- phax using holdline.
- Accepting any finding: this item lands with both baselines empty.
- Any change to holdline's commands, formats or reporter: this item writes no code under `src/`.
- Changing which rules `.oxlintrc.json` or `knip.json` turn on, or any other tool's configuration beyond comments that become false.
- Guarding holdline's own source from the phase under review. Until the first release, the gate runs the judge from the code being changed, and holdline's tests and the code review are what guard it.
- The typecheck, format, test, steme and security gates, which stay as they are.

## 8. Acceptance criteria

### Empty baselines at the root

Given the change has landed, when `oxlint-baseline.json` and `knip-baseline.json` are read at the repository root, then each has its format's 0.1.0 `$schema`, holdline's `$comment` as its second key and `"entries": []`, and `pnpm format:check` passes on both. (refs §5.3)

### Today's code passes every gate

Given main with the empty baselines, when `pnpm check:full` runs, then it runs typecheck, test, lint, format:check and knip in that order, `pnpm lint` prints `✓ oxlint: nothing past the baseline (0 entries, 0 debt)`, `pnpm knip` prints `✓ knip: nothing past the baseline (0 entries, 0 debt)`, and it exits 0. (refs §5.4, §5.12, §5.1, §5.2)

### check:full stops at the first failing gate

Given a working tree with a new Oxlint diagnostic, when `pnpm check:full` runs, then it exits non-zero after `pnpm lint` and does not run `pnpm format:check` or `pnpm knip`. (refs §5.12)

### A new Oxlint diagnostic fails lint

Given the empty baselines and a `debugger;` statement added to a file under `src/`, when `pnpm lint` runs, then it exits 1 and lists that file with `no-debugger`, kind `diagnostic`, `0 → 1`, under 'past the baseline'. (refs §5.5, §5.1)

### A new disable directive fails lint

Given the empty baselines and an `// oxlint-disable-next-line no-console` comment added to a file under `src/`, when `pnpm lint` runs, then it exits 1 and lists that file with `no-console`, kind `line`, under 'past the baseline'. (refs §5.5)

### A warning fails lint

Given the empty baselines and a code change that makes Oxlint report a diagnostic at warning severity (a rule set to `warn` in a scratch copy of the configuration), when the lint gate's pipe runs, then it exits 1 and lists the diagnostic under 'past the baseline', as it would for an error. (refs §5.6)

### A production-only finding fails knip

Given the empty baselines and an export under `src/` that only a test imports, when `pnpm knip` runs, then it exits 1 and lists the file, `exports` and the export's name under 'past the baseline'. (refs §5.5, §5.2)

### A stale Oxlint entry fails check

Given an `oxlint-baseline.json` holding an entry with `count: 1` for a file, rule and kind the code does not have, when `pnpm lint` runs, then it exits 1 and lists the entry, `1 → 0`, under 'above what the code has — run `holdline oxlint prune`'. (refs §5.7)

### A stale Knip entry fails check

Given a `knip-baseline.json` holding an entry Knip no longer finds, when `pnpm knip` runs, then it exits 1 and lists the entry under 'no longer found — run `holdline knip prune`'. (refs §5.7)

### A Knip hint fails knip

Given a `knip.json` whose `entry` names a file that does not exist, when `pnpm knip` runs, then it exits 1 and lists the hint under 'a configuration hint — fix Knip's configuration'. (refs §5.8)

### A failed Knip run fails without a stale verdict

Given a `reports/knip-default.json` left by an earlier passing run, and a `knip.json` that Knip cannot load, when `pnpm knip` runs, then it exits non-zero and prints no holdline verdict. (refs §5.9)

### A failed Oxlint run fails lint

Given an Oxlint invocation that prints no valid report (for example an unknown flag in the producer), when the lint gate's pipe runs, then holdline exits 2 and the gate fails. (refs §5.9)

### Pruning locally drops a fixed entry

Given an `oxlint-baseline.json` committed at HEAD with an entry the code no longer has, when `pnpm lint:prune` runs, and then `pnpm lint` and `pnpm format:check` run, then the entry is gone from the file, no other entry changed, and both later commands exit 0; the same holds for `pnpm knip:prune` with `knip-baseline.json`. (refs §5.10)

### One gate in three places

Given `package.json`, `.github/workflows/ci.yml` and `phax.json` after the change, when they are compared, then CI runs `pnpm lint` and `pnpm knip`; every producer command of the `standard` profile's lint and dead-code steps, read without its `pnpm exec ` prefix, appears in the `lint` or `knip` script; and every `pnpm holdline …` command of those steps appears in the matching script. (refs §5.11)

### phax accepts the wiring

Given `phax.json` after the change, when `phax validate` runs, then it accepts the file, and no step's command string contains `|`, `||`, `&&` or `>`. (refs §5.13, §5.14)

### phax prunes before the gate and checks in it

Given `phax.json` after the change, when the `standard` profile is read, then its `beforeGate` holds `prune-lint` with `protectedWrites: ["oxlint-baseline.json"]` and `prune-dead-code` with `protectedWrites: ["knip-baseline.json"]`, and its `steps` hold a pipe ending in `pnpm holdline oxlint check` with `"exit": "last"` and a pipe ending in `pnpm holdline knip check --report reports/knip-default.json --report -` with `"exit": "first-failure"`. (refs §5.13, §5.14)

### A phase cannot raise a baseline

Given `*-baseline.json` among `phax.json`'s `protectedPaths`, and a phase that adds an entry to `oxlint-baseline.json` while the code also has the finding, when the phase's before-gate and gate steps run, then phax refuses the phase's write to the protected baseline; `prune-lint` writes a file with no entry the baseline at the phase's base lacked; and the lint gate step fails on the finding. (refs §5.15, §5.13)

## 9. Open questions

### q-tools — Which tools go through holdline in this item: Oxlint and Knip only, or also `holdline tsconfig`, and if so on which configurations?

- oxlint-knip — Oxlint and Knip only; `holdline tsconfig` becomes a later ROADMAP item — abandons: Holding the compiler options now: `tsconfig.json`'s `skipLibCheck: true` and its unset `erasableSyntaxOnly` and `isolatedDeclarations` stay outside any baseline until that later item.
- with-tsconfig — Also `holdline tsconfig check` on `tsconfig.json` and `tsconfig.test.json` (and `tsconfig.build.json`) — abandons: Empty baselines: today's `tsconfig.json` is looser than the strictest set, so the item would either accept a `debt` entry (against Settled 2) or have `init` add options and clear the errors they reveal, which is code work far beyond wiring.

Recommendation: oxlint-knip — Settled 2 says no finding is accepted when this lands, and `tsconfig.json` today fails `holdline tsconfig check`. Bringing tsconfig in means accepting debt or doing a code clean-up, and neither belongs in this item. A later item can tighten the configuration first, then hold all three configurations with an empty baseline.

### q-scripts — Do `pnpm lint` and `pnpm knip` become the holdline pipes, or do the raw tools keep those names while new scripts run the pipes? And what does a contributor run to prune?

- replace — `lint` and `knip` become the pipes; `lint:prune` and `knip:prune` are added; `lint:fix` is unchanged — abandons: Oxlint's own line-and-column output from `pnpm lint`: to find the line of a finding, a contributor runs `pnpm exec oxlint` directly.
- alongside — Raw `lint` and `knip` stay; `lint:held`, `knip:held` and the prune scripts are added, and `check:full` and CI call the held ones — abandons: One gate: two scripts for the same check, where the raw one fails on every accepted finding once a baseline holds one, and a contributor or agent who runs it is misled.

Recommendation: replace — Settled 3 asks for one gate everywhere. Keeping a raw script under the gate's name turns into a trap on the day the first exception is accepted. holdline's verdict already names the file and rule, and `pnpm exec oxlint` stays available for the line.

### q-warnings — What happens to `--deny-warnings` once Oxlint's report goes to holdline?

- drop-flag — Drop the flag; `.oxlintrc.json` stays error-or-off; a warning is a diagnostic holdline counts like any other — abandons: Severity as a signal: a rule set to `warn` is held exactly like an `error`, so `warn` can no longer mean 'advisory' in this repository.
- keep-flag — Keep `--deny-warnings` in every Oxlint invocation — abandons: An honest command line: under the pipe, Oxlint's exit is discarded (`|| true`, `"exit": "last"`), so the flag enforces nothing and suggests a guarantee it no longer gives.

Recommendation: drop-flag — The flag only changes Oxlint's exit code, which the pipe ignores. holdline already fails on a warning the baseline does not hold, so dropping the flag loses no enforcement. The configuration's own rule ('A rule is an error or it is off') keeps severity from mattering.

### q-reporter — How does Knip load holdline's reporter before the first release?

- by-path — By path: `--reporter ./src/cli/knipReporter.composition.ts`, loaded from source — abandons: Using the docs' exact specifier: the gate runs the documented Knip wiring with `holdline/knip-reporter` replaced by a path, so a broken `./knip-reporter` export is not caught here.
- build-first — Build `dist/` before Knip runs so that `holdline/knip-reporter` resolves — abandons: The from-source rule and the gate's speed: every gate pays for a full build, and a failed or skipped build leaves Knip loading a `dist/` that does not match the source.

Recommendation: by-path — Settled 1 runs holdline from source, and the measurement shows the path works. The export's correctness belongs to `npm-release`, which will check the built package. After the release, switching to `holdline/knip-reporter` is a one-word change.

### q-phax-wiring — Does phax's `standard` profile take the docs' 'In a phax run' wiring as written (a before-gate `prune` per tool, `check` in the gate), or does holdline wire itself differently?

- docs-as-written — As the docs write it: `prune-lint` and `prune-dead-code` before the gate, `check` in the gate — abandons: A failing signal for stale entries: an entry that a phase made obsolete disappears from the baseline with no gate failure pointing at it, and only the baseline's diff in the phase shows the removal.
- check-only — `check` in the gate, with no before-gate prune — abandons: A way through for the phase: a phase that fixes an accepted finding fails `check` on the stale entry and cannot prune it, because the baseline is protected, so the run stops until the maintainer prunes by hand.

Recommendation: docs-as-written — The point of this item is to run the wiring holdline tells its users to run. The silent removal is a removal, never a growth, and it still shows in the phase's diff for review. A stuck run on every fix is the worse loss once entries exist.

### q-landing — How does the change land, given that most of it is in protected paths (`phax.json`, the baselines, `knip.json`'s comment, and `.github/` if CI changes)?

- direct — The maintainer makes the whole change in one session, with this spec as its contract — abandons: phax's own review and records for this change: no compliance or code review of a run sees it, and the spec's criteria are checked by the maintainer, not by a run's gates.
- split — The maintainer commits the protected part (empty baselines, `phax.json`) first; a phax run then changes the package scripts and `AGENTS.md` — abandons: One reviewable change: the gate's three spellings land in two commits by two hands, and in between, phax's gate and `pnpm check:full` run different commands.
- phax-run — A phax run whose plan names the protected writes for the maintainer to grant — abandons: The rule that a phase never writes a protected path: the run either needs a grant phax may not offer and fails at its first gate, or shows that a plan can open the guardrails.

Recommendation: direct — Nearly every byte of this change is a protected file the maintainer reviews anyway, and the unprotected part is a few script lines. A run adds ceremony without adding a guard. The acceptance criteria stay the contract, and the next phax run exercises the new wiring.

## 9b. Arbitrated questions

None.

## 10. Implementation-planning note

Settled:

- The brief's settled points: from source until the first release (`pnpm holdline`, no build, no install); baselines start empty; one gate everywhere; baselines stay the maintainer's, lowered in a run only by `prune`.
- The baselines are written by `holdline oxlint init` and `holdline knip init` on today's code, formatted with oxfmt and committed. Nobody writes them by hand.
- phax's lint and dead-code gate steps spell out their pipes in `phax.json`, a protected file, instead of calling `pnpm lint` or `pnpm knip`, so a phase cannot change the gate by editing an unprotected script.
- The §6 'after' blocks follow the recommended option of each §9 question. A different verdict changes the matching block.

Left open:

- The six §9 questions.
- Whether Knip's `--output-file` creates `reports/` in a fresh phax workspace. If it does not, `prune-dead-code` starts with `mkdir -p reports`, a departure from `docs/knip.md` to report back to the docs.
- Whether the queue's 'one tool per pull request' rule applies here, splitting the change into an Oxlint part and a Knip part. Every criterion holds either way.
- The wording of comments and docs that become false: `knip.json`'s 'until holdline holds itself, any finding fails' and `AGENTS.md`'s 'Once holdline holds itself…'.
- Where the comparison of the three gate spellings (ac-one-gate) is asserted. If it goes in `guardrails.test.ts`, that is a protected file and the maintainer's to change.

Constraints:

- phax runs a step's command without a shell: no `|`, `||`, `&&` or `>` in a step's string. Pipes are `{ "pipe": [producer, consumer], "exit": … }` objects, with `"exit": "last"` for Oxlint and `"exit": "first-failure"` for Knip, as the docs write them.
- In phax steps, every tool runs through `pnpm exec`, and holdline through the `pnpm holdline` script (`pnpm exec holdline` does not resolve before a build).
- Every Oxlint invocation of the gate (check, prune, init) uses the same flags with `-f json .`, never `--quiet`. Every Knip invocation passes the same two reports to `check`, `prune` and `init`.
- No disable comment, no `@ts-expect-error`, no loosened rule: today's code passes with empty baselines, or the code is fixed.
- `pnpm check:full` keeps its order: typecheck, test, lint, format:check, knip.
- The protected paths and the tools' configurations are the maintainer's; no phase edits them.

## 11. Docs page

None — This changes holdline's own repository, not what its users run. The wiring it adopts is already documented for users in `docs/oxlint.md` and `docs/knip.md` ('In a phax run'), and the contributor's part goes in `AGENTS.md`'s Commands section.
