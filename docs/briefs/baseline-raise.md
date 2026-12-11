`baseline-raise`: when the maintainer turns a rule on, `holdline <tool> raise` accepts what the code already has past
the baseline, in one command, without losing a reason. With `--commit`, it commits the raised baseline and nothing
else, so that the raise is one atomic, deliberate act.

## Why

A baseline only shrinks, and that is the point. But it has to grow once in a while, by the maintainer's hand: a rule
turned on in `.oxlintrc.json`, a stricter Knip mode, a compiler option holdline adds to the strictest set. Each makes
findings the code already had appear past the baseline, sometimes hundreds of them.

Today the maintainer has two ways to accept them, both bad:

- **By hand**, one entry per file, rule and kind (`docs/oxlint.md`, "Accept an exception"): fine for one exception,
  not for a rule that the code breaks in two hundred places.
- **Delete the baseline and run `init` again**, since `init` refuses a baseline that exists. Every reason the
  maintainer wrote is lost: `init` writes every entry as `debt`.

The entries a raise sees disappear matter more than the ones it adds. After a rule is turned on, an entry the code no
longer has points at a rule renamed or turned off by the same change, which the maintainer wants to see before
committing.

## What exists (read it; do not restate it)

- The commands: `src/core/{oxlint,knip,tsconfig}/init.command.ts` (refuses `baseline-exists`),
  `prune.command.ts` (starts from the baseline committed at the base, capped by `HEAD`'s, lowers, keeps every reason),
  `check.query.ts` (past, above, grown since `--base`). The shared logic: `src/core/baseline/` (`entries`, `prune`,
  `growth`, `compare`). The surfaces: `src/cli/{oxlint,knip,tsconfig}.command.ts` and `.render.ts`.
- The answers' contracts: `src/contracts/checkAnswer.ts`, `knipAnswer.ts`, `tsconfigAnswer.ts`, published at 0.1.0;
  0.2.0 is the opened version, and a change to a format goes through the release cycle (`docs/formats.md`, "Changing a
  format").
- The docs: `docs/oxlint.md`, `docs/knip.md`, `docs/tsconfig.md` ("Accept an exception"), `docs/against-the-base.md`
  ("Raising a baseline": a pull request that raises a baseline is red in CI by design).
- The git adapter: `src/adapters/system/git.ts`.

## Settled (do not reopen)

1. **One command per tool, `raise`**: `holdline oxlint raise`, `holdline knip raise`, `holdline tsconfig raise`, each
   reading the tool's report as `check` and `prune` do.
2. **It only adds.** Every finding past the baseline becomes an entry (or a higher count); every existing entry keeps
   its count and its reason. Lowering stays `prune`'s.
3. **It reports what the code no longer has** without removing it, as a warning that names each entry: a rule
   renamed or turned off shows here.
4. **`--commit` commits the raised baseline and nothing else**, opt-in. Without it, `raise` writes the file and
   commits nothing, as `init` and `prune` do.
5. **A raise stays red against the base.** `check --base origin/main` reports the raised entries as grown until the
   raise lands on the base branch: the maintainer pushes it to the base or overrides the check, deliberately. `raise`
   adds no way around it, no marker that `check` would accept.
6. **It does not change who can raise.** An agent that runs `raise` gains nothing: `check --base` refuses the growth
   in the gate and in CI, and in a phax run the baselines are protected paths.

## Open questions

- **What it starts from.** The baseline committed at `HEAD`, as `prune` does (so that an uncommitted edit is not
  silently kept or lost), or the working copy; what it does when the working copy's baseline differs from `HEAD`'s.
- **The reason of an added entry.** `debt` by default and `--reason <text>` for all of them, or a reason required.
- **`--commit`'s refusals and message.** What it refuses (a baseline with uncommitted changes, other staged changes,
  no git, a detached `HEAD`); its commit subject and body (the counts, the entries added, the rule or option turned
  on); whether it signs as the maintainer's git does.
- **Its exit code** when entries are no longer found: 0 with the warning, or non-zero unless a flag accepts it.
- **The answers.** A `raised` key beside `pruned`, its items (`added`, `raised`, `gone`), the stamps they take
  (0.2.0, through the release cycle).
- **The text.** The header line and the rows, the same for the three tools.
- **One pull request or three.** The ROADMAP's rule is one tool per pull request; `shrink-against-base` departed from it
  for a change that is the same for the three tools.

## Out of scope

- `check` and `prune`, their behaviour and answers.
- A raise that passes CI: a marker, an allow-list or a label that `check` would trust (settled 5).
- `init`, which still writes a baseline once.
