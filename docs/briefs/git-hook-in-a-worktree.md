`git-hook-in-a-worktree`: run by a git hook, in a worktree and in a subfolder, holdline looks for its files at the top of
the repository. It fails on code that did not change.

## What happens

A repository has a project in `app/`, whose `pre-push` hook runs, from `app/`:

```sh
tsc --showConfig -p tsconfig.json | holdline tsconfig check --project tsconfig.json --base origin/main
```

By hand it passes. Run by the hook, on the same commit, it fails:

```
✗ grown since origin/main (68cda41) — only the maintainer raises the baseline
  tsconfig.json    new configuration
```

Found on 2026-12-29 with 0.4.0. It takes both a worktree made by `git worktree add` and a subfolder: from the main
checkout, or at the top of the repository, the same hook passes.

## Why

In a linked worktree, git gives its hooks `GIT_DIR`, and no `GIT_WORK_TREE`. Every git that the hook starts then takes
its working directory for the top of the work tree. `src/adapters/system/git.ts` runs git in the project's folder with the
environment as it came. In a small repository, from `app/`, with git 2.41:

| what holdline asks | by hand | in the hook of a worktree |
| --- | --- | --- |
| `git show <hash>:./tsconfig.json` | the file of `app/` | exit 128: there is no such file at the top |
| `git ls-files` | the files of `app/`, named from it | every file of the repository, named from the top |

So, from reading the code:

- `baselineAt` answers `missing`, and what the base had is taken for new.
- **When the top of the repository has a file of the same name, `baselineAt` reads that one, and says nothing.** A project
  is then compared with another project's baseline. It is the worst of the three: the check may pass.
- `gitFiles` gives other files than the project's. `renamesSince` may be off as well: it was not tried.

## What is wanted

The same answer by hand and in a hook, wherever the hook runs.

- A test makes a repository with a project in a subfolder, a worktree of it, and a real hook, and gets the same answers
  from `check` by hand and in the hook.
- Another has a file of the same name at the top, and checks that the project's own is read.

## Until then

In the hook, start holdline without the variable: `env -u GIT_DIR -u GIT_WORK_TREE pnpm check`.

## Open questions

1. **Which variables does holdline drop when it starts git?** Recommended: `GIT_DIR` and `GIT_WORK_TREE`, so that git
   finds the repository from the folder, as it does by hand. `git rev-parse --local-env-vars` lists the others.
2. **And `GIT_INDEX_FILE`?** Recommended: keep it. During `git commit -a`, or a commit of some files only, it names the index
   of the commit being made, which is what a `pre-commit` hook judges.
3. **What of someone who sets `GIT_DIR` on purpose**, for a repository kept away from its files? Dropping it leaves them
   with no repository found. Recommended: keep the variables when `GIT_WORK_TREE` is set too, since git then knows the top.
