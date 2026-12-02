`command-contracts`: holdline's command line is built on the command library phax uses: each command a contract
(its flags, its environment variables, the document it reads on stdin, the JSON it answers on stdout, its exit codes),
a runner that applies the contract, the usage spec and the reference documentation generated from the contracts.
Copied from phax, so that holdline answers an agent the way phax does.

## Why

holdline is called by agents and by CI more than by people. An agent reads `--help`, sends a document, parses the
answer and branches on the exit code; every one of these has to be stated and to hold. phax has done that work: its
library declares each command once, and its runner is proved by a conformance suite to apply what each command
declares. Copying it gives holdline the same answers from its first command.

## What phax has (read it; do not restate it)

All links are to phax at `a5bbcf4`.

- **The library:** [`src/cli/commandLibrary/`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/src/cli/commandLibrary/contract/index.ts),
  about 10,000 lines: `contract/` (what a command and a program are, the shapes of flags and arguments, the messages,
  the catalogue, the usage spec) and `commander/` (the runner on commander: stdin, JSON, undeclared options,
  suggestions, outcomes), with a conformance suite of about 4,700 lines.
- **What a command answers:** [`docs/json-output.md`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/json-output.md):
  answers on stdout, message lines on stderr, exit codes, contracts, documents read from a file or stdin, written
  files.
- **What is generated:** the usage spec, `phax.usage.kdl`
  ([`scripts/generate-usage-spec.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/generate-usage-spec.ts)),
  and the reference, `docs/cli/reference.md`, with the README's summary
  ([`scripts/docs-cli.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/scripts/docs-cli.ts)),
  each held fresh by a test.

## Settled (do not reopen)

1. **A copy, kept apart.** The library goes into a folder of its own, its conformance suite with it, changed only
   where holdline needs it. The library it was ported from is not published yet; when it is, holdline replaces the
   copy with the import.
2. **Effect and commander are runtime dependencies.** The library needs both.
3. **The comments name no other project.** The copy's comments that point to where it came from are rewritten.
4. **Generated, never written by hand:** `holdline.usage.kdl`, the reference and the README's summary, each with a
   test that fails when it is stale.

## The commands (to settle in each adapter's brief)

```
holdline oxlint check     < report.json
holdline oxlint prune     < report.json
holdline oxlint init      < report.json
holdline knip check       --report default.json --report production.json
```

## Open questions

- **What to leave out of the copy:** the parts phax needs and holdline does not (preflights, guards, completions).
- **`--json` by default or on request:** holdline's answers are short; phax's convention may be enough.

## Out of scope

- holdline's formats (`formats-and-stamps`).
- What each command does (`oxlint-baseline`, `knip-baseline`, `shrink-against-base`).
