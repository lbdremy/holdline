# Holding a baseline against the base

For a maintainer wiring holdline into CI and phax, and for the agent working in the project.

A baseline only shrinks. `holdline <tool> check --base <ref>` compares the baseline in your working copy with the one
committed at `<ref>`, and fails when it grew. `prune --base <ref>` starts from the baseline committed there. Without
the base, a baseline edited by hand and committed would be accepted by the next `check`: the base is what makes the
file shrink-only.

This applies to `oxlint`, `tsconfig` and `knip` alike.

## `--base` is required

In a git repository, `check` and `prune` of the three tools take `--base <ref>`, and refuse a call without it: exit
64, naming `--base <ref>` on stderr. So every wiring says which base it uses.

- `check` takes the base it compares with: `--base origin/main`.
- `prune` takes the base it starts from: `--base HEAD`.

```
$ { oxlint -f json . || true; } | holdline oxlint check
error: required option '--base <ref>' not specified
Run `holdline --help` for usage.
$? = 64
```

## Without git

Where git does not answer, because the folder is in no work tree (an exported tree, a Docker build context without
`.git`) or git does not run, there is no base to read:

- `check` without `--base` runs without comparing with a base. Its answer has no `base` and no `grown`; `--json`
  gives `noBase: "not-a-repository"` (or `"git-not-found"`), and the text ends with the line
  `– not compared with a base: not a git repository` (or `git not found`), whether the check passes or fails.
- `check --base <ref>` is refused, exit 2, reason `no-git`, writing nothing:
  ``✗ --base `origin/main`: not a git repository``, or ``✗ --base `origin/main`: git not found``.
- `prune` reads the baselines committed at the base and at `HEAD`, so it always needs git: it is refused the same way,
  `--base` given or not.

Oxlint's `check` also reads git's list of files, whatever the base: without git it is refused for that list
(`no-file-list`) when no `--base` is given.

## What `check --base` compares

`check` reads the baseline file committed at the base (with `git`, read-only: it writes no file, ref or index, and
never fetches) and compares it with the baseline in your working copy. It fails, exit 1, when the working copy holds
more than the base accepted:

| Tool       | What is growth                                                                                           |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| `oxlint`   | an entry the base does not have; a higher `count`; `debt` relabelled as an exception                     |
| `knip`     | an entry the base does not have (by file, type and name); `debt` relabelled as an exception              |
| `tsconfig` | a configuration the base does not list; an entry the base's configuration does not have; debt relabelled |

TypeScript is judged on the whole file: whichever configuration `check` is piped, it compares every configuration of
`tsconfig-baseline.json` with the base's, so a configuration newly listed or an entry added for another configuration
fails the run that checks any of them.

Lowering never fails: a removed entry, a lower count, an exception relabelled as `debt` and a configuration
dropped are all fine. An agent may remove an entry and never add one.

Growth is listed in the same answer as every other failure, so one run shows everything to fix:

```
$ { oxlint --type-aware --report-unused-disable-directives-severity=error -f json . || true; } | holdline oxlint check --base origin/main
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  src/cli/run.ts     no-console                  line        0 → 1, new
  src/core/parse.ts  typescript/no-explicit-any  diagnostic  2 → 3
  src/legacy/old.ts  unicorn/no-process-exit     line        debt → exception
  src/core/load.ts   no-await-in-loop            diagnostic  2 → 3, renamed from src/core/read.ts
$? = 1
```

```
$ tsc --showConfig -p tsconfig.json | holdline tsconfig check --base origin/main
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  tsconfig.test.json                  new configuration
  tsconfig.test.json  skipLibCheck    new
  tsconfig.json       skipLibCheck    debt → exception
$? = 1
```

```
$ knip --production --strict --no-exit-code --reporter @lbdremy/holdline/knip-reporter |
    holdline knip check --report reports/knip-default.json --report - --base origin/main
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  src/cli/run.ts     exports  runLegacy         new
  src/core/parse.ts  exports  parseLegacy       debt → exception
  src/core/load.ts   files    src/core/load.ts  debt → exception, renamed from src/core/read.ts
$? = 1
```

Every `check` names its base, whether it passes or fails. When nothing grew, the passing line says so: `✓ oxlint:
nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)`. A check that fails with
nothing grown ends with the line `✓ nothing grown since origin/main (3f2a1c9)`.

