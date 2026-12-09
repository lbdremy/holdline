# holdline

A baseline an agent cannot grow. holdline holds a linter's or a dead-code finder's accepted findings in a committed
file, each with its reason, and fails when the code goes past it, or when the file grows against the git base. It reads
the tool's JSON report on stdin and never runs the tool.

```sh
pnpm add -D @lbdremy/holdline
```

Write a baseline once with `holdline <tool> init`, commit it, then check every change against the base branch:

## Oxlint

```sh
{ oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
```

## Knip

```sh
mkdir -p reports && rm -f reports/knip-default.json &&
  knip --no-exit-code --reporter @lbdremy/holdline/knip-reporter --output-file reports/knip-default.json &&
  knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
  holdline knip check --report reports/knip-default.json --report - --base origin/main
```

## TypeScript

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
```

An entry the code no longer needs is pruned with `holdline <tool> prune --base HEAD`; nothing adds or raises one but the
maintainer.

**Docs:** [holdline.lesecretairedefernand.co](https://holdline.lesecretairedefernand.co): [Get started](https://holdline.lesecretairedefernand.co/get-started),
[Why holdline](https://holdline.lesecretairedefernand.co/why), and each tool's page.

Licensed under Apache-2.0.
