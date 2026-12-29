# Roadmap

The open queue only. Landed work is not recorded here — the git history is the codebase history, and retired
briefs, specs and plans live in their `archive/` folders. Tick items off as they land, prune them once they are in the
history, and delete this file when it is empty.

Opened 2026-12-02 with the nine briefs under `docs/briefs/`. `baseline-an-agent-cannot-grow` is the product's
brief: what holdline is, what already exists, what is settled; the others take one part each, in the order below.

## The queue, as of 2026-12-02

Each item says whether it goes through a spec and a plan or is done directly in an interactive session (the
maintainer, 2026-12-03). The rules of the queue:

- **Guardrails before code.** Nothing of holdline's own is written before `guardrails` and `boundaries` have landed,
  so every phase meets every check from the first.
- **One tool per pull request.** Oxlint and Knip are never mixed in one change, as in phax.
- **The extraction before the new feature.** `oxlint-baseline` and `knip-baseline` port phax's behaviour unchanged,
  phax's tests passing; `shrink-against-base`, which phax does not have, comes after, reviewed on its own.

### Now — the repository before the code

- [x] **`guardrails`** — `docs/briefs/guardrails.md` (2026-12-02), direct. Every check in place before the
      first line: TypeScript at its strictest, Oxlint type-aware beyond phax's two categories, oxfmt, Knip in both
      modes, vitest, tools pinned by mise, gitleaks and osv-scanner, the GitHub workflows and ruleset, `phax.json`
      with its protected paths, `AGENTS.md`, Apache-2.0. holdline's own baselines start empty. Settled: `pedantic`,
      `restriction` and `perf` on as a whole with their exceptions in `.oxlintrc.json`, `style` rule by rule; the CI
      runs holdline from source; Node 26 for development. Left to their first use: fast-check, tsx; to
      `npm-release`: the `release` workflow.
- [x] **`boundaries`** — `docs/briefs/boundaries.md` (2026-12-02), direct. The architecture in steme's
      configuration, checked by a gate of `phax.json` on the maintainer's machine, not in CI. Settled (the
      maintainer, 2026-12-03): the command library is a scope of its own, `commands`, which imports nothing of
      holdline; `core` is cut in one module per tool beside the shared `baseline`, reached through its facade;
      the tests sit beside the code, a scope of their own that nothing imports. steme also needs
      `steme.workspace.json`, a third file, and a `tooling` scope for the repository's own files.

### Waiting on the maintainer — once `guardrails` has merged

- [x] **Apply the ruleset** `.github/rulesets/main.json` on GitHub (2026-12-03), which requires `ci` and `security-audit` to pass
      before a merge into `main`.
- [ ] **`SEMGREP_APP_TOKEN`** as a secret of the repository (and of Dependabot), so that the `semgrep` job scans
      with the platform's rules and Supply Chain instead of the public rules only.

### Then — the foundations taken from phax

