---
status: Completed
date: 2026-12-08
audience: implementation planning with Claude Code
scope: functional behavior and consumption surface
approved:
  date: 2026-12-08
  baseline: 26e42ff
---
# Shrink against the base: `check --base <ref>` fails when a baseline grew since the ref

## 1. Context

holdline holds three tools' accepted findings in baselines committed at the project root, each entry with its reason: `debt`, which `init` writes, or a sentence saying why the exception stays.

- `holdline oxlint check|prune|init` and `oxlint-baseline.json`: one entry per file, rule and kind, with a `count`.
- `holdline tsconfig check|prune|init` and `tsconfig-baseline.json`: one entry per configuration and option, with no count. The file also lists the configurations it holds, in `configs`. Each run judges the one configuration `--project` names.
- `holdline knip check|prune|init` and `knip-baseline.json`: one entry per file, issue type and name, with no count.

`check` reads the tool's report on stdin and the baseline in the working copy. It fails (exit 1) on what is past the baseline, on stale entries and on entries without a reason. It refuses (exit 2) input it cannot trust, and it never writes. It does not read git history. Each tool page says so: "`check` compares the baseline file with the code. It does not compare the file with the git base, so review the changes". `prune` is the only command that reads a commit. `prune --base <ref>` (default `HEAD`) reads the baseline committed at the ref through git, decoded and upgraded like any baseline. It refuses with exit 2 (`base-unresolved`) a ref that names no commit, and it only lowers.

holdline has held itself since 2026-12-08. `pnpm lint`, `pnpm knip` and `pnpm tsconfig:check` pipe the reports into `pnpm holdline <tool> check`, run from source. The same commands run in three places:

- `pnpm check:full`;
- CI, on pull requests and on pushes to `main`, with `actions/checkout` at its default depth of one commit;
- phax's `standard` profile: a protected-writer `prune` per tool before the gate, and `check` in the gate.

`*-baseline.json` is a protected path of `phax.json`, so a phase writes a baseline only through `prune`. The archived holds-itself spec names this item as a non-goal: "until it lands, the protected paths are what keep a run from growing a baseline". The strictest-tsconfig spec decided that `check` does not compare a configuration with the base branch, and left that to this item: "holding the baseline against the base holds the configuration too".

Ground read:

- `docs/briefs/shrink-against-base.md` — The brief: growth (a new entry, a higher count, debt relabelled) fails check; lowering is free; part of check; the base file read from git and upgraded. Open: which base, no base, renames, the base branch itself, phax's protected paths.
- `AGENTS.md` — holdline holds itself; *-baseline.json are protected paths a phax run only prunes; no type escapes; the guardrails are the maintainer's.
- `ROADMAP.md` — The shrink-against-base item, after holds-itself; prune's report and npm-release kept apart; one tool per pull request.
- `docs/oxlint.md` — oxlint check/prune/init; entries by file, rule and kind with a count; `prune --base <ref>` (default HEAD) read through git; 'check does not compare the file with the git base'; the phax 0.46 wiring with pipe objects.
- `docs/tsconfig.md` — tsconfig check/prune/init per configuration (`--project`); entries by configuration and option, no count; the `configs` list; check never reads a commit.
- `docs/knip.md` — knip check/prune/init on two reports; entries by file, issue type and name, no count; 'check does not compare the file with the git base'.
- `docs/formats.md` — Every baseline is decoded and upgraded to the current shape on read; formats change in place until the first release.
- `phax.json` — `*-baseline.json` protected; the standard profile prunes each baseline in a protected-writer before-gate step and runs `pnpm holdline <tool> check` in gate pipes.
- `package.json` — Scripts lint, knip, tsconfig:check pipe into `pnpm holdline <tool> check`; the *:prune scripts; check:full.
- `.github/workflows/ci.yml` — CI on pull requests and pushes to main; actions/checkout at its default depth; runs pnpm tsconfig:check, lint, knip.
- `docs/specs/archive/2612031848-oxlint-baseline.md` — Decided: prune reads from a base, never the working copy, and only lowers; check alone judges; shrink-against-base left out.
- `docs/specs/archive/2612041354-strictest-tsconfig.md` — Decided q-base set-only: check does not compare a configuration with the base branch; holding the baseline against the base is this item's job.
- `docs/specs/archive/2612062048-knip-baseline.md` — The knip-answer format and its refusal reasons, `base-unresolved` included.
- `docs/specs/archive/2612080854-holds-itself.md` — One gate everywhere (scripts, CI, phax); protected-writer prune before the gate and check in it; shrink-against-base a non-goal 'until it lands, the protected paths keep a run from growing a baseline'; the judge runs from source.
- `src/cli/oxlint.command.ts` — `prune`'s `--base` flag, defaulting to HEAD; check takes no flag today.
- `src/contracts/checkAnswer.ts` — check-answer 0.1.0: past, stale, unreasoned, ruleless, baseline, pruned, written; refusal reason base-unresolved.
- `src/contracts/tsconfigAnswer.ts` — tsconfig-answer 0.1.0: one configuration per answer; looser, stale, unreasoned.
- `src/contracts/knipAnswer.ts` — knip-answer 0.1.0: past, stale, unreasoned, hints.
- `src/cli/oxlint.render.ts` — The text output: a heading per failure list, aligned rows, the passing line.
- `src/core/baseline/inputs.reader.ts` — A baseline at a base is its text, missing, or unresolved: the port prune reads git through.

## 2. Problem

Nothing in holdline stops a baseline from growing. Anyone who edits `oxlint-baseline.json`, `knip-baseline.json` or `tsconfig-baseline.json` can add an entry, raise a count, relabel `debt` as an exception or list a new configuration, and `check` still passes: it judges against the same file that was edited.

The only guard is phax's protected paths, and they work only inside a phax run. A pull request from anyone, or an agent in an interactive session, can grow a baseline and CI stays green. The ruleset requires `ci` to pass, and `ci` passes. The docs ask the reader to review the baseline's diff, which is exactly the manual step holdline exists to remove.

A baseline only works if whoever writes it is not the one it checks. The product's rule ("an agent may remove an entry and never add one") is stated in the brief and enforced by no command.

## 3. Product goal

`holdline <tool> check --base <ref>` also compares the baseline in the working copy with the one committed at `<ref>`. It fails when the baseline grew: a new entry, a higher count, `debt` relabelled as an exception, or a configuration added. Lowering stays free. Anyone who edits the file, an agent included, may prune it in the same change. Only a change landed on the base branch raises it. `--base <ref>` is required on `check` and on `prune`, so no wiring leaves its base implicit. holdline's own gates pass `--base origin/main` to `check` in `pnpm check:full`, in CI and in phax, and `--base HEAD` to `prune`, so every pull request is held to the rule.

