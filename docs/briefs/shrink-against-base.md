`shrink-against-base`: `check` compares the baseline with the same file on the base branch and fails when it
grew: an entry the base does not have, a count above the base's, a reason changed from `debt` to an exception. A
change may then lower the baseline itself, an agent's included, and never raise it. New in holdline; phax does not
have it.

## Why

A baseline only works if what writes it is not what it checks. phax protects its baseline files: no run may change
them, so a phase that removes a disable comment leaves a stale entry that only the maintainer may prune, by hand,
after the run (phax's brief
[`gate-tolerances`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/briefs/gate-tolerances.md)
is about giving a run its own route for that). Every clean-up costs the maintainer a gesture.

Checked against the base, the file itself carries the rule: whoever edits it, a lower baseline passes and a higher one
fails. The agent prunes what it fixed in the same change; only a change the maintainer makes on the base branch
raises it. In CI, the same check holds for every pull request, from anyone.

## Settled (do not reopen)

1. **Part of `check`**, not a command of its own: when a base is known, the check compares with it too.
2. **Growth is:** a new entry, a higher count, a reason that went from `debt` to anything else (an exception is a
   decision; debt relabelled as one is growth).
3. **Lowering is free:** an entry removed, a count lowered, a reason that became `debt`.
4. **The base file is read from git** (`git show <base>:<path>`), upgraded to the current format if older, as any
   baseline is.

## Open questions

- **Which base:** a flag (`--base <ref>`), an environment variable, or the merge base with the default branch, found
  by holdline; what CI providers give (`GITHUB_BASE_REF`).
- **No base:** a first commit, a shallow clone without the base: fail, or check without it and say so.
- **A file renamed:** its entries appear new under the new name. Follow git's renames, or let the maintainer accept
  them.
- **The base branch itself:** on `main`, the base is the previous commit, or there is none.
- **A run through phax:** whether phax's protected paths still cover the baseline once this check exists, or whether
  the baseline leaves them so that a run may prune it.

## Out of scope

- Who may merge a change that raises the baseline: that is the repository's rules, not holdline's.
