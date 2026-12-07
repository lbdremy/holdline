> Retired 2026-12-07: phax 0.46.0 (`piped-writers`) runs a step's command as a pipe of two commands without a shell,
> so holdline keeps reading the report on stdin and spawns no tool. phax states that what runs from `node_modules` is
> protected by nobody and leaves `runsFrom` to the project. The wiring is shown in `docs/oxlint.md` and
> `docs/tsconfig.md` ("In a phax run"), and the `knip-baseline` spec shows Knip's.

`phax-protected-writer`: what holdline needs so that `holdline … prune` can run as a protected writer in a phax run,
the step phax trusts alone to rewrite a baseline. Two things phax 0.45.0 asks of such a step decide holdline's
command line and how a project installs it: a command phax runs without a shell, and the files the command runs
from, which phax protects.

## Why

Raised by phax's maintainer on 2026-12-04, while planning to replace phax's `scripts/lint-baseline.ts` and
`scripts/knip-baseline.ts` with holdline (ROADMAP: "phax uses holdline"). phax 0.45.0 shipped `gate-tolerances`
([docs/gate-profiles.md](https://github.com/lbdremy/phax/blob/main/docs/gate-profiles.md)): a project's gate only
reads, and what writes runs in `beforeGate` steps before it. A step that declares `protectedWrites` (the literal
files it alone may change, here the baseline) and `runsFrom` (the globs of the files its command runs from) is a
protected writer. phax runs it after the agent's turn, refuses it when it changes a protected path outside its
`protectedWrites`, commits its writes in a step commit of their own, and never lets the agent run its command. phax
today declares:

```json
{
  "id": "prune-lint",
  "command": "tsx scripts/lint-baseline.ts --prune",
  "protectedWrites": ["lint-baseline.json"],
  "runsFrom": ["scripts/lint-baseline.ts", "scripts/lintBaseline.ts"]
}
```

## What phax requires (0.45.0, do not reopen here)

1. **No shell.** phax splits a step's command on whitespace and runs the words; there is no pipe, redirection or
   quoting. `command` may be a list, run in order, stopping at the first non-zero exit. So
   `oxlint -f json . | holdline oxlint prune` cannot be a step's command, nor can `sh -c '…'`.
2. **`runsFrom` is required and names tracked files.** A writer declaring `protectedWrites` without `runsFrom` is
   refused, and a `runsFrom` glob that matches no tracked file at the run's base stops the run. Those files join the
   protected list: the agent may not change them.
3. **phax checks files only.** It never reads the baseline's content; prune's authority over the file is holdline's
   (see `prune-from-base`).

## The tensions

- **Who runs the tool.** Without a pipe, either holdline runs Oxlint or Knip itself (a command holdline spawns,
  with the arguments it is given or reads from a file), or the project keeps a tracked wrapper script that pipes the
  report into holdline and names the script in `runsFrom`. The first makes `holdline oxlint prune` a whole step on
  its own; the second keeps holdline stdin-only and puts a script back in every project.
- **What `runsFrom` protects when holdline is a dependency.** Its code lives in `node_modules`, untracked and
  ignored, so no `runsFrom` can name it. The candidates each lose something:
  - `pnpm-lock.yaml` (it pins holdline's version and integrity): the agent may then add or change no dependency at
    all.
  - `package.json`, when the step is a package script: the same loss, for a script line.
  - A tracked holdline configuration file (which tool to run, its arguments, the baseline's path): it protects what
    holdline is told to do, not the code that does it.
  - `pnpm dlx holdline@<exact version>` as the command, its version pinned in phax.json (protected with the config):
    the code comes from outside the worktree, at the cost of a download at a gate, the network, and the release age
    a project waits out; `runsFrom` still needs a tracked file.
- **The limit to state.** `node_modules` is outside every file-based protection already: phax's gate runs `oxlint`,
  `knip` and `tsx` from it today. holdline as a dependency opens no new door; the brief should say so rather than
  promise more.

## Open, for the spec's questions

- Whether holdline spawns the tool (`holdline oxlint prune` runs `oxlint -f json …` itself) or keeps reading the
  report on stdin, or both.
- Whether holdline has a configuration file, and whether it is the `runsFrom` a project declares.
- What `runsFrom` the docs recommend for a phax project, and the `phax.json` example they show (the step for
  `prune`, and `check` in the gate's `steps`).
- Whether phax itself should accept a writer whose code is outside the worktree (a `runsFrom` that may be empty
  when the command names a pinned package): a phax question, to raise there if holdline's answer needs it.

## Out of scope

- phax reading or judging a baseline's content.
- Loosening a baseline from a plan's declaration (phax's `gate-tolerances-loosening`).