> A change's baseline holds nothing its base did not accept.

## 4. Terminology

- **base ref** — The ref `--base <ref>` names, such as `origin/main` or `HEAD`.
- **base** — The commit the base ref names, read as it is: holdline computes no merge base. A branch whose base moved on rebases, or passes the merge base itself (in a shell, `--base "$(git merge-base origin/main HEAD)"`).
- **base's baseline** — The tool's baseline file as committed at the base, read through git, then decoded and upgraded like any baseline. When the base holds no such file, it is an empty baseline.
- **key** — What identifies an entry. For Oxlint: file, rule and kind. For TypeScript: configuration and option. For Knip: file, issue type and name.
- **exception** — An entry whose reason is anything other than `debt`: a decision to keep the finding.
- **growth** — What the working copy's baseline holds beyond the base's. (1) A new entry: an entry whose key the base's baseline does not hold. (2) A higher count, for Oxlint only: an entry whose count is above the base's count for the same key. (3) Relabelled debt: an entry whose reason is `debt` at the base and anything else now. (4) A new configuration, for TypeScript only: one listed in `configs` that the base's baseline does not list.
- **lowering** — Any other difference from the base's baseline: an entry removed, a count lowered, a reason that became `debt`, a reason reworded from one exception to another, or a configuration removed with its entries. Lowering never fails.
- **rename** — A file that git's rename detection reports as moved between the base and the working copy. Oxlint and Knip entries under its new path are compared with the base's entries under its old path.

## 5. Functional requirements

### 5.1 --base is required on check and prune

IF `holdline oxlint`, `holdline tsconfig` or `holdline knip` is called to `check` or `prune` without `--base <ref>` THEN the system SHALL refuse the call with exit 64, naming `--base`, read no input and write no file.

### 5.2 check compares with the base

WHEN `--base <ref>` is given to `holdline oxlint check`, `holdline tsconfig check` or `holdline knip check` THE system SHALL compare the working copy's baseline with the baseline committed at `<ref>` itself, as well as comparing it with the code.

### 5.3 prune starts from the base it is given

WHEN `--base <ref>` is given to `holdline <tool> prune` THE system SHALL prune as it does today from the baseline committed at `<ref>`, with no default base.

### 5.4 The base's baseline is read from git, read-only

The system shall read the base's baseline through git, decode it and upgrade it to the current shape as it does any baseline, and never fetch from a remote or write a file or a ref while doing so.

### 5.5 A new entry is growth

IF the working copy's baseline holds an entry whose key the base's baseline does not hold THEN `check` SHALL exit 1, naming the entry as new.

### 5.6 A higher Oxlint count is growth

IF an entry of `oxlint-baseline.json` has a count above the base's count for the same file, rule and kind THEN `holdline oxlint check` SHALL exit 1, naming the entry, the base's count and its count.

### 5.7 Debt relabelled is growth

IF an entry's reason is `debt` in the base's baseline and anything other than `debt` in the working copy THEN `check` SHALL exit 1, naming the entry as debt relabelled as an exception.

### 5.8 A configuration added is growth

IF the working copy's `tsconfig-baseline.json` lists in `configs` a configuration the base's baseline does not list THEN `holdline tsconfig check` SHALL exit 1, naming the configuration.

### 5.9 TypeScript growth is judged on the whole file

WHEN `holdline tsconfig check --base <ref>` runs THE system SHALL judge the growth of every configuration the baseline lists, whichever configuration `--project` names.

### 5.10 Lowering never fails

WHEN the working copy's baseline differs from the base's only by entries removed, counts lowered, reasons that became `debt`, reasons reworded from one exception to another, or configurations removed THE system SHALL NOT fail `check` because of that difference.

### 5.11 Growth in the same answer as every other failure

The system shall report every growth of a `check` run in the same answer as every other failure of that run, each under its own heading in the text and its own key under `--json`.

### 5.12 No baseline at the base is an empty one

WHEN the base holds no baseline file for the tool THE system SHALL compare with an empty baseline, so that every entry, and for TypeScript every listed configuration, is growth.

### 5.13 A ref that names no commit is refused

IF `<ref>` names no commit in the history the clone holds THEN `check` SHALL exit 2, naming the ref and saying that it must be fetched, and give no verdict.

### 5.14 A base's baseline holdline cannot read is refused

IF the base's baseline does not parse, comes from a newer holdline, or holds two entries with one key THEN `check` SHALL exit 2, naming the base and the failure, and give no verdict.

### 5.15 Renamed files keep their entries

WHEN git reports a file renamed between the base and the working copy THE system SHALL compare the Oxlint and Knip entries under its new path with the base's entries under its old path, and name the old path beside any growth they show.

### 5.16 On the base branch, the base is the tip

WHEN `check --base <ref>` runs with `HEAD` at the commit `<ref>` names THE system SHALL compare with the baseline committed at `HEAD`, so that only an uncommitted change to the baseline can be growth.

### 5.17 The answer names the base

The system shall name the base ref and the commit it names in the text and the `--json` answer of every `check` run, whether it passes or fails.

### 5.18 holdline's wirings name their base

holdline's repository shall pass `--base origin/main` to every `holdline <tool> check` of its `lint`, `knip` and `tsconfig:check` scripts and of the gate steps of phax's `standard` profile, and `--base HEAD` to every `holdline <tool> prune` of its prune scripts and of phax's before-gate prune steps.

### 5.19 CI holds the base ref

holdline's CI shall check out the repository with a history that holds the ref `origin/main`.

### 5.20 The baselines stay protected in a phax run

WHILE holdline's gates run the judge from source THE repository SHALL keep `*-baseline.json` among `phax.json`'s protected paths and keep each tool's protected-writer prune step before the gate.

## 6. Surface

### cli: holdline oxlint check --base — normative

Summary: Piping Oxlint's report into `holdline oxlint check --base origin/main` also fails when the baseline grew since `origin/main`.

before:

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check
    ✓ oxlint: nothing past the baseline (42 entries, 30 debt)
    $? = 0

after:

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
    ✓ oxlint: nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)
    $? = 0

    $ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
    ✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
      src/cli/run.ts     no-console                  line        0 → 1, new
      src/core/parse.ts  typescript/no-explicit-any  diagnostic  2 → 3
      src/legacy/old.ts  unicorn/no-process-exit     line        debt → exception
      src/core/load.ts   no-await-in-loop            diagnostic  2 → 3, renamed from src/core/read.ts
    $? = 1

