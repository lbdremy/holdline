`baseline-an-agent-cannot-grow`: holdline is a command line, published on npm, that holds a linter's or a
dead-code finder's accepted findings in a committed file, each with its reason, and fails when the code goes past
it. It reads the tool's JSON report on stdin and never runs the tool. What sets it apart from the suppressions the
linters ship: a reason per entry, the disable comments in the code counted with the findings, and a file that only
shrinks, checked against the git base so that an agent may remove an entry and never add one. Oxlint and Knip first.
This brief is the product's; the others settle each part.

## Why

A gate passes when the agent fixes the code, or when it switches off what the gate checks. Protecting the linter's
configuration closes the second door for the whole project; one line at a time it stays open: a
`// oxlint-disable-next-line` above an error makes the gate pass, and nothing tells the maintainer that a new one came
in. A baseline closes it: the accepted exceptions are listed in a file, and anything outside the file fails.

phax holds its own lint and dead-code findings that way since November 2026: `lint-baseline.json` (896 entries, 861 of
them `debt`) and `knip-baseline.json`, each checked by a small script of its own
([`scripts/lint-baseline.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/lint-baseline.ts),
[`scripts/knip-baseline.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/knip-baseline.ts)).
Those scripts only serve phax. holdline is them, extracted, for any repository.

## What already exists (2 December 2026)

- **ESLint** has bulk suppressions built in since 9.24: `--suppress-all` writes `eslint-suppressions.json`, counts per
  file and rule, `--prune-suppressions` drops what no longer fires. No reason per entry; nothing stops a run from
  suppressing more.
- **Oxlint** is adding the same: a documentation preview exists and pull requests are open (oxc #25093 applies a
  baseline, #26057 documents it, #28576 an opt-out, #27675 an option against inline configuration comments; issues
  #10549, #20990, #20991, #28386). Not shipped as of oxlint 1.96.0. Once it ships, plain counting is the linter's own.
- **oxlint-harness** (1.0.12, March 2026) and **mejora** (3.3.0, July 2026) count Oxlint's findings against a file;
  **betterer** (last release 2024), **eslint-seatbelt**, **eslint-ratchet** and **@rushstack/eslint-bulk** do it for
  ESLint.
- **knip-guard** (1.0.0, November 2025) baselines Knip's findings with `init`, `check` and `accept`. **Fallow**, a Knip
  alternative written in Rust, has identity baselines of its own.

None of them holds a reason per entry, counts the disable comments the code keeps, or refuses a baseline that grew
against the base branch. That is the niche: a baseline an agent cannot grow.

## Settled (do not reopen)

1. **A pipe, never a wrapper.** `oxlint -f json . | holdline oxlint check`. holdline reads a report and follows the
   tool's JSON format, not its command line; the user keeps their own flags. A report that does not match the format
   is refused with a non-zero exit, never read as "nothing found".
2. **A reason per entry.** `debt`, to be paid by a clean-up, or a sentence that says why the exception stays.
3. **The disable comments count.** A directive in the code is an exception like a finding, and the baseline holds it.
4. **The file only shrinks.** `prune` removes or lowers, `init` writes once and refuses when the file exists, nothing
   else writes the file.
5. **One package, two doors.** The command line (`bin: holdline`) and a library (`holdline/schemas`) that exposes
   the formats' schemas and parse functions without loading the command line.
6. **TypeScript, compiled to ESM, on npm.** No runtime TypeScript loader, no native binary of our own.
7. **Built from phax.** The baseline logic, the command library and the stamped formats are taken from phax and
   adapted, not rewritten.

## The other briefs, in the order they are done

1. `guardrails`: every check in place before the first line of code.
2. `boundaries`: the architecture, held by two configuration files.
3. `command-contracts`: phax's command library, copied.
4. `formats-and-stamps`: holdline's formats, versioned as phax's are.
5. `oxlint-baseline`: the first adapter.
6. `knip-baseline`: the second.
7. `shrink-against-base`: the check that the file did not grow.
8. `npm-release`: the package and its release.

## Out of scope

- Running the tools. holdline never spawns Oxlint or Knip.
- ESLint, Clippy and other tools: an adapter each, later, when someone needs one.
- A hosted service or a dashboard.
