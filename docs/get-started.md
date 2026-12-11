# Get started

This page is for a maintainer who wants to put a project's accepted findings under holdline, and for an agent that does
the work for them. A finding is a problem that a tool such as a linter reports in the code. By the end of the page, the
project will have a baseline, which is a file that lists the findings the project accepts. It will also have a check
that fails when the code or the baseline goes past what was accepted.

The steps are the same for every tool. This page shows them with Oxlint, and [Knip](knip.md) and
[TypeScript](tsconfig.md) pipe their own report into holdline in the same way.

## 1. Install

```sh
npm install --save-dev @lbdremy/holdline
```

holdline never runs the tool itself. Instead, it reads the tool's JSON report on stdin, so you keep running Oxlint, Knip
or `tsc` as you do now and pipe their report into it. Run every command at the root of the project, inside a git
repository.

## 2. Write the baseline once

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint init
git add oxlint-baseline.json
```

You should see a line like this one:

```
✓ wrote oxlint-baseline.json: 42 entries, each with the reason `debt`
```

Each finding that the code has today becomes an entry in the baseline, and each entry gets the reason `debt`. Commit the
file, because from now on it is the list of what the project accepts.

Only the maintainer should give an entry a reason other than `debt`. When the check compares the baseline against the
base branch, a changed reason counts as growth, in the same way as a new entry.

## 3. Check against the base

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
```

The check fails when the code has findings that the baseline does not list. It also fails when the baseline has grown
since `origin/main`, which happens when it gains a new entry, when a count goes up, or when an entry of debt gets a
different reason. So an agent cannot get past the check by adding an entry, and only the maintainer can raise the
baseline. [Against the base](against-the-base.md) explains how the comparison works.

## 4. Wire it into your scripts and CI

Add both commands to the scripts in `package.json`:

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

When a change fixes findings, run `npm run lint:prune`. It lowers each count in the baseline to the number that the code
still has, and it drops each entry whose count reaches zero. Pruning never adds an entry or raises a count, so the
baseline can only shrink.

## Next

- To let an agent do the setup, use the setup prompt on the home page and paste it into your coding agent.
- Each tool has its own page: [Oxlint](oxlint.md), [Knip](knip.md) and [TypeScript configuration](tsconfig.md).
- To make the code stricter than Oxlint's own rules allow, turn on the plugin that [Type escapes](type-escapes.md)
  describes. It reports the type claims that the compiler takes on trust, such as type predicates. When you turn it
  on, `holdline oxlint raise` accepts what the code already has, so the check refuses only what is new.
- [Why holdline](why.md) explains why it exists and what it does that other baselines do not.