### cli: holdline tsconfig check --base — normative

Summary: Each `holdline tsconfig check --base origin/main` run also fails when any configuration of the baseline gained an entry, relabelled its debt, or was newly listed since `origin/main`.

before:

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig check
    ✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt)
    $? = 0

after:

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
    ✓ tsconfig.json: at the strictest for TypeScript 7.0.2 (1 exception, 1 debt), nothing grown since origin/main (3f2a1c9)
    $? = 0

    $ tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
    ✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
      tsconfig.test.json                  new configuration
      tsconfig.test.json  skipLibCheck    new
      tsconfig.json       skipLibCheck    debt → exception
    $? = 1

### cli: holdline knip check --base — normative

Summary: `holdline knip check --base origin/main` also fails when the dead-code baseline gained an entry or relabelled its debt since `origin/main`.

before:

    $ knip --production --strict --no-exit-code --reporter holdline/knip-reporter |
        holdline knip check --report reports/knip-default.json --report -
    ✓ knip: nothing past the baseline (42 entries, 30 debt)
    $? = 0

after:

    $ knip --production --strict --no-exit-code --reporter holdline/knip-reporter |
        holdline knip check --report reports/knip-default.json --report - --base origin/main
    ✓ knip: nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)
    $? = 0

    ✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
      src/cli/run.ts     exports  runLegacy         new
      src/core/parse.ts  exports  parseLegacy       debt → exception
      src/core/load.ts   files    src/core/load.ts  debt → exception, renamed from src/core/read.ts
    $? = 1

### cli: holdline <tool> check and prune, --base required — normative

Summary: Calling `check` or `prune` of any tool without `--base <ref>` is refused, so every wiring names the base it compares with or prunes from.

before:

    $ { oxlint -f json . || true; } | holdline oxlint prune
    ✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 0 dropped
    $? = 0

after:

    $ { oxlint -f json . || true; } | holdline oxlint prune
    ✗ missing required option --base <ref>. Name the commit to start from, for example --base HEAD.
    $? = 64

    $ { oxlint -f json . || true; } | holdline oxlint prune --base HEAD
    ✓ pruned oxlint-baseline.json from HEAD: 1 lowered, 0 dropped
    $? = 0

    $ { oxlint -f json . || true; } | holdline oxlint check
    ✗ missing required option --base <ref>. Name the commit to compare with, for example --base origin/main.
    $? = 64

### cli: holdline <tool> check --base, refused — normative

Summary: A base that names no commit in the clone stops `check` with exit 2 and says what to fetch.

    $ { oxlint -f json . || true; } | holdline oxlint check --base origin/nope
    ✗ the base origin/nope names no commit. Fetch it, or name another with --base.
    $? = 2

### file: check-answer (holdline oxlint check --base --json) — indicative

Summary: A script reading `holdline oxlint check --json` sees which base the baseline was compared with and every entry that grew since then.

before:

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/check-answer.schema.json",
      "tool": "oxlint",
      "command": "check",
      "ok": true,
      "past": [], "stale": [], "unreasoned": [], "ruleless": [],
      "baseline": { "entries": 42, "debt": 30 }
    }

after:

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/check-answer.schema.json",
      "tool": "oxlint",
      "command": "check",
      "ok": false,
      "base": { "ref": "origin/main", "commit": "3f2a1c9e7b0d4a51c2f8e6d93b7a0c1e5f4d2b88" },
      "past": [], "stale": [], "unreasoned": [], "ruleless": [],
      "grown": [
        { "file": "src/cli/run.ts", "rule": "no-console", "kind": "line", "growth": "new-entry", "base": 0, "count": 1 },
        { "file": "src/core/parse.ts", "rule": "typescript/no-explicit-any", "kind": "diagnostic", "growth": "higher-count", "base": 2, "count": 3 },
        { "file": "src/legacy/old.ts", "rule": "unicorn/no-process-exit", "kind": "line", "growth": "debt-relabelled", "base": 1, "count": 1 },
        { "file": "src/core/load.ts", "rule": "no-await-in-loop", "kind": "diagnostic", "growth": "higher-count", "base": 2, "count": 3, "renamedFrom": "src/core/read.ts" }
      ],
      "baseline": { "entries": 45, "debt": 30 }
    }

### file: tsconfig-answer (holdline tsconfig check --base --json) — indicative

Summary: A script reading `holdline tsconfig check --json` sees the base compared with, the configurations newly listed, and every entry of any configuration that grew.

before:

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/tsconfig-answer.schema.json",
      "tool": "tsconfig",
      "command": "check",
      "ok": true,
      "config": "tsconfig.json",
      "typescript": "7.0.2",
      "looser": [], "stale": [], "unreasoned": [],
      "baseline": { "entries": 1, "debt": 1 }
    }

after:

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/tsconfig-answer.schema.json",
      "tool": "tsconfig",
      "command": "check",
      "ok": false,
      "config": "tsconfig.json",
      "typescript": "7.0.2",
      "base": { "ref": "origin/main", "commit": "3f2a1c9e7b0d4a51c2f8e6d93b7a0c1e5f4d2b88" },
      "looser": [], "stale": [], "unreasoned": [],
      "grownConfigs": ["tsconfig.test.json"],
      "grown": [
        { "config": "tsconfig.test.json", "option": "skipLibCheck", "growth": "new-entry" },
        { "config": "tsconfig.json", "option": "skipLibCheck", "growth": "debt-relabelled" }
      ],
      "baseline": { "entries": 1, "debt": 0 }
    }

### file: knip-answer (holdline knip check --base --json) — indicative

Summary: A script reading `holdline knip check --json` sees the base compared with and every dead-code entry that grew since then.

before:

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/knip-answer.schema.json",
      "tool": "knip",
      "command": "check",
      "ok": true,
      "past": [], "stale": [], "unreasoned": [], "hints": [],
      "baseline": { "entries": 42, "debt": 30 }
    }

after:

    {
      "$schema": "https://unpkg.com/holdline@0.1.0/json/knip-answer.schema.json",
      "tool": "knip",
      "command": "check",
      "ok": false,
      "base": { "ref": "origin/main", "commit": "3f2a1c9e7b0d4a51c2f8e6d93b7a0c1e5f4d2b88" },
      "past": [], "stale": [], "unreasoned": [], "hints": [],
      "grown": [
        { "file": "src/cli/run.ts", "type": "exports", "name": "runLegacy", "growth": "new-entry" },
        { "file": "src/core/parse.ts", "type": "exports", "name": "parseLegacy", "growth": "debt-relabelled" },
        { "file": "src/core/load.ts", "type": "files", "name": "src/core/load.ts", "growth": "debt-relabelled", "renamedFrom": "src/core/read.ts" }
      ],
      "baseline": { "entries": 43, "debt": 29 }
    }