- [x] **`command-contracts`** — `docs/briefs/command-contracts.md` (2026-12-02), spec. phax's command
      library copied into a folder of its own with its conformance suite: contracts, JSON on stdout, stdin
      documents, exit codes, `holdline.usage.kdl` and the reference generated.
      Landed 2026-12-03 (#5): phax's command library copied whole into `src/commands/`, held to phax's rules with
      the type escapes closed and its `any`s named in `.oxlintrc.json`; `holdline` answers its version, help,
      contracts and usage spec.
- [x] **`formats-and-stamps`** — `docs/briefs/formats-and-stamps.md` (2026-12-02), spec. Every file
      holdline writes names its format and release in `$schema`; older shapes read forever; the formats and their
      parse functions exposed as `@lbdremy/holdline/schemas`. Needs `command-contracts` for the answers' format.
      Landed 2026-12-03 (#10): the stamped-formats mechanism behind `@lbdremy/holdline/schemas`, proved on fixture
      formats; the JSON Schemas and the history lock, protected by #12.

### Then — the adapters, one at a time

- [x] **`oxlint-baseline`** — `docs/briefs/oxlint-baseline.md` (2026-12-02), spec. phax's lint baseline
      ported, reading Oxlint's report on stdin; `check`, `prune`, `init`; the file-count guard. Open: how to know
      the files Oxlint linted without reading its configuration.
      It adds the first real format, so `json/` exists: add `package.json`'s `./json/*` export then (deferred from the
      `formats-and-stamps` review, C3), since Knip refuses an export path that matches no file.
      Landed 2026-12-04 (#14): `holdline oxlint init`, `check` and `prune`, holdline's first formats
      (`oxlint-baseline`, `check-answer`, `oxlint-report`) with their JSON Schemas and the `./json/*` export; `prune`
      lowers from a base, capped by `HEAD`'s baseline, and never writes more than either.
- [x] **`boundaries-from-steme`** — `docs/briefs/boundaries-from-steme.md` (2026-12-04), direct or spec. The
      vocabulary of steme's TypeScript standards (`standard-core`, `standard-cli`, `standard-library`) copied where it
      fits, without packs, applications or `extends`: ports in the core and its composition, the command line as
      commands, renderers and composition, adapters by what they drive, `config` and `build`, the door as an `api`.
      Not the domain-driven concepts. Once `oxlint-baseline` has merged, before `knip-baseline` repeats its pattern.
      Landed 2026-12-04 (#16), direct: the core's facades, commands, queries, readers and logic, the adapters'
      system and engines, the command line's commands, renderers, contracts and composition, bound by suffix; steme
      went from 35 findings to 0 with no change of behaviour.
- [x] **`strictest-tsconfig`** — `docs/briefs/strictest-tsconfig.md` (2026-12-03), spec. `tsc --showConfig` piped
      to `holdline tsconfig check`: every option of the strictest set (phax's, steme's `tsconfig.strict`, the
      `type-escapes` and `typescript-soundness-holes` briefs) on, or an exception in a baseline that only shrinks;
      `init` writes the options. After `oxlint-baseline`, which brings the baseline's core.
      Landed 2026-12-06 (#18): `holdline tsconfig check`, `init` and `prune`, the formats `tsconfig-baseline`,
      `tsconfig-resolved` and `tsconfig-answer`, `docs/tsconfig.md`; `init` edits the file keeping its comments
      and layout (`jsonc-parser`), and the pipe guard compares only the options holdline judges.
- [x] **`knip-baseline`** — `docs/briefs/knip-baseline.md` (2026-12-02), spec. phax's dead-code baseline
      ported, one report on stdin or several with `--report`. Open: Knip's own JSON reporter or one of ours.
      Landed 2026-12-07: `holdline knip init`, `check` and `prune`, holdline's own reporter `@lbdremy/holdline/knip-reporter`
      (the `./knip-reporter` export), the formats `knip-report`, `knip-baseline` and `knip-answer` with their JSON
      Schemas, and `docs/knip.md`; the commands read both Knip modes, each finding by file, type and name.
- [x] **holdline holds itself** — `docs/briefs/holds-itself.md` (2026-12-08), spec. holdline's own lint and
      dead-code gates go through it, from source, against baselines that start empty, until the first release.
      Landed 2026-12-08, as the maintainer's own change with the spec as its contract: `pnpm lint`, `pnpm knip` and
      `pnpm tsconfig:check` judge through holdline from source, with `*:prune` scripts; `oxlint-baseline.json` and
      `knip-baseline.json` empty, `tsconfig-baseline.json` holding `erasableSyntaxOnly`, `isolatedDeclarations` and
      `skipLibCheck` as debt for `tsconfig.json` and `tsconfig.test.json`; phax prunes before the gate and checks in it.

- [ ] **tsconfig debt** — raised by `holds-itself` (2026-12-08). `tsconfig-baseline.json` held
      `erasableSyntaxOnly`, `isolatedDeclarations` and `skipLibCheck` as `debt`: one change each turns the option on
      in `tsconfig.json`, fixes what it reveals, and runs `pnpm tsconfig:prune`. The first two are paid (holdline#62);
      `isolatedDeclarations` is the last, under "after 0.2.0" below.

### Then — what phax does not have

- [x] **`shrink-against-base`** — `docs/briefs/shrink-against-base.md` (2026-12-02), spec. `check` fails
      when the baseline grew against the base branch: a new entry, a higher count, `debt` relabelled as an
      exception. An agent may then prune in the same change. Open: which base, no base, renamed files.
      Landed 2026-12-08: `holdline <tool> check --base <ref>` on Oxlint, Knip and TypeScript (TypeScript judged on
      the whole file), `--base` required on every `check` and `prune` (exit 64 without it), Oxlint's and Knip's
      renamed files followed through git, the answers' `base`, `grown`, `grownConfigs` and `renamedFrom`, and the
      wirings (`package.json`, CI's `fetch-depth: 0`, phax's `standard` profile) held by `wirings.test.ts`; the guide
      is `docs/against-the-base.md`. One run and one pull request carried all three tools, a departure from 'one
      tool per pull request' the spec allows, since `--base` is required on all six commands.

### Then — the first release

- [x] **docs site** — (the maintainer, 2026-12-09), direct. Rspress renders `docs/` as it is, without the briefs,
      specs and plans, in holdline's pixel identity (the giant holding the pipe): `pnpm site:dev`, `pnpm site:build`.
- [x] **`npm-release`** — `docs/briefs/npm-release.md` (2026-12-02, revised 2026-12-09), spec, carried out directly.
      Released 2026-12-09: `@lbdremy/holdline@0.1.0` on npm (the name `holdline` was taken on 2026-12-04), compiled
      ESM with declarations, from a tag through the trusted publisher with provenance; Node 22.12.0 and later, checked
      in CI on the packed tarball; the site served at https://holdline.lesecretairedefernand.co by the same release
      (an assets-only Cloudflare Worker); the release process in `docs/release.md`.
- [x] **`release-cycle`** — `docs/briefs/release-cycle.md` (2026-12-09), spec, through phax (holdline#39, merged
      2026-12-11). 0.2.0 is opened; the history check holds every unreleased stamp to it; `pnpm release:cut` freezes
      the cycle's shapes, completes the notes, runs the release's checks, commits, tags signed and pushes, then opens
      the next minor; `pnpm release:cut --rehearse` and `pnpm release:open` (`docs/release.md`). Rehearsed on the
      real repository before the merge. CI rehearses it on every pull request and push to `main` (#41).
- [ ] **What makes 1.0** — decided once holdline has users (spec `npm-release`, q-one-zero).
- [x] **phax uses holdline** — (the maintainer, 2026-12-09), direct. phax's `scripts/lint-baseline.ts` and
      `scripts/knip-baseline.ts` replaced by `@lbdremy/holdline` 0.1.0 (lbdremy/phax#313), its baselines migrated
      once to holdline's formats, every entry and reason kept; its checks held against `origin/main`
      (lbdremy/phax#321).

### Then — after the first release

- [x] **`baseline-raise`** — `docs/briefs/baseline-raise.md` (the maintainer, 2026-12-11), spec. `holdline <tool>
      raise` accepts what the code has past the baseline after a rule is turned on, keeping every reason, warning on
      the entries the code no longer has; it writes the file and commits nothing (`--commit` dropped, 2026-12-11). A
      raise stays red against the base until it lands. Its answers change at 0.2.0, the release cycle's first format
      change. Landed for the three tools in one pull request (holdline#44, merged 2026-12-11), a departure from "one
      tool per pull request"; the commit it prints follows Conventional Commits.
- [x] **`type-escapes-plugin`** — `docs/briefs/type-escapes-plugin.md` (the maintainer, 2026-12-11), spec, through phax
      (holdline#48, merged 2026-12-11). The Oxlint JS plugin `type-escapes`, exported as
      `@lbdremy/holdline/oxlint-plugin`: `no-type-predicate`, `no-assertion-function`, `no-ambient-value`,
      `no-definite-assignment`, each with failing and passing samples, its page generated from them
      (`docs/type-escapes.md`). Not wired into holdline by the run: the maintainer runs `pnpm wire:type-escapes`, then
      reads, formats and commits the raise. Wired in holdline#49 (10 entries, each with its reason), released in 0.2.0
      (2026-12-11); phax takes it in lbdremy/phax#327.

### Then — after 0.2.0 (the maintainer, 2026-12-14), in this order

- [x] **`rehearse-every-check`** — `docs/briefs/archive/rehearse-every-check.md` (2026-12-14), spec, through phax
      (holdline#53, merged 2026-12-14). The release rehearsal runs the cut's six checks on the cut's state, then opens
      the next minor and runs `typecheck` and `test`; it names what it left in place. The code scan now gives one
      verdict on macOS and Linux: on CI it read no folder, since GNU `grep` exits 2 on the missing `tests/`. The CI
      `rehearsal` job takes about 8 minutes. Protections restored in holdline#54.
- [x] **`tsconfig-baseline-per-config`** — `docs/briefs/archive/tsconfig-baseline-per-config.md` (the maintainer,
      2026-12-15), spec, through phax (holdline#59, merged 2026-12-17). One baseline file per TypeScript
      configuration, so chained prunes keep every drop; `tsconfig-baseline` 0.3.0 names its configuration; a 0.2.0
      file holding configurations other than `tsconfig.json` alone is refused until `holdline tsconfig split` splits
      it once, printing the wiring to change. holdline's own baseline is split into three files. Protections
      restored in holdline#60.
- [x] **`tsconfig-erasable-and-lib-check`** — `docs/briefs/archive/tsconfig-erasable-and-lib-check.md` (2026-12-14),
      spec, through phax (holdline#62, merged 2026-12-17). `erasableSyntaxOnly` on, the `export enum` sample of
      `no-ambient-value` rewritten as a frozen object and its union type; `skipLibCheck: false`, the site's files under
      `tsconfig.site.json` with the DOM lib (holdline#55). Protections restored in holdline#63.
- [ ] **tsconfig debt: `isolatedDeclarations`** — the last entry of `tsconfig-baseline.json` and
      `tsconfig.test-baseline.json`. Measured on 2026-12-14: 387 errors in `tsconfig.json`, 299 of them in the frozen
      shapes under `src/contracts/frozen/`, which 0.3.0 has since grown.

Dropped (the maintainer, 2026-12-14): a docs page on adopting holdline with an existing baseline. Someone who adopts
holdline deletes their old baseline and writes one with `init`; moving an older format was phax's case alone.

### Later

- [x] **The copy's remaining hidden assertions** — from the code review of the `command-contracts` run (F2, deferred
      2026-12-03). Overloads whose implementation is looser than their signature, which the compiler does not check
      and Oxlint cannot see: `requiredOf` in `src/commands/contract/define.ts` (it cannot be written without an escape
      unless the library's `Binding`/`Source` types change), and the same pattern in the test helpers
      (`withoutServices` in `src/commands/commander/testing/memoryIo.ts`, `runPastTypes`, `failWith`,
      `failingPastTypes` in the commander tests, `asProcess` in `processIo.test.ts`). To retype when the library is
      imported from phax, or retyped in holdline; until then they are named here, like the `any`s `.oxlintrc.json`
      names for `command.ts` and `define.ts`.
      Closed 2026-12-29 (#73): every place named here was in the copy, which is deleted. `requiredOf` lives on in
      `@lbdremy/command-contract`, where it is that repository's to retype.

- [ ] **Strictest configurations, written by holdline** — to brief (the maintainer, 2026-12-02); TypeScript's is
      `strictest-tsconfig`, above. Commands that write the strictest Oxlint configuration and the other tools'
      configurations, so that the baseline laid on top holds every finding and is not strong only because the rules
      are few; the Oxlint one turns on `type-escapes-plugin`, its own item above. To settle: what "strictest" is for each tool and how it
      follows the tool's releases; whether `init` merges into an existing configuration; whether `check` also fails
      when a configuration is looser than the base branch's.
- [ ] **The schemas in a package of their own** — when a reader wants `@lbdremy/holdline/schemas` without `oxc-parser`.
- [ ] **`overload-predicates`** — `docs/briefs/overload-predicates.md` (the maintainer, 2026-12-22), spec. The gap of
      `type-escapes-plugin` (code review F1, kept and documented 2026-12-11): a predicate or an `asserts` written on an
      overload signature is not reported.
- [x] **`drop-tsconfig-split`** — `docs/briefs/drop-tsconfig-split.md` (the maintainer, 2026-12-28), spec, through phax,
      before `command-contract-package`. The migration command goes; the refusals of an old `tsconfig-baseline.json` name
      `npx @lbdremy/holdline@0.3.0 tsconfig split` instead.
- [x] **`command-contract-package`** — `docs/briefs/command-contract-package.md` (the maintainer, 2026-12-22), spec,
      once `@lbdremy/command-contract` 0.1.0 is published and past pnpm's minimum release age. holdline runs on the
      package and the copy under `src/commands/` goes.
      Landed 2026-12-29 (#73), with 0.1.0. The packages of the `@lbdremy` scope no longer wait before they are installed.
- [x] **`@lbdremy/command-contract` 0.2.0** (2026-12-29) — direct. The text that holdline prints no longer holds the
      characters that a terminal acts on, and a crash is reported with the package's `writeDefect`.
- [x] **`git-hook-in-a-worktree`** — `docs/briefs/archive/git-hook-in-a-worktree.md` (the maintainer, 2026-12-29), direct,
      before 0.4.0. Run by the hook of a worktree, from a subfolder, holdline read another project's baseline or none.
- [ ] **The commands' manual** — each command's `help_md` in the usage spec, which steme-corpus's readability matrix
      marks to write (2026-12-11). Needs `command-contract-package`: the `manual` field is the package's.
- [ ] **Other adapters** — ESLint, Clippy, each when someone needs it; for a tool outside npm, its distribution
      decided then.