An entry that grew in two ways (a higher count and relabelled debt) is listed once per way. Only the maintainer raises
a baseline: see [Raising a baseline](#raising-a-baseline).

## A base with no file

When the base holds no baseline file, `check` reads an empty baseline: every entry of the working copy is new. The
first commit of a baseline therefore fails `check --base`, until that commit is on the base. Write the first baseline
on the base branch (see below).

A base's baseline holdline cannot read (it does not parse, comes from a newer holdline, or has two entries for one
key) makes `check` exit 2, naming the base and why, with no verdict.

## What a clone must hold

The base must exist in the clone. A ref that names no commit stops `check` with exit 2, reason `base-unresolved`, and
says what to fetch:

```
$ { oxlint -f json . || true; } | holdline oxlint check --base origin/nope
✗ the base `origin/nope` names no commit. Fetch it, or name another with --base.
$? = 2
```

holdline never fetches. In GitHub Actions, `actions/checkout` fetches one commit by default, so `origin/main` does not
exist. Fetch the full history:

```yaml
- uses: actions/checkout@v7
  with:
    persist-credentials: false
    fetch-depth: 0
```

With the full history, `refs/remotes/origin/main` exists in pull-request and push checkouts alike. In a phax run, the
worktrees share the main checkout's refs: `git fetch origin` there so `origin/main` is the base branch's tip. If a
gate step refuses with exit 2, fetch, then `phax resume`.

## The ref is read as it is

`--base origin/main` is the commit `origin/main` names, not the point where your branch left it. After the base
branch moves on, a branch that forked earlier compares with the new tip. holdline looks for no merge base. To compare
with the point where the branch forked, pass one:

```sh
holdline oxlint check --base "$(git merge-base origin/main HEAD)"
```

## Renamed files

For `oxlint` and `knip`, whose entries name a file, a file that moved keeps its entries. holdline asks git which tracked
files were renamed between the base and the working tree (`git diff -M`, with git's default similarity of 50%), and
reads the base's entries under the new path. The grown row then ends with `renamed from <old path>`. For Knip, a
`files` entry's name follows the file.

- Followed: a move git sees, staged or committed (`git mv src/core/read.ts src/core/load.ts`).
- Not followed: a plain `mv` not yet added, or a move whose content changed too much for git to call it a rename. Its
  entries fail as new, loudly, until the move is staged. They never pass silently.
- Entries left under the old path of a renamed file fail as new.

`tsconfig` keys are configurations and options, not paths: it follows no rename. Paths are relative to the folder
holdline runs in.

## On the base branch

On a local `main`, `check --base origin/main` compares with the commit `origin/main` names in your clone: the last
one fetched, not your `HEAD`. A raise of the baseline committed on `main` but not pushed is therefore growth, and
`check --base origin/main` (with every gate that runs it) fails until the commit is pushed and `origin/main`, fetched,
points at it. Once `origin/main` is your `HEAD`, only an uncommitted change to the baseline can be growth.

## Raising a baseline

An agent never adds an entry. To accept a new exception, the maintainer raises the baseline, with the entry's reason,
and lands it on the base branch.

A pull request that raises a baseline is red in CI by design: its `check --base origin/main` compares with a base
that does not hold the entry yet, so it reports the entry as grown. The maintainer lands such a change either by
pushing it directly to the base branch, or by overriding the required check on that pull request.

Once the raise is on the base, the base accepts the entry: every branch that rebases onto it passes. Until then,
`check --base` fails for any branch that carries the entry.

## Wiring

`package.json`, in holdline's own repository:

```json
{
  "scripts": {
    "lint": "{ oxlint --type-aware -f json . || true; } | pnpm holdline oxlint check --base origin/main",
    "lint:prune": "{ oxlint --type-aware -f json . || true; } | pnpm holdline oxlint prune --base HEAD && oxfmt oxlint-baseline.json"
  }
}
```

In phax's `phax.json`, `prune` runs before the gate with `--base HEAD` (the phase's base) and `check` runs in the gate
with `--base origin/main`; `*-baseline.json` stays a protected path. The tool pages show each step:
[Oxlint](oxlint.md#in-a-phax-run), [TypeScript](tsconfig.md#in-a-phax-run), [Knip](knip.md#in-a-phax-run). The root
test `wirings.test.ts` holds these wirings to their spec.

## See also

- [Oxlint](oxlint.md), [TypeScript](tsconfig.md), [Knip](knip.md)
- [Formats](formats.md): the answers' `base`, `grown`, `grownConfigs` and `renamedFrom`.