### config: package.json scripts — indicative

Summary: `pnpm lint`, `pnpm knip` and `pnpm tsconfig:check` now also fail when a baseline grew since `origin/main`, and the prune scripts name `--base HEAD`.

before:

    "lint": "{ oxlint … -f json . || true; } | pnpm holdline oxlint check",
    "lint:prune": "{ oxlint … -f json . || true; } | pnpm holdline oxlint prune && oxfmt oxlint-baseline.json",
    "knip": "mkdir -p reports && … | pnpm holdline knip check --report reports/knip-default.json --report -",
    "knip:prune": "mkdir -p reports && … | pnpm holdline knip prune --report reports/knip-default.json --report - && oxfmt knip-baseline.json",
    "tsconfig:check": "tsc --showConfig -p tsconfig.json | pnpm holdline tsconfig check && tsc --showConfig -p tsconfig.test.json | pnpm holdline tsconfig check --project tsconfig.test.json",
    "tsconfig:prune": "tsc --showConfig -p tsconfig.json | pnpm holdline tsconfig prune && tsc --showConfig -p tsconfig.test.json | pnpm holdline tsconfig prune --project tsconfig.test.json && oxfmt tsconfig-baseline.json",

after:

    "lint": "{ oxlint … -f json . || true; } | pnpm holdline oxlint check --base origin/main",
    "lint:prune": "{ oxlint … -f json . || true; } | pnpm holdline oxlint prune --base HEAD && oxfmt oxlint-baseline.json",
    "knip": "mkdir -p reports && … | pnpm holdline knip check --report reports/knip-default.json --report - --base origin/main",
    "knip:prune": "mkdir -p reports && … | pnpm holdline knip prune --report reports/knip-default.json --report - --base HEAD && oxfmt knip-baseline.json",
    "tsconfig:check": "tsc --showConfig -p tsconfig.json | pnpm holdline tsconfig check --base origin/main && tsc --showConfig -p tsconfig.test.json | pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main",
    "tsconfig:prune": "tsc --showConfig -p tsconfig.json | pnpm holdline tsconfig prune --base HEAD && tsc --showConfig -p tsconfig.test.json | pnpm holdline tsconfig prune --project tsconfig.test.json --base HEAD && oxfmt tsconfig-baseline.json",

### config: .github/workflows/ci.yml — indicative

Summary: CI checks out the full history, so `origin/main` exists in the clone and every pull request's baselines are compared with it.

before:

    - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
      with:
        persist-credentials: false

after:

    - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
      with:
        persist-credentials: false
        fetch-depth: 0

### config: phax.json gateProfiles.standard — indicative

Summary: A phax run's gate also compares each baseline with `origin/main`, and its before-gate prune steps start from `HEAD`, while the baselines stay protected.

before:

    "protectedPaths": [".oxlintrc.json", "…", "*-baseline.json", "…"],
    "beforeGate": [ … "pnpm holdline tsconfig prune" … "pnpm holdline tsconfig prune --project tsconfig.test.json" … "pnpm holdline oxlint prune" … "pnpm holdline knip prune --report reports/knip-default.json --report -" ],
    "steps": [
      {
        "command": {
          "pipe": [
            "pnpm exec oxlint --type-aware --report-unused-disable-directives-severity=error -f json .",
            "pnpm holdline oxlint check"
          ],
          "exit": "last"
        },
        "surface": "local",
        "firing": "every-phase"
      },
      … "pnpm holdline tsconfig check"
      … "pnpm holdline tsconfig check --project tsconfig.test.json"
      … "pnpm holdline knip check --report reports/knip-default.json --report -"
    ]

after:

    "protectedPaths": [".oxlintrc.json", "…", "*-baseline.json", "…"],
    "beforeGate": [ … "pnpm holdline tsconfig prune --base HEAD" … "pnpm holdline tsconfig prune --project tsconfig.test.json --base HEAD" … "pnpm holdline oxlint prune --base HEAD" … "pnpm holdline knip prune --report reports/knip-default.json --report - --base HEAD" ],
    "steps": [
      {
        "command": {
          "pipe": [
            "pnpm exec oxlint --type-aware --report-unused-disable-directives-severity=error -f json .",
            "pnpm holdline oxlint check --base origin/main"
          ],
          "exit": "last"
        },
        "surface": "local",
        "firing": "every-phase"
      },
      … "pnpm holdline tsconfig check --base origin/main"
      … "pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main"
      … "pnpm holdline knip check --report reports/knip-default.json --report - --base origin/main"
    ]

## 7. Non-goals

- `prune`'s report: what `prune --base` says it dropped stays as the docs state it today (its own ROADMAP item).
- Any change to `init`, or to `prune` beyond making `--base` required and dropping its `HEAD` default. Neither reads the new comparison, and `prune` does not move entries to a renamed file's new path.
- Computing a merge base: holdline reads the commit the ref names. A branch whose base moved on rebases, or passes the merge base itself.
- The npm release, and running a published holdline in the gates.
- Who may merge or push a change that raises a baseline: that is the repository's rules and ruleset, not holdline's.
- Fetching from a remote: holdline reads the history the clone holds and refuses when the ref is not in it.
- Reading a CI provider's environment (`GITHUB_BASE_REF`) or phax's gate request to find the base: the base is always named by `--base`.
- Following a renamed TypeScript configuration: a configuration listed under a new path is a new configuration.
- Detecting a wiring that drops `--base`'s intended ref or stops piping a configuration: the scripts, CI and `phax.json` are guarded by review and by the protected paths, not by holdline.
- Comparing the tools' configurations (`.oxlintrc.json`, `knip.json`, the tsconfigs) with the base: the ROADMAP's 'Strictest configurations' item.
- A command of its own for the comparison: it is part of `check` (the brief, settled).

## 8. Acceptance criteria

### Without --base, check and prune are refused

Given a fixture repository with a committed baseline for each tool and inputs on which each command would otherwise succeed, when `holdline oxlint check`, `holdline tsconfig check`, `holdline knip check`, `holdline oxlint prune`, `holdline tsconfig prune` and `holdline knip prune` each run without `--base`, then each exits 64, names `--base` on stderr, prints no verdict, and writes no file; the baselines' bytes are unchanged. (refs §5.1)

### prune --base HEAD prunes as before

