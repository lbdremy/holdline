# Why holdline

For a maintainer choosing how to hold a project's lint and dead-code debt, and for the agent working in it.

## A gate an agent can switch off

A gate passes when the agent fixes the code, or when it switches off what the gate checks. Protecting the linter's
configuration closes the second door for the whole project, but one line at a time it stays open: a
`// oxlint-disable-next-line` above an error makes the gate pass, and nothing tells the maintainer that a new one came
in.

A baseline closes it. The exceptions the project accepts are listed in a committed file, and anything the code has
beyond the file fails. holdline holds that file, and holds it to three rules:

- **Every entry has a reason.** An accepted exception says why it is there. Debt is written as `debt`, to be paid off
  by a later change; an entry without a reason fails the check.
- **A disable comment is a finding.** `oxlint-disable…` and `eslint-disable…` comments are counted with the
  diagnostics, so silencing a rule in the code needs an entry too.
- **The file only shrinks.** `check --base origin/main` fails when the baseline grew since the base: a new entry, a
  higher count, debt relabelled as an exception. An agent may remove an entry, never add one; only the maintainer
  raises the baseline. See [Against the base](against-the-base.md).

holdline reads the tool's JSON report on stdin and never runs the tool: you run Oxlint, Knip or `tsc`, and pipe their
report into it.

## What already exists

As of December 2026, from each tool's own documentation:

- **ESLint** has bulk suppressions built in since 9.24: `--suppress-all` writes `eslint-suppressions.json`, counted per
  file and rule, and `--prune-suppressions` drops what no longer fires.
- **Oxlint** has a baseline in preview; it is not shipped as of Oxlint 1.96.0.
- **oxlint-harness** and **mejora** count Oxlint's findings against a file; **betterer**, **eslint-seatbelt**,
  **eslint-ratchet** and **@rushstack/eslint-bulk** do it for ESLint.
- **knip-guard** baselines Knip's findings with `init`, `check` and `accept`.

They count findings against a file. None of them holds a reason per entry, counts the disable comments the code keeps,
or refuses a baseline that grew against the base branch.

| | Counts findings against a file | A reason per entry | Disable comments counted | Refuses growth against the base |
| --- | :-: | :-: | :-: | :-: |
| ESLint suppressions, the tools above | ✓ | — | — | — |
| holdline | ✓ | ✓ | ✓ | ✓ |

## Where to start

- [Oxlint](oxlint.md): the lint baseline.
- [Knip](knip.md): dead code and unused dependencies.
- [TypeScript configuration](tsconfig.md): every compiler option of the strictest set on, or an exception.
