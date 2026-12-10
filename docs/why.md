# Why holdline

This page is for the maintainer of a JavaScript or TypeScript project who wants to keep the project's lint and
dead-code debt under control, and for the coding agent that works in that project.

## An agent can make a gate pass without fixing anything

A gate is a check that must pass before a change is merged, such as running Oxlint in CI. An agent can make that
check pass in two ways, either by fixing the code or by turning off the rule that fails.

You can stop the agent from turning a rule off for the whole project if you protect the linter's configuration file,
so that the agent cannot edit it. But the agent can still turn the rule off for a single line, because a comment such
as `// oxlint-disable-next-line` above the error is enough to make the check pass. When that happens, nothing tells
you that a new comment came in.

A baseline closes this gap. A baseline is a file, committed to the repository, that lists the findings the project
accepts, so any finding that is not in the file makes the check fail. holdline keeps that file, and it holds the file
to three rules.

**Every entry has a reason.** Each accepted finding in the baseline says why it is there. Debt is marked `debt`,
which means that a later change should fix it, and an entry without a reason makes the check fail.

**A disable comment counts as a finding.** holdline counts the `oxlint-disable…` and `eslint-disable…` comments in
the code along with the tool's own diagnostics, so a rule that is silenced in the code needs an entry in the
baseline too.

**The baseline can only shrink.** `check --base origin/main` compares the baseline with the one on the base branch,
and it fails if the baseline grew: a new entry, a higher count, or a debt entry that was relabelled as an exception.
This means that an agent can remove an entry but cannot add one, and that only the maintainer raises the baseline.
[Against the base](against-the-base.md) explains how this works.

holdline never runs Oxlint, Knip or `tsc` itself. Instead, you run the tool and pipe its JSON report into holdline on
stdin.

## What already exists

Other tools already keep a baseline. This list comes from each tool's own documentation, as of December 2026.

- **ESLint** has had bulk suppressions built in since version 9.24. `--suppress-all` writes the file
  `eslint-suppressions.json`, which counts findings per file and per rule. `--prune-suppressions` removes the
  entries that no longer fire.
- **Oxlint** has a baseline in preview. It is not shipped in Oxlint 1.96.0.
- **oxlint-harness** and **mejora** count Oxlint's findings against a file. **betterer**, **eslint-seatbelt**,
  **eslint-ratchet** and **@rushstack/eslint-bulk** do the same for ESLint.
- **knip-guard** keeps a baseline of Knip's findings, with the commands `init`, `check` and `accept`.

All of these tools count findings against a file, but none of them asks for a reason per entry, counts the disable
comments in the code, or refuses a baseline that grew compared with the base branch.

| | Counts findings against a file | A reason per entry | Disable comments counted | Refuses growth against the base |
| --- | :-: | :-: | :-: | :-: |
| ESLint suppressions, the tools above | ✓ | — | — | — |
| holdline | ✓ | ✓ | ✓ | ✓ |

## Where to start

- [Oxlint](oxlint.md): keep a baseline of lint findings.
- [Knip](knip.md): keep a baseline of dead code and unused dependencies.
- [TypeScript configuration](tsconfig.md): turn on every option of the strictest compiler settings, or record an
  exception for it.
