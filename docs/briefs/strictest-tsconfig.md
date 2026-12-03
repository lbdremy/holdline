`strictest-tsconfig`: holdline knows the strictest compiler options of the TypeScript a project runs, and holds a
project to them: it reads the configuration TypeScript resolves (`tsc --showConfig`) on stdin and fails when an option
is looser than the strictest, unless the looser option is an exception listed with its reason in a baseline that only
shrinks. `init` writes the strictest options into the project's `tsconfig.json`. The first of the "strictest
configurations" the roadmap calls for; Oxlint's configuration and holdline's own Oxlint plugin come later.

## Why

A baseline is strong only if the rules under it are many: a project that turns half of the compiler's checks off has
few findings to hold. The compiler's checks are the first of all, and the hardest to keep: each TypeScript release adds
some (`noUncheckedSideEffectImports` in 5.6, `erasableSyntaxOnly` and `libReplacement` in 5.8), `strict` turns none of
these on, and nothing tells a project that its configuration fell behind. holdline's own `tsconfig.json`, written on 3
December 2026 to be "at its strictest", already lacks `erasableSyntaxOnly`, and keeps `skipLibCheck: true`.

The configuration is also the second door an agent opens: protecting `tsconfig.json` (phax's protected paths) stops a
phase from loosening it, but not a maintainer's change that drops an option by mistake, and not a project without
phax. Held like a baseline, the file can only get stricter: a looser option is an exception with its reason, and an
exception is never added without the maintainer.

## The sources of the strictest set (read them; do not restate them)

- **phax's `tsconfig.json`** at `a5bbcf4`, which holdline's copies.
- **steme's TypeScript pack** (`steme-corpus/docs/corpus/02-product/steme-surface/target/in/typescript/`
  `guarantees-typescript/steme.guarantees.json`): `tsconfig.strict` (`strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`, and no configuration beneath the one that
  sets them overrides them), `tsconfig.declarations` (`declaration` and `isolatedDeclarations` for a library),
  `typescript.no-escape-hatch` (no explicit `any`, no `@ts-ignore` / `@ts-nocheck`).
- **phax's brief `type-escapes`** (`docs/briefs/type-escapes.md`, 2026-12-01): the escapes out of the type checker and
  the rules that refuse them; Oxlint's side, which this brief leaves to the Oxlint one, except where an option closes
  an escape.
- **steme's brief `typescript-soundness-holes`** (`steme-process/docs/briefs/typescript-soundness-holes.md`,
  2026-11-21), from the contract DSL work: what still breaks a type at run time once everything is on, measured on
  `tsc` 7.0.2. Its compiler set adds `erasableSyntaxOnly` (no `enum`: a numeric enum takes any number) and
  `skipLibCheck: false`; the holes it leaves to the linter or to a guarantee are out of this brief.

## Settled (do not reopen)

1. **TypeScript first.** Of the strictest configurations, the compiler's comes first; Oxlint's configuration and
   holdline's Oxlint plugin are briefs of their own, later.
2. **A pipe, never a wrapper**, as for the tools' reports: `tsc --showConfig -p <tsconfig> | holdline tsconfig check`.
   TypeScript 7 (`tsc` 7.0.2) prints the resolved configuration, `extends` chains included.
3. **The strictest set is the union of the four sources above**, each option traced to the source that asks for it:
   - the `strict` family (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`,
     `strictPropertyInitialization`, `strictBuiltinIteratorReturn`, `useUnknownInCatchVariables`, `alwaysStrict`);
   - `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`,
     `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`,
     `allowUnreachableCode: false`, `allowUnusedLabels: false`;
   - `verbatimModuleSyntax`, `isolatedModules`, `erasableSyntaxOnly`, `noUncheckedSideEffectImports`,
     `forceConsistentCasingInFileNames`, `skipLibCheck: false`;
   - for a project that emits declarations (a library): `declaration` and `isolatedDeclarations`;
   - and none of them weakened by a configuration that extends the one setting it.
4. **Exceptions are listed, with their reason.** A looser option stands only as an entry of a stamped baseline
   (`debt`, or a sentence saying why it stays), which only shrinks, as the tools' baselines do. An existing project
   adopts the set option by option. So this brief comes after `oxlint-baseline`, which brings the baseline's core.
5. **`init` writes.** It adds the missing options to the project's `tsconfig.json`, keeping its comments and its
   layout, and writes the exceptions' baseline for what the project cannot turn on yet. `tsconfig.json` is JSON with
   comments: a JSONC editor joins the runtime dependencies, named in the npm brief.

## Open questions

- **How the set follows TypeScript.** One set per TypeScript range, shipped with holdline and named in its answers; the
  TypeScript version read from the installed package or given on the command line. An option the running TypeScript
  does not know is not asked for.
- **Which configurations are checked.** A project has several (`tsconfig.json`, a build and a test variant): each piped
  in turn, or a list the baseline names; and how "weakened beneath" is read when only the resolved configuration is
  piped (the resolved one shows the effect, not which file lowered it).
- **A library or not.** How holdline knows a project emits declarations (`declaration` in the resolved configuration,
  `types` in `package.json`), so that `isolatedDeclarations` is asked of it.
- **Options outside the sources.** `libReplacement: false` (5.8), `checkJs` for a project with JavaScript: in the set,
  or proposed to the sources first.
- **Against the base branch.** Whether the check also fails when the configuration got looser than on the base branch,
  once `shrink-against-base` exists, or only against the strictest set and the exceptions.

## Out of scope

- The type errors the stricter options reveal: holding them is a baseline of the compiler's diagnostics, a brief of
  its own if wanted (`tsc` has no JSON report).
- What no compiler option closes, which `typescript-soundness-holes` lists: the Oxlint rules
  (`method-signature-style: "property"`, `use-unknown-in-catch-callback-variable`, `prefer-readonly-parameter-types`)
  and the guarantees for what no rule sees (hand-written predicates and assertion functions, overloads whose
  implementation is looser than their signature, `declare`, definite-assignment `!`, writable arrays, thrown errors).
  They go to the Oxlint configuration's brief and holdline's Oxlint plugin; the roadmap's plugin item names five of
  them and should gain the overloads and the definite-assignment `!`.
- Oxlint's configuration and other tools' configurations.
