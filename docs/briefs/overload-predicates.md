`overload-predicates`: the type-escapes plugin reports a type predicate or an `asserts` written on an overload
signature, as it reports one written on a function with a body.

## Why

`no-type-predicate` and `no-assertion-function` report a `u is T` or an `asserts u is T` written as the return type of
a function with a body: the compiler trusts it and checks nothing. They skip a signature without a body, because a
function type, an interface member or an abstract method writes no predicate the compiler trusts; the function that
implements it does, and that one is reported.

An overload signature has no body either, so it is skipped too, yet it is the predicate the caller sees:

```ts
export function isFact(u: unknown): u is Fact;
export function isFact(u: unknown): boolean {
  return typeof u === "object" && u !== null;
}
```

The implementation returns `boolean` and is not reported; the signature above it narrows every caller on trust. The
code review of the `type-escapes-plugin` run found it (F1, 2026-12-11). It was kept and documented as a gap in
`docs/type-escapes.md`, "What the plugin does not do".

## What exists (read it; do not restate it)

- `src/cli/typeEscapes.composition.ts`: the four rules, `writtenWithBody`, the predicate rules.
- The samples under `src/cli/testing/typeEscapes/samples/noTypePredicate/` and `noAssertionFunction/` (`passes/` and
  `fails/`, `bodylessSignature.ts` among them), the tests that read them, the rule pages they generate
  (`pnpm gen:type-escapes-docs`, `docs/type-escapes/`), and `docs/type-escapes.md`.
- How Oxlint's JS plugins see an overload: a `TSDeclareFunction` beside the `FunctionDeclaration` of the same name; a
  class method overload as a `MethodDefinition` whose value has no body (`TSEmptyBodyFunctionExpression`).
- `docs/briefs/archive/type-escapes-plugin.md` and the release cycle's rule for a rule that reports more
  (`docs/release.md`).

## Settled (do not reopen)

1. A predicate or an `asserts` on an overload signature is reported by the rule that reports it on a function with a
   body: `no-type-predicate` or `no-assertion-function`. No new rule, no option.
2. A function type, an interface member, an abstract method and a `declare`d function (ambient, in a `.d.ts` or under
   `declare`) stay unreported, as today.
3. The plugin reads no types; what it decides, it decides from the syntax tree alone.
4. The gap's paragraph in `docs/type-escapes.md` goes; the release notes of the cycle say the two rules report more,
   so a baseline may need `holdline oxlint raise` after the upgrade.

## Open questions

- **Which signatures are overloads.** A `TSDeclareFunction` followed by an implementation of the same name in the same
  scope, and a class method signature followed by its implementation; what of an exported overload whose
  implementation is in another file (impossible in TypeScript, but say so), and of a signature in a namespace.
- **Where the diagnostic sits**: on each overload signature's predicate, one diagnostic each, as `no-ambient-value`
  counts each overload of a `declare function`.
- **The implementation's own return type**: when it also writes a predicate, it is already reported; whether the
  signatures above it then count too.

## Out of scope

- An overload whose implementation is looser than its signatures (it needs types).
- Any other rule of the plugin, and Oxlint's own rules.
