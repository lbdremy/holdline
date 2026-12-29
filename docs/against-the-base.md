# Holding a baseline against the base

This page is for a maintainer who wires holdline into CI and into phax, and for the agent that works in the project.

A baseline is meant to only shrink. The command `holdline <tool> check --base <ref>` compares the baseline in your
working copy with the one that is committed at `<ref>`, and it fails when the baseline grew. The command `prune --base
<ref>` starts from the baseline that is committed at that ref. Without a base, the next `check` would accept a baseline
that someone edited by hand and committed. The base is what makes the file shrink-only.

All of this applies in the same way to `oxlint`, `tsconfig` and `knip`.

## `--base` is required

In a git repository, the `check` and `prune` commands of all three tools take `--base <ref>`. When it is missing, they
refuse the call, exit with code 64 and name `--base <ref>` on stderr. Every wiring therefore says which base it uses.
`raise` takes no `--base`: it always starts from `HEAD` ([Raising a baseline](#raising-a-baseline)).

- `check` takes the base that it compares with, such as `--base origin/main`.
- `prune` takes the base that it starts from, such as `--base HEAD`.

```
$ { oxlint -f json . || true; } | holdline oxlint check
error: required option '--base <ref>' not specified
Run `holdline --help` for usage.
$? = 64
```

## Without git

Sometimes git cannot answer. The folder may be outside any work tree, as an exported tree or a Docker build context
without `.git` is, or git may not run at all. In both cases there is no base to read, and the commands behave as
follows:

- When `check` runs without `--base`, it does not compare with a base. Its answer then has no `base` and no `grown`.
  With `--json` it gives `noBase: "not-a-repository"`, or `noBase: "git-not-found"` when git does not run. The text ends
  with the line `– not compared with a base: not a git repository`, or with `git not found` in place of `not a git
  repository`, whether the check passes or fails.
- When `check` runs with `--base <ref>`, holdline refuses it with exit code 2 and reason `no-git`, and writes nothing.
  The message is ``✗ --base `origin/main`: not a git repository`` or ``✗ --base `origin/main`: git not found``.
- `prune` reads the baselines that are committed at the base and at `HEAD`, so it always needs git. Without git it is
  refused in the same way, whether `--base` is given or not.
- `raise` reads the baseline that is committed at `HEAD`, so it is refused in the same way (`no-git`).

Oxlint's `check` also reads git's list of files, whatever the base. So without git, when no `--base` is given, it is
refused because it cannot read that list, with reason `no-file-list`.

## What `check --base` compares

`check` reads the baseline file that is committed at the base and compares it with the baseline in your working copy. It
reads the base with `git` and only reads, so it writes no file, ref or index, and it never fetches. When the working
copy holds more than the base accepted, `check` fails with exit code 1. This table says what counts as growth for each
tool:

| Tool       | What is growth                                                                                                    |
| ---------- | ----------------------------------------------------------------------------------------------------------------- |
| `oxlint`   | an entry that the base does not have, a higher `count`, or `debt` relabelled as an exception                      |
| `knip`     | an entry that the base does not have, by file, type and name, or `debt` relabelled as an exception                |
| `tsconfig` | a configuration whose file the base lacks, an entry that the base's file does not have, or debt relabelled       |

TypeScript growth is judged on the named configuration's own file only, such as `tsconfig.test-baseline.json` for
`--project tsconfig.test.json`. Another configuration's file never enters it, so run one `check` per configuration.
When the base holds no file for the configuration, it is newly listed, and each of its entries is new. A base that holds
the single `tsconfig-baseline.json` that holdline 0.2.0 wrote is read per configuration, so `check --base` proves that a
[split](tsconfig.md#upgrading-from-020) added nothing.

Lowering a baseline never fails. A removed entry, a lower count and an exception relabelled as `debt` are all fine. An
agent may remove an entry, but it may never add one.

The growth is listed in the same answer as every other failure, so a single run shows everything that you need to fix:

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
$ tsc --showConfig -p tsconfig.test.json | holdline tsconfig check --project tsconfig.test.json --base origin/main
✗ grown since origin/main (3f2a1c9) — only the maintainer raises the baseline
  tsconfig.test.json  noUnusedLocals  new
  tsconfig.test.json  skipLibCheck    debt → exception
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

Every `check` names its base, whether it passes or fails. When nothing grew, the line of a passing check says so, as in
`✓ oxlint: nothing past the baseline (42 entries, 30 debt), nothing grown since origin/main (3f2a1c9)`. When a check
fails but nothing grew, it ends with the line `✓ nothing grown since origin/main (3f2a1c9)`.

When an entry grew in two ways, such as a higher count and debt that was relabelled, it is listed once for each way.
Only the maintainer raises a baseline, as [Raising a baseline](#raising-a-baseline) explains.

## A base with no file

When the base holds no baseline file, `check` reads an empty baseline, so every entry in the working copy is new. The
first commit of a baseline therefore fails `check --base` until that commit is on the base. For that reason, write the
first baseline on the base branch, as the sections below describe.

Sometimes holdline cannot read the base's baseline, because the file does not parse, comes from a newer holdline, or has
two entries for one key. In that case `check` exits with code 2 and gives no verdict, and it names the base and the
reason.

## What a clone must hold

The base must exist in the clone. When the ref names no commit, `check` stops with exit code 2 and reason
`base-unresolved`, and it says what to fetch:

```
$ { oxlint -f json . || true; } | holdline oxlint check --base origin/nope
✗ the base `origin/nope` names no commit. Fetch it, or name another with --base.
$? = 2
```

holdline never fetches. In GitHub Actions, `actions/checkout` fetches a single commit by default, so `origin/main` does
not exist in the clone. Fetch the full history instead:

```yaml
- uses: actions/checkout@v7
  with:
    persist-credentials: false
    fetch-depth: 0
```

With the full history, `refs/remotes/origin/main` exists in the checkouts of pull requests and of pushes alike. In a
phax run, the worktrees share the refs of the main checkout. So run `git fetch origin` in the main checkout, which makes
`origin/main` point at the tip of the base branch. If a gate step refuses with exit code 2, fetch and then run `phax
resume`.

## The ref is read as it is

`--base origin/main` means the commit that `origin/main` names, not the point where your branch left it. holdline looks
for no merge base, so after the base branch moves on, a branch that forked earlier compares with the new tip. To compare
with the point where the branch forked, pass that commit yourself:

```sh
holdline oxlint check --base "$(git merge-base origin/main HEAD)"
```

## In a git hook

`check` gives the same answer in a git hook as by hand, in a worktree and in a subfolder too. A hook that runs in a
worktree receives the variable `GIT_DIR` from git, and holdline ignores it, because it would make git look for the
project's files at the top of the repository.

In a `pre-commit` hook, holdline lists the files of the commit being made, because it keeps the `GIT_INDEX_FILE` that git
gives the hook.

If you keep a repository away from its files, set both `GIT_DIR` and `GIT_WORK_TREE`. holdline follows them when both are
set.

## Renamed files

The entries of `oxlint` and `knip` name a file, and for these two tools a file that moved keeps its entries. holdline
asks git which tracked files were renamed between the base and the working tree, using `git diff -M` with git's default
similarity of 50%. It then reads the base's entries under the new path, and the row of a grown entry ends with `renamed
from <old path>`. For Knip, the name of a `files` entry follows the file.

- holdline follows a move that git sees, whether it is staged or committed, such as `git mv src/core/read.ts
  src/core/load.ts`.
- holdline does not follow a plain `mv` that is not added yet, or a move whose content changed too much for git to call
  it a rename. The entries of such a file fail as new, loudly, until the move is staged, so they never pass silently.
- Entries that are left under the old path of a renamed file fail as new.

`tsconfig` follows no rename, because its keys are configurations and options, not paths. Paths are relative to the
folder that holdline runs in.

## On the base branch

When you work on a local `main`, `check --base origin/main` compares with the commit that `origin/main` names in your
clone. That commit is the last one that you fetched, not your `HEAD`. So when you raise the baseline in a commit on
`main` and have not pushed it, the raise counts as growth. `check --base origin/main` then fails, and so does every gate
that runs it, until you push the commit and fetch, so that `origin/main` points at it. Once `origin/main` is your
`HEAD`, only an uncommitted change to the baseline can be growth.

## Raising a baseline

An agent never adds an entry. Only the maintainer raises a baseline, with a reason for each entry, and lands it on the
base branch.

After you turn a rule on, make a Knip mode stricter or upgrade holdline to a stricter set of compiler options, the code
may have hundreds of findings past the baseline. Accept them with one command per tool, `holdline <tool> raise`, then
format the file as your project does, commit it and land it:

```
$ { oxlint --type-aware -f json . || true; } | holdline oxlint raise
✓ raised oxlint-baseline.json from HEAD (3f2a1c9): 2 added, 1 raised, the added with the reason `debt`
  src/cli/run.ts     no-console                    line        0 → 1, new
  src/core/io.ts     unicorn/prefer-node-protocol  diagnostic  0 → 4, new
  src/core/parse.ts  typescript/no-explicit-any    diagnostic  2 → 3
! no longer found, kept: a rule renamed or turned off? `prune` drops them once the raise is on the base
  src/legacy/old.ts  unicorn/no-process-exit       line        1 → 0
→ format oxlint-baseline.json as the project does; `check --base` reports the raise as grown until it lands on the base
  git commit -m 'chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised' -- oxlint-baseline.json
$ pnpm exec oxfmt oxlint-baseline.json
$ git commit -m 'chore(oxlint): raise oxlint-baseline.json, 2 added, 1 raised' -- oxlint-baseline.json
$ git push origin main   # the raise lands on the base; until then, check --base origin/main reports it as grown
```

Pipe into `raise` the same report you pipe into `check`, with the same flags but `--base`
([Oxlint](oxlint.md#accept-an-exception), [Knip](knip.md#accept-a-finding),
[TypeScript](tsconfig.md#accept-an-exception)).

- **It starts from `HEAD` and only adds.** The raise is the baseline committed at `HEAD` plus what the code has past it.
  It adds entries and, for Oxlint, raises counts. It never lowers, drops or relabels an entry, and keeps every reason.
- **An added entry's reason** is `debt`, or, for an Oxlint directive, the text it gives after ` -- `. With
  `--reason <text>`, every added entry takes that text. An empty or blank text exits 64.
- **It names what is gone.** An entry the code no longer has is kept and listed under a warning, since a rule may have
  been renamed or turned off. `prune` drops it once the raise is on the base.
- **It erases no edit of yours.** A baseline in your working copy that differs from `HEAD`'s is refused, exit 2, reason
  `baseline-modified`: commit it, or restore it. A file that already holds the raise, formatted or not, is not refused:
  it is left as it is. Only the baseline's contents are compared, never its bytes.
- **It writes the baseline and nothing else.** It never stages, commits or pushes. The `git commit` line it prints
  commits the baseline alone, whatever else is staged.
- **With nothing past**, it says that nothing was raised, still names what is gone, and prints no command.
- **For TypeScript, one `raise` per configuration.** Each writes its own file, so you need no commit between them.

A raise is growth until the base holds it: `check --base` reports every added or raised entry as grown. A pull request
that raises a baseline is therefore red in CI by design. The maintainer lands it either by pushing it directly to the
base branch, or by overriding the required check on that pull request. Once it is on the base, every branch that
rebases onto it passes.

`raise` changes nothing about who may raise a baseline. holdline writes no marker that `check` would accept. Keep
`raise` out of package scripts, CI and phax steps, and keep `*-baseline.json` a protected path.

To accept a single exception, you can still write its entry by hand, with its reason.

## Wiring

In holdline's own repository, `package.json` has these scripts:

```json
{
  "scripts": {
    "lint": "{ oxlint --type-aware -f json . || true; } | pnpm holdline oxlint check --base origin/main",
    "lint:prune": "{ oxlint --type-aware -f json . || true; } | pnpm holdline oxlint prune --base HEAD && oxfmt oxlint-baseline.json"
  }
}
```

In phax's `phax.json`, `prune` runs before the gate with `--base HEAD`, which is the phase's base. `check` runs in the
gate with `--base origin/main`, and `*-baseline.json` stays a protected path. The tool pages show each step:
[Oxlint](oxlint.md#in-a-phax-run), [TypeScript](tsconfig.md#in-a-phax-run), [Knip](knip.md#in-a-phax-run). The test
`wirings.test.ts` at the root holds these wirings to their spec.

## See also

- [Oxlint](oxlint.md), [TypeScript](tsconfig.md), [Knip](knip.md)
- [Formats](formats.md), which describes the `base`, `grown`, `grownConfigs`, `renamedFrom` and `raised` fields of the
  answers.