Given a baseline committed at `HEAD` with an entry the code no longer has, when `holdline <tool> prune --base HEAD` runs for each tool, then each exits 0 and writes the baseline with that entry dropped and every other entry and reason unchanged, as `prune` did with its former default. (refs §5.3)

### Oxlint growth in its three forms fails

Given a base `origin/main` whose `oxlint-baseline.json` holds `src/core/parse.ts`, `typescript/no-explicit-any`, `diagnostic`, count 2, `debt` and `src/legacy/old.ts`, `unicorn/no-process-exit`, `line`, count 1, `debt`; and a working copy whose baseline raises the first to 3, gives the second the reason 'kept on purpose', and adds `src/cli/run.ts`, `no-console`, `line`, count 1, `debt`, with code that matches it, when `holdline oxlint check --base origin/main` runs, then it exits 1 and lists, under a heading naming `origin/main`, `src/core/parse.ts` as `2 → 3`, `src/legacy/old.ts` as `debt → exception`, and `src/cli/run.ts` as new with `0 → 1`; nothing is listed as past, stale or without a reason. (refs §5.2, §5.5, §5.6, §5.7)

### Lowering passes

Given a base whose `oxlint-baseline.json` holds four entries: A with count 3 and reason 'x', B with count 1 and `debt`, C with count 1 and 'kept', D with count 1 and 'kept'; and a working copy that lowers A to 2, removes B, sets C's reason to `debt` and rewords D's to 'still kept', with code that matches it, when `holdline oxlint check --base origin/main` runs; and, in the same way, `holdline knip check --base origin/main` on a Knip baseline whose entries are removed or relabelled `debt`, and `holdline tsconfig check --base origin/main` on a baseline that removes `tsconfig.test.json` from `configs` along with its entries, then each exits 0 and says nothing grew since `origin/main`. (refs §5.10)

### Knip growth fails

Given a base whose `knip-baseline.json` holds `src/core/parse.ts`, `exports`, `parseLegacy`, `debt`; and a working copy whose baseline gives that entry the reason 'Called by the plugin loader.' and adds `src/cli/run.ts`, `exports`, `runLegacy`, `debt`, with reports that match it, when `holdline knip check --report reports/knip-default.json --report - --base origin/main` runs, then it exits 1 and lists `parseLegacy` as `debt → exception` and `runLegacy` as new, under a heading naming `origin/main`. (refs §5.5, §5.7)

### TypeScript growth is judged on the whole file

Given a base whose `tsconfig-baseline.json` lists `configs: ["tsconfig.json"]` with `tsconfig.json`, `skipLibCheck`, `debt`; and a working copy that lists `tsconfig.json` and `tsconfig.test.json`, gives `tsconfig.json`'s `skipLibCheck` the reason 'A dependency ships broken types.', and adds `tsconfig.test.json`, `skipLibCheck`, `debt`, when `tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main` runs, then the same with `--project tsconfig.test.json`, then each exits 1 and lists `tsconfig.test.json` as a new configuration, its `skipLibCheck` entry as new, and `tsconfig.json`'s `skipLibCheck` as `debt → exception`: the same growth in both runs, whichever configuration is piped. (refs §5.8, §5.9, §5.5, §5.7)

### No baseline at the base is an empty one

Given a base commit holding no `knip-baseline.json`, and a working copy whose baseline holds two `debt` entries that the reports match; and a base holding no `tsconfig-baseline.json`, with a working copy listing `tsconfig.json` with one entry, when `holdline knip check --base origin/main` and `holdline tsconfig check --base origin/main` run, then each exits 1: Knip lists both entries as new, and TypeScript lists `tsconfig.json` as a new configuration and its entry as new. (refs §5.12)

### A ref that names no commit is refused

Given a repository with no ref named `origin/nope`, and a shallow clone that does not hold `origin/main`, with inputs on which each check would otherwise pass, when `holdline oxlint check --base origin/nope`, `holdline tsconfig check --base origin/nope` and `holdline knip check --base origin/nope` run, and `holdline oxlint check --base origin/main` runs in the shallow clone, then each exits 2, names the ref on stderr, prints no verdict on stdout, and under `--json` answers with `refused.reason` `base-unresolved`. (refs §5.13)

### A base's baseline holdline cannot read is refused

Given three bases whose `oxlint-baseline.json` is stamped `https://unpkg.com/holdline@0.5.0/json/oxlint-baseline.schema.json`, has a second entry with `count` `"2"`, or holds two entries for one file, rule and kind; each with a working copy that would otherwise pass, when `holdline oxlint check --base origin/main` runs against each, then each exits 2 and names the base: the first with `newer-release`, the second with `invalid` and `entries[1].count`, the third with the duplicated key; the working copy's files are unchanged. (refs §5.14, §5.4)

### A renamed file keeps its entries

Given a base holding the Oxlint entry `src/core/read.ts`, `no-await-in-loop`, `diagnostic`, count 2, `debt` and the Knip entry `src/core/read.ts`, `files`, `src/core/read.ts`, `debt`; and a change that runs `git mv src/core/read.ts src/core/load.ts` and moves both entries to the new path unchanged, when `holdline oxlint check --base origin/main` and `holdline knip check --base origin/main` run, then the Oxlint run again with the moved entry's count raised to 3, then the first two runs list no growth; the third exits 1 and lists `src/core/load.ts` as `2 → 3`, naming `src/core/read.ts` as its old path. (refs §5.15)

### On the base branch, only uncommitted growth fails

Given a clone whose `HEAD` is `origin/main`'s tip, with a baseline committed there, when `holdline oxlint check --base origin/main` runs on a working copy equal to `HEAD`, then with an entry added in the working copy, then once that entry is committed and `origin/main` points at the new commit, then the first run exits 0 and names `HEAD`'s commit as the base; the second exits 1 and names the entry as new; the third exits 0. (refs §5.16, §5.17)

### The baseline is read at the ref, not at a merge base

Given a branch made from `main` at commit A, whose baseline holds an entry E; a commit B on `main` after the branch, whose baseline no longer holds E because a prune lowered it; and the branch leaving its baseline untouched, with nothing else failing, when `holdline oxlint check --base main` runs on the branch, then `holdline oxlint check --base "$(git merge-base main HEAD)"`, then the first compares with B's baseline, lists E as growth (an entry B does not hold) and exits 1; the second compares with A's baseline, reports no growth and exits 0; each answer names the commit it read. (refs §5.2, §5.17)

### The answer names the base and lists growth

