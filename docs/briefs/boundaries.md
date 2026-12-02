`boundaries`: holdline's architecture (which part of the code may import which) is written in two configuration
files and checked by a gate of `phax.json` on the maintainer's machine, not by tests written by hand. The files name
the scopes and the concepts, and what each scope may import; the boundaries, the duties and the encapsulation are
deduced from them. No other guarantee is held there.

## Why

phax holds its architecture with tests written by hand
([`tests/unit/architecturalGuards.test.ts`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/tests/unit/architecturalGuards.test.ts)):
every new rule is code, and the file has to be a protected path so an agent cannot edit a rule to pass. Written as
configuration, a boundary is one line, read at a glance, and the checker deduces what it implies.

The boundary that matters most to holdline is the library's: `holdline/schemas` must load without the command line,
its parser or its runner, so that a reader of a baseline pays for nothing else.

## Settled (do not reopen)

1. **Two files, at the root:** `steme.package.json` (the unit's manifest: where each scope and concept lives) and the
   standard it names, `steme.standard.json`, in a small local package linked as a dev dependency (`link:`), its
   `packs` and `apply` empty. Only the vocabulary: the scopes, the concepts, the imports each scope allows.
2. **Run on the maintainer's machine only**, by a gate of `phax.json`; not in CI. A contributor's pull request is not
   checked for its boundaries; the maintainer's next run is.
3. **Both files are protected paths.**
4. **Nothing else in the repository describes the checker.** The files are configuration; the README and the
   documentation say nothing about them.

## A first cut of the scopes (to settle)

| scope | holds | may import |
|---|---|---|
| `contracts` | the schemas: holdline's formats, Oxlint's and Knip's reports; the `holdline/schemas` door | `effect` |
| `core` | the comparison, `prune`, the counts; pure | `contracts` |
| `adapters` | stdin, files, git, `oxc-parser` | `core`, `contracts`, `node:*` |
| `cli` | the commands, on the command library | all of the above |

## Open questions

- **Where the command library goes:** a scope of its own (it is a copy, to be replaced by an import) or inside `cli`.
- **The modules of `core`:** one per tool (`oxlint`, `knip`) and one shared (the baseline, the comparison), or one.
- **The tests:** beside the code or under `tests/`, and what they may import.

## Out of scope

- Any guarantee beyond the boundaries: no pack, no rule on how the code is written.
- Running the checker in CI.
