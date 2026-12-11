# holdline

holdline keeps a baseline that an agent cannot grow. A baseline is a file in the repository that lists the findings you
have accepted from a linter or a dead-code finder, and each finding in it comes with its reason. holdline fails when the
code goes past that baseline, and it also fails when the file itself has grown compared with the git base. It reads the
tool's JSON report on stdin and never runs the tool itself.

```sh
pnpm add -D @lbdremy/holdline
```

You write the baseline once with `holdline <tool> init` and commit it. After that, you check every change against the
base branch with one of the commands below:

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

When the code no longer needs an entry, `holdline <tool> prune --base HEAD` removes it. Only the maintainer can add an
entry or raise one.

## Stricter code

Three settings make TypeScript code stricter, and holdline holds each of them against a baseline. The first is the
compiler's options, and holdline holds each `tsconfig.json` to the strictest set that it ships. The second is
Oxlint's own rules for `as`, the non-null `!` and `any`, which you turn on in `.oxlintrc.json`. The third covers the
constructs that also state a type the compiler takes on trust, such as type predicates and assertion functions. No
Oxlint rule reports them, so holdline ships an Oxlint plugin named `type-escapes`, which you load from
`@lbdremy/holdline/oxlint-plugin`. When you turn a stricter rule or option on, `holdline <tool> raise` accepts what the
code already has, and the check then refuses anything new.

**Docs:** The documentation is at [holdline.lesecretairedefernand.co](https://holdline.lesecretairedefernand.co). It
includes [Get started](https://holdline.lesecretairedefernand.co/get-started), [Why
holdline](https://holdline.lesecretairedefernand.co/why), a page for each tool, and a page on the [type-escapes
plugin](https://holdline.lesecretairedefernand.co/type-escapes).

Licensed under Apache-2.0.
