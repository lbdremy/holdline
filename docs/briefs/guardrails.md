`guardrails`: every check holdline's code will answer to is in place before its first line: the compiler at its
strictest, the linter with its type-aware rules, the formatter, the dead-code finder, the tests, the pinned tools, the
security scans, the protected paths and the agent's instructions. holdline starts with no debt, so everything starts
at its strictest and every baseline starts empty. Taken from phax, where each was proved.

## Why

phax added its guardrails one by one over months, each on code already written, so most of them came with a debt to
carry: its lint baseline holds 861 `debt` entries, and its Oxlint configuration enables only the `correctness` and
`suspicious` categories. holdline has no code yet. A rule switched on now costs nothing; switched on later, it costs
a baseline and a clean-up.

The agents that write holdline's code will meet every check from the first phase, and the paths that hold the checks
are protected from the first commit, so no phase can loosen one to pass.

## What to take from phax (read it; do not restate it)

All links are to phax at `a5bbcf4`.

- **TypeScript:** [`tsconfig.json`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/tsconfig.json)
  as it is (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`,
  `verbatimModuleSyntax`, `noUncheckedSideEffectImports`, …), with its build and test variants. TypeScript 7.
- **Oxlint:** [`.oxlintrc.json`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/.oxlintrc.json)
  as the floor, run with `--type-aware` (oxlint-tsgolint) and
  `--report-unused-disable-directives-severity=error`. See "The Oxlint rules" below.
- **oxfmt:** [`.oxfmtrc.json`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/.oxfmtrc.json).
- **Knip:** [`knip.json`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/knip.json),
  its entries rewritten for holdline: the command line and the `holdline/schemas` door, suffixed `!` so that
  `--production` reads them; run in both modes.
- **Tests:** vitest, with fast-check for the property tests, as phax.
- **Tools pinned:** [`mise.toml`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/mise.toml)
  and its `mise.lock` (Node, gitleaks, osv-scanner, usage); pnpm pinned by `packageManager`.
- **Security:** [`.gitleaks.toml`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/.gitleaks.toml),
  [`scripts/security/`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/security/README.md)
  (code scan, dependency audit, secrets scan, release audit),
  [`SECURITY.md`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/SECURITY.md).
- **GitHub:** the `ci`, `security`, `scorecard` and `release` workflows, Dependabot, the ruleset that protects `main`
  ([`.github/rulesets/main.json`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/.github/rulesets/main.json)).
- **phax:** a `phax.json` with its gate profile and its protected paths: every file above, the baselines, the
  boundaries' two files and the workflows.
- **Agents:** an `AGENTS.md`, a `CLAUDE.md` that only imports it, and phax's skills installed with
  `phax skills install`.
- **License:** Apache-2.0, as phax, with the `NOTICE` the code taken from phax requires.

## Settled (do not reopen)

1. **Guardrails first.** One pull request with the guardrails only, before any code of holdline.
2. **holdline holds itself.** Its own lint and dead-code checks go through holdline, from source until the first
   release, then through the published package; both baselines start empty and their purpose is to stay so.
3. **No warning.** A rule is an error or it is off.

## The Oxlint rules

phax's configuration is lenient because of its debt; holdline has none. The rule set starts with every category
phax leaves off considered, and keeps each rule unless it is wrong for this code, the exception written in the
configuration with its reason. The rules that close the ways out of the type checker (the type assertions, the
non-null assertion, `any`, the comments that silence the compiler) are on from the start. phax's brief
[`type-escapes`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/briefs/type-escapes.md)
describes the routes Oxlint's rules do not close (user-defined type predicates, assertion functions); the plugin it
calls for does not exist yet and is not part of this brief.

## Open questions

- **Which categories go on beyond `correctness` and `suspicious`:** `pedantic`, `style`, `restriction` each read rule
  by rule, or on as a whole with exceptions.
- **The Node floor:** phax requires Node 26; a package others install may need to run on the oldest maintained LTS.
  Settled with `npm-release`.
- **The CI before the first release:** holdline's own checks run from source (`tsx`) or from a local build.

## Out of scope

- The boundaries' configuration (`boundaries`).
- Any of holdline's own code.