Given a run that finds growth, a run that passes and a run refused for its base, each with `--base origin/main`, when each runs with and without `--json`, for each of the three tools, then the exit codes are the same with and without `--json`; the answers of the first two hold `base` with `ref` `origin/main` and `commit` the full hash of the commit it names; each growth is listed in `grown` with its key and its `growth` (`new-entry`, `higher-count` for Oxlint, `debt-relabelled`), and a new TypeScript configuration in `grownConfigs`; and every answer is read by `parseDocument`. (refs §5.17, §5.11)

### Growth and every other failure in one answer

Given an Oxlint fixture with one count past the baseline, one stale entry, one entry without a reason, one ruleless directive and one entry that grew since the base; and a Knip fixture with a finding past the baseline, a configuration hint and an entry that grew, when `holdline oxlint check --base origin/main --json` and `holdline knip check --base origin/main --json` run, then each exits 1, and its one answer lists every one of those failures, each under its own key. (refs §5.11)

### Comparing with a base writes and fetches nothing

Given a fixture repository with a remote, and runs of `check --base origin/main` that pass, fail and are refused, when each run completes, then the baseline's bytes are unchanged, no file is written, and the output of `git for-each-ref` and the contents of `.git/FETCH_HEAD` are the same as before the run. (refs §5.4)

### Every wiring names its base

Given `package.json`, `.github/workflows/ci.yml` and `phax.json` after the change, when they are compared, then every `pnpm holdline … check` in the `lint`, `knip` and `tsconfig:check` scripts and in the `standard` profile's gate steps ends with `--base origin/main`; every `pnpm holdline … prune` in the `lint:prune`, `knip:prune` and `tsconfig:prune` scripts and in the before-gate prune steps ends with `--base HEAD`; CI's checkout step sets `fetch-depth: 0`; and CI still runs `pnpm tsconfig:check`, `pnpm lint` and `pnpm knip`. (refs §5.18, §5.19)

### phax keeps the baselines protected and accepts the wiring

Given `phax.json` after the change, when the `standard` profile is read and `phax validate` runs, then `protectedPaths` still holds `*-baseline.json`; `beforeGate` still holds `prune-tsconfig`, `prune-lint` and `prune-dead-code` with their `protectedWrites`; the gate steps' holdline commands are exactly `pnpm holdline tsconfig check --base origin/main`, `pnpm holdline tsconfig check --project tsconfig.test.json --base origin/main`, `pnpm holdline oxlint check --base origin/main` and `pnpm holdline knip check --report reports/knip-default.json --report - --base origin/main`; no step's command string contains `|`, `||`, `&&` or `>`; and `phax validate` accepts the file. (refs §5.20, §5.18)

## 9. Open questions

None.

## 9b. Arbitrated questions

### q-which-base — How does `check` learn its base: a flag, an environment variable, or a merge base holdline finds on its own?

