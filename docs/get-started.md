# Get started

For a maintainer putting a project's accepted findings under holdline, and for the agent doing it. The steps are the
same for every tool: Oxlint is shown, and [Knip](knip.md) and [TypeScript](tsconfig.md) pipe their own report the same
way.

## 1. Install

```sh
npm install --save-dev @lbdremy/holdline
```

holdline reads a tool's JSON report on stdin and never runs the tool: keep running Oxlint, Knip or `tsc` as you do, and
pipe their report into it. Run every command at the root of the project, inside a git repository.

## 2. Write the baseline once

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint init
git add oxlint-baseline.json
```

```
✓ wrote oxlint-baseline.json: 42 entries, each with the reason `debt`
```

Every finding the code has today becomes an entry with the reason `debt`. Commit the file: from now on, it is the
list of what the project accepts. Giving an entry a reason other than `debt` is the maintainer's to do: against the
base it counts as growth, like a new entry.

## 3. Check against the base

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
```

The check fails on anything the code has past the baseline, and on a baseline that grew since `origin/main`: a new
entry, a higher count, debt relabelled. An agent cannot add an entry to get past it; only the maintainer raises the
baseline. [Against the base](against-the-base.md) explains the comparison.

## 4. Wire it into your scripts and CI

```json
{
  "scripts": {
    "lint": "{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main",
    "lint:prune": "{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint prune --base HEAD"
  }
}
```

In CI, check out the full history so that `origin/main` resolves:

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0
- run: npm run lint
```

## 5. Prune after a fix

When a change fixes findings, `npm run lint:prune` lowers each count to what the code has and drops what reaches zero.
It never adds or raises an entry, so the baseline only shrinks.

## Next

- Let an agent do it: the home page has a setup prompt to paste into your coding agent.
- Each tool in full: [Oxlint](oxlint.md), [Knip](knip.md), [TypeScript configuration](tsconfig.md).
- [Why holdline](why.md), and what it does that other baselines do not.
