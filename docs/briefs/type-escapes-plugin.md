`type-escapes-plugin`: an Oxlint plugin of holdline's own, published in the package, that refuses the ways out of
the type checker no Oxlint rule refuses. holdline turns it on for itself first, then phax takes it.

## Why

A type is a claim the compiler checks. Oxlint already refuses most ways to make that claim unchecked, and holdline
turns them on: a narrowing `as` (`typescript/no-unsafe-type-assertion`), a non-null `!`, an `any` that flows, a
`@ts-ignore`. Some constructs pass unseen, because no linter has a rule for them:

- a user-defined type predicate, `(x): x is T`: the compiler believes the function's `boolean`, so a body that checks
  less than it claims narrows a value to a type it does not have. holdline has 34 of them today, tests included;
- an assertion function, `asserts x is T`, the same claim made by not throwing;
- an ambient value, `declare const x: T`, a value the compiler takes on trust;
- a definite-assignment `!` (`let x!: T`), a field or variable read before anything sets it;
- an overload whose implementation is looser than its signatures, which the compiler does not compare (ROADMAP, "The
  copy's remaining hidden assertions");
- an array type that can be written where nothing writes it, and a function that throws where the project answers
  with values.

Each is an assertion in another syntax. As with every other exception, a wanted one belongs in the baseline, with
its reason, where the maintainer accepts it by name, and not in the code where nobody counts it.

## What exists (read it; do not restate it)

- phax's brief `docs/briefs/type-escapes.md` (2026-12-01): the inventory of phax's escapes and the direction (refused
  by default, allowed by name; `as unknown` stays free; a wanted exception is not debt; predicates need a rule of
  their own, an Oxlint JS plugin or an architectural guard).
- holdline's `.oxlintrc.json` (every category on but `nursery`, with its exceptions), `AGENTS.md` ("No way out of
  the type checker"), and the Oxlint version `mise.toml` and `package.json` pin.
- How holdline counts a finding (`docs/oxlint.md`): a plugin's diagnostics are diagnostics of the report like any
  other, `<plugin>/<rule>`, and a directive that turns one off is an entry like any other.
- The package's exports (`package.json`: `./schemas`, `./json/*`, `./knip-reporter`), checked by
  `scripts/package/verify.sh`.
- The ROADMAP item "Strictest configurations, written by holdline", which this item splits out of.

## Settled (do not reopen)

1. **A JS plugin for Oxlint**, shipped in `@lbdremy/holdline` as an export of its own, so that a project turns it on
   in its `.oxlintrc.json` and holdline counts its findings as it counts every other rule's.
2. **holdline turns it on for itself**, in the same change, at its strictest. Each existing occurrence is fixed, or
   accepted in `oxlint-baseline.json` by the maintainer with its reason; none is silenced in the code.
3. **Refused by default, allowed by name**, as phax's brief says: every rule of the plugin is an error, and an
   exception is a baseline entry.
4. **After `baseline-raise`**, which gives a project that turns the plugin on the command that accepts what its code
   already has.
5. **Out of this item:** writing the strictest configuration of each tool (the ROADMAP item it splits from).

## Open questions

- **Which constructs the first release refuses.** All of the list above, or the predicates and assertion functions
  first, the others later; whether a rule needs the type checker (an overload's looseness, an array never written),
  and whether Oxlint's JS plugins can reach types at the pinned version.
- **What a predicate may still be.** Refused everywhere, or allowed when its body is a decoder's verdict (an Effect
  `Schema.is`), so that the common safe case needs no entry.
- **The rules' names and the plugin's.** The plugin name a `.oxlintrc.json` writes, and how its rules appear in the
  report and the baseline.
- **The export and its check.** The export path, and what `verify.sh` checks of it from an installed package (Oxlint
  loading it and refusing a probe file).
- **holdline's own occurrences.** Which of its 34 predicates are fixed, rewritten as decoders, or accepted, and by
  whom: a phase fixes code, only the maintainer accepts.
- **How phax takes it.** A dependency on `@lbdremy/holdline` it already has, and a change to its `.oxlintrc.json`,
  in a pull request of phax's own, after a holdline release.

## Out of scope

- The strictest configuration of each tool, and a command that writes it.
- Rules Oxlint already has: they are turned on in `.oxlintrc.json`, not rewritten.
- ESLint: the plugin is written for Oxlint; whether it also loads in ESLint is a later question.