- flag — `--base <ref>` on `check`, as on `prune`, with no default: without it, nothing is compared with a base — abandons: A check that protects by default: a wiring that leaves out the flag compares nothing with a base and does not say so, exactly as today.
- flag-head — `--base <ref>` defaulting to `HEAD`, as on `prune` — abandons: A default that protects where it matters: in CI the checkout is the commit itself, so `HEAD` compares the file with itself. Meanwhile, every local check fails on an exception the maintainer has written and not yet committed.
- env — An environment variable read by `check` (`HOLDLINE_BASE`, or a provider's `GITHUB_BASE_REF`) — abandons: A verdict the command line shows: the same invocation passes in one shell and fails in another, and the provider's variable ties holdline to GitHub.
- auto — The merge base with the remote's default branch, found by holdline, with `--base` to override — abandons: A base holdline does not guess: on a fork, in a repository with no `origin/HEAD`, or for a pull request into another branch, holdline compares with the wrong commit or with none.

Recommendation: flag — `prune` already uses the name `--base`. The ref is visible in every wiring, and a forgotten flag is one line in a protected file that the maintainer reviews once. Without the flag, `check` behaves as it does today, so adopting holdline needs no git history.

Decision: other — by operator (Rémy Loubradou), 2026-12-08
Why: The maintainer wants `--base` always to name the reference explicitly. `--base <ref>` is required on `check` and on `prune`, for the three tools (`oxlint`, `tsconfig`, `knip`): a `check` or a `prune` without `--base` is a refused call (exit 64), and `prune` loses its `HEAD` default. So no wiring leaves the base implicit. Every wiring names its ref. The package scripts and CI use `check --base origin/main`, and the `*:prune` scripts use `--base HEAD`. phax's before-gate `prune` steps use `--base HEAD`, the phase's base, and the gate's `check` steps use `--base origin/main`. This changes `prune`'s shipped surface (its help, `docs/oxlint.md`, `docs/tsconfig.md`, `docs/knip.md`), which this spec now covers. Revise the requirements, the surface and the criteria accordingly; adopting holdline without git history is no longer possible, which the maintainer accepts. Advocate: The strongest case for flag: `check` stays as it is without the option and `prune` keeps its default, so adopting holdline needs no git history and shipped surface does not change. Principles: S2, S3. Reversibility: costly. Revised: productGoal, requirements, surface, nonGoals, acceptanceCriteria, planningNote, docsPage.

### q-base-point — Is the base's baseline read at the ref itself, or at the merge base of the ref and `HEAD`?

- merge-base — At the merge base of `<ref>` and `HEAD`: what the change itself did to the file — abandons: One meaning for `--base`: `prune --base <ref>` reads at the ref while `check --base <ref>` reads at the merge base, and the two differ once the base branch has moved on. The clone must also hold history back to the fork point.
- ref — At `<ref>` itself, as `prune` reads it — abandons: Judging only the change: when the base branch lowers its baseline after the change branched, the change's untouched entries look grown, and the change fails until it is rebased.

Recommendation: merge-base — In CI, a pull request's merge commit has the base's tip as its merge base, so both options read the same commit there. Locally and in phax, only the merge base keeps a change from failing for something the base branch did. The help and the docs state how this differs from `prune`.

Decision: ref — by operator (Rémy Loubradou), 2026-12-08
Why: The ref given is the reference, read as it is: `check --base <ref>` reads the baseline committed at `<ref>` itself, as `prune --base <ref>` does, with no merge base computed by holdline. `--base` keeps one meaning across `check` and `prune`. A branch whose base moved on, after a prune on the base branch, rebases, or its wiring passes the merge base explicitly (in a shell, `--base "$(git merge-base origin/main HEAD)"`); the docs say so. q-base-branch's as-anywhere holds under this reading: CI on a push to `main` compares the tip with itself and passes, and a local raise on `main` is growth until it is pushed. Revise every place that reads at the merge base, and the history the clone needs (the ref itself, not the fork point). Advocate: The strongest case for merge-base: it judges only what the change did, so a base branch that lowered its baseline after the branch point never makes the change's untouched entries look grown. Principles: S1, S4. Reversibility: cheap. Revised: title, productGoal, terminology, requirements, surface, nonGoals, acceptanceCriteria, planningNote, docsPage.

### q-no-base — When the base cannot be used (a ref that names no commit, a first commit, a shallow clone without the merge base), does `check` fail, or check without the base and say so?

- refuse — Exit 2, naming the ref and what to fetch, as `prune` refuses an unresolved base — abandons: Running without setup: a first commit or a fresh shallow clone given `--base` fails until its history is fetched or the flag is removed.
- warn — Check without the base, take the exit from the rest of the verdict, and say on one line that no base was compared — abandons: What the flag guarantees: a CI checkout at depth 1 passes every growth with a line nobody reads, and the hole looks closed.

Recommendation: refuse — If holdline silently ignores a flag the operator gave, that is the very hole this item closes. Exit 2 is loud, names the fix, and costs one line of CI configuration (`fetch-depth: 0`).

Decision: refuse — by operator (Rémy Loubradou), 2026-12-08
Why: If holdline silently ignores a flag the operator gave, that is the very hole this item closes. Exit 2 is loud, names the fix, and costs one line of CI configuration (`fetch-depth: 0`). Advocate: The strongest case for warn: a first commit or a fresh shallow clone still gets every other verdict instead of a refusal. Principles: S1, S3. Reversibility: cheap. Revised: none.

### q-absent-at-base — When the ref resolves but the base holds no baseline file, what does `check --base` compare with?

- empty — An empty baseline: every entry, and every listed TypeScript configuration, is growth — abandons: Adopting holdline through a pull request: the change that writes the first baseline with `init` fails `check --base`, and lands the way any raise does, on the base branch.
- skip — Nothing: no comparison when the base has no baseline, said on one line — abandons: A check on the first baseline: a pull request that adopts holdline, or a branch made before the baseline existed, can write any entry with any reason and pass.

Recommendation: empty — An absent file accepts nothing, so treating it as empty keeps one rule with no special case. `init` is the maintainer's command, and the maintainer lands it where every raise lands.

Decision: empty — by operator (Rémy Loubradou), 2026-12-08
Why: An absent file accepts nothing, so treating it as empty keeps one rule with no special case. `init` is the maintainer's command, and the maintainer lands it where every raise lands. Advocate: The strongest case for skip: a pull request that adopts holdline can write its first baseline with `init` and pass its own check. Principles: S1, S3. Reversibility: cheap. Revised: none.

### q-renames — A file renamed since the base has its entries appear new under its new name. Does `check` follow git's renames, or does the maintainer accept the move?

- follow — Follow git's renames between the base and the working copy: entries under the new path are compared with the base's under the old path (Oxlint and Knip; a Knip `files` entry's name too) — abandons: A verdict that depends only on the two baselines: whether a heavily edited move counts as a rename is decided by git's similarity heuristic, so the same change passes or fails depending on a threshold.
- maintainer — Compare by path only: entries under a new name are new, and the maintainer accepts the move — abandons: Refactoring by an agent: every move of a file that has an entry needs the maintainer, which is the clean-up cost this item exists to remove.

Recommendation: follow — Moving files is the commonest refactor of legacy code, and legacy files are the ones with entries. A move that git does not see as a rename still fails loudly, and never passes silently.

Decision: follow — by operator (Rémy Loubradou), 2026-12-08
Why: Moving files is the commonest refactor of legacy code, and legacy files are the ones with entries. A move that git does not see as a rename still fails loudly, and never passes silently. Advocate: The strongest case for maintainer: the verdict depends only on the two baselines, never on git's similarity threshold. Principles: S1. Reversibility: cheap. Revised: none.

### q-base-branch — On the base branch itself (`main`), what is the base?

- as-anywhere — No special case: the merge base with `origin/main` is what the remote holds, so a raise is growth until it is pushed, and passes once it is — abandons: The maintainer's local gate while raising: `pnpm check:full` on `main` fails between the raise and the push.
- previous — On the base branch, compare with `HEAD~1` — abandons: A green base branch: every raise pushed to `main`, the route the brief keeps for the maintainer, turns `main`'s CI red after the fact.
- none — On the base branch, compare with nothing and say so — abandons: A rule with no branch names: holdline must read which branch is checked out, and an agent committing on `main` (as `AGENTS.md` allows for docs-only changes) grows the baseline unchecked.

Recommendation: as-anywhere — With the merge base, this behaviour falls out of the rule with no special case. CI on `main` compares `HEAD` with itself and passes, and the only cost is a local red check between a deliberate raise and its push.

Decision: as-anywhere — by operator (Rémy Loubradou), 2026-12-08
Why: With the merge base, this behaviour falls out of the rule with no special case. CI on `main` compares `HEAD` with itself and passes, and the only cost is a local red check between a deliberate raise and its push. Advocate: The strongest case for previous: a raise the maintainer pushes to `main` is judged against the commit before it, so the local gate stays green while raising. Principles: S1. Reversibility: cheap. Revised: none.

### q-tsconfig-scope — `holdline tsconfig check` judges one configuration per run. Does its growth check cover the whole baseline file or only the piped configuration?

- whole-file — Each `holdline tsconfig check --base` run judges the growth of the whole file, every listed configuration — abandons: An answer bounded by `--project`: the same growth is listed once per configuration piped, and the answer's `config` no longer frames everything it reports.
- piped — Each run judges its own configuration's entries plus the `configs` list — abandons: Holding every entry: a listed configuration that no gate pipes can gain entries unseen.

Recommendation: whole-file — What grows is the file, and comparing two baselines needs no report. A growth listed twice is a small price, while an unseen growth is the hole itself.

Decision: whole-file — by operator (Rémy Loubradou), 2026-12-08
Why: What grows is the file, and comparing two baselines needs no report. A growth listed twice is a small price, while an unseen growth is the hole itself. Advocate: The strongest case for piped: each answer reports only the configuration it was given, so its `config` frames everything in it and nothing is listed twice. Principles: S1, S5. Reversibility: cheap. Revised: none.

### q-phax — Once `check --base` exists, do phax's protected paths still cover the baselines, or do the baselines leave them so that a run's agent may edit and prune them itself?

- keep-protected — `*-baseline.json` stays a protected path and each tool's before-gate `prune` step stays; the gate's `check` gains `--base origin/main` — abandons: The brief's simplest picture inside a phax run: the agent still cannot touch a baseline by hand, so a file it renames still waits for the maintainer, and `phax.json` keeps three before-gate steps.
- leave — Drop `*-baseline.json` from the protected paths and the before-gate prune steps; the agent prunes with `pnpm <tool>:prune`, and the gate's `check --base` alone holds growth — abandons: A guard independent of the code under change: until holdline runs its published self, the gate's judge is the source the phase edits, so one phase can weaken the growth check and grow the baseline.

Recommendation: keep-protected — holds-itself made a non-goal of guarding holdline's source from the phase under review, so phax's refusal is the one guard a phase cannot rewrite. Protected-writer pruning already lets a run lower a baseline. Revisit when the gates run a released holdline.

Decision: keep-protected — by operator (Rémy Loubradou), 2026-12-08
Why: holds-itself made a non-goal of guarding holdline's source from the phase under review, so phax's refusal is the one guard a phase cannot rewrite. Protected-writer pruning already lets a run lower a baseline. Revisit when the gates run a released holdline. Advocate: The strongest case for leave: the agent edits and prunes the baseline itself, and the gate's `check --base` alone holds growth, so a renamed file no longer waits for the maintainer. Principles: S1, C4. Reversibility: cheap. Revised: none.

## 10. Implementation-planning note

Settled:

- The brief's settled points: the comparison is part of `check`; growth is a new entry, a higher count, or `debt` relabelled as anything else; lowering is free; the base's baseline is read from git and upgraded like any baseline.
- Growth for each tool. Oxlint: a new (file, rule, kind), a higher count, or debt relabelled. TypeScript: a new (configuration, option), debt relabelled, or a configuration added to `configs`. Knip: a new (file, type, name), or debt relabelled. Lowering is an entry removed, a count lowered, or a reason that became `debt`. A reason reworded from one exception to another, and a configuration removed with its entries, are not growth.
- `--base <ref>` is required on `check` and on `prune` of the three tools: a call without it is refused with exit 64, and `prune` loses its `HEAD` default. No wiring leaves its base implicit.
- `check --base <ref>` reads the baseline committed at `<ref>` itself, as `prune --base <ref>` does; holdline computes no merge base. A branch whose base moved on rebases or passes the merge base itself.
- Growth exits 1 like every other failure of `check`. A ref that names no commit exits 2, like `prune`'s, under the existing `base-unresolved` refusal reason.
- `init` does not change, and `prune` changes only by requiring `--base`.
- The wirings: `check --base origin/main` in the scripts, CI and phax's gate steps; `--base HEAD` in the `*:prune` scripts and phax's before-gate prune steps; `*-baseline.json` stays protected and each protected-writer prune step stays.
- The answers change in place at stamp 0.1.0, since holdline is not released (docs/formats.md, 'Until the first release').
- The option name, its requiredness, the exit codes, the wiring strings and `fetch-depth: 0` are what tests hold verbatim. The text lines and the answers' new key spellings in §6 are indicative.

Left open:

- Whether an entry that grew in two ways (a higher count and relabelled debt) is listed once with both or once per way.
- How git is asked for renames between the base and the working copy (git's default similarity, tracked files only), and whether a file renamed only in the working copy, not yet staged, counts.
- Whether `origin/main` resolves in phax's workspace during a gate. If it does not, the gate step refuses with 2; the plan reports this and names the ref phax offers.
- The wording of the 64 refusal for a missing `--base`, which the command library's usage error already shapes.
- The order in which the parts land: the commands, then the protected wiring (`.github/workflows/ci.yml`, `phax.json`) the maintainer edits, then the unprotected scripts.

Constraints:

- The comparison of two baselines is pure and shared by the three tools. git (resolving the ref, the file at a commit, renames) is reached from the adapters, through the port `prune` already reads a base with. The boundaries are the maintainer's.
- `check` never fetches, never writes a ref, and never writes a file.
- Refusals keep their order: stdin and the report, then the configuration and the pipe (TypeScript), then the working copy's baseline, then the base. A refusal of the base comes last. A missing `--base` is a refused call (64) before any of them.
- No `as`, `!`, `any` or disable comment. The base's baseline is decoded with the same Effect Schema parse as any baseline.
- `.github/workflows/ci.yml` and `phax.json` are protected paths, and their edits are the maintainer's. Because `--base` is required, the commands, the scripts, CI's `fetch-depth: 0` and phax's steps must land together, or the gates refuse.
- The ROADMAP's rule of one tool per pull request: the plan either splits the Oxlint and Knip changes into separate pull requests behind the shared comparison, or names the departure for the maintainer.
- Regenerate `holdline.usage.kdl`, `docs/cli/reference.md` and the JSON Schemas. Update `docs/oxlint.md`, `docs/knip.md` and `docs/tsconfig.md` (every `check` and `prune` example, `--json`, In a phax run, and the 'What holdline does not do' lines that become false) and `docs/formats.md`. Tick the ROADMAP item.

## 11. Docs page

Page: docs/against-the-base.md

Reader: A maintainer wiring holdline's checks into CI and phax, and the agent working in the project. It covers the required `--base`, what `check` compares, what counts as growth and as lowering for each tool, what a clone must hold, how to pass a merge base, what to do with a renamed file, and how the maintainer raises a baseline.

Example: # .github/workflows/ci.yml: hold the history, so origin/main is a ref of the clone
- uses: actions/checkout@v7
  with:
    fetch-depth: 0

# each check also compares the baseline with the one committed at origin/main
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
knip --production --strict --no-exit-code --reporter holdline/knip-reporter | holdline knip check --report reports/knip-default.json --report - --base origin/main

# a branch whose base moved on names the merge base itself
{ oxlint -f json . || true; } | holdline oxlint check --base "$(git merge-base origin/main HEAD)"

# prune names its base too
{ oxlint -f json . || true; } | holdline oxlint prune --base HEAD

## 12. Decision log

- 2026-12-08 q-which-base decided other — operator (Rémy Loubradou) — revised 7 sections
- 2026-12-08 q-base-point decided ref — operator (Rémy Loubradou) — revised 9 sections
- 2026-12-08 q-no-base decided refuse — operator (Rémy Loubradou)
- 2026-12-08 q-absent-at-base decided empty — operator (Rémy Loubradou)
- 2026-12-08 q-renames decided follow — operator (Rémy Loubradou)
- 2026-12-08 q-base-branch decided as-anywhere — operator (Rémy Loubradou)
- 2026-12-08 q-tsconfig-scope decided whole-file — operator (Rémy Loubradou)
- 2026-12-08 q-phax decided keep-protected — operator (Rémy Loubradou)
