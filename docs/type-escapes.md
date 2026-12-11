# Refusing the type escapes Oxlint does not see

This page is for a maintainer whose project Oxlint lints and holdline holds, and for the agent that works in that
project.

Oxlint has rules for `as`, the non-null `!`, `any` and the compiler's comments such as `@ts-ignore`. Other constructs
also state a type that the compiler takes on trust, and no Oxlint rule reports them. holdline ships an Oxlint plugin
named `type-escapes` that does. holdline counts its findings as it counts those of any other rule: the check refuses a
new one, unless your baseline accepts it by name, with its reason.

## What each rule reports

| Rule                                                                           | Reports                                                                         |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [`type-escapes/no-type-predicate`](type-escapes/no-type-predicate.md)           | A return type `x is T` or `this is T`, written on a function that has a body.   |
| [`type-escapes/no-assertion-function`](type-escapes/no-assertion-function.md)   | A return type `asserts …`, written on a function that has a body.               |
| [`type-escapes/no-ambient-value`](type-escapes/no-ambient-value.md)             | A value that is declared and not defined: with `declare`, or in a declaration file (`.d.ts`, `.d.mts`, `.d.cts`). |
| [`type-escapes/no-definite-assignment`](type-escapes/no-definite-assignment.md) | The `!` of `let x!: T` or of a class field `field!: T`.                         |

Each rule's page shows the forms that it refuses, what it says about each one, and how to write them without the escape.

The two predicate rules report nothing for a signature without a body, such as a function type or an interface member.
`no-type-predicate` also reports nothing for a predicate that you do not write yourself, because the compiler infers it
or a library function returns it. `no-ambient-value` reports nothing for a declaration of types only, such as an
interface or a module augmentation that holds only types. It reports an ambient function once per signature: a
`declare function` with two overloads counts as two diagnostics, so its baseline entry counts its signatures.

## Turn it on

The plugin comes with the package `@lbdremy/holdline`, from version 0.2.0 on. Name it under `jsPlugins` in your
`.oxlintrc.json`, and set each rule to `error`:

```json
{
  "plugins": ["typescript"],
  "jsPlugins": ["@lbdremy/holdline/oxlint-plugin"],
  "rules": {
    "typescript/no-unsafe-type-assertion": "error",
    "type-escapes/no-type-predicate": "error",
    "type-escapes/no-assertion-function": "error",
    "type-escapes/no-ambient-value": "error",
    "type-escapes/no-definite-assignment": "error"
  }
}
```

The lines to add are `jsPlugins` and the four `type-escapes/…` rules. Keep the rest of your configuration as it is.

The plugin needs nothing but Oxlint and the package. Its rules take no options. They read syntax only, never types, so
they report the same with or without `--type-aware`.

## Accept what your code has today

Once the rules are on, `check` fails on every construct that your code already has:

```
✗ past the baseline
  src/core/parse.ts  type-escapes/no-type-predicate  diagnostic  0 → 1
```

You can fix them all now, or accept them and pay them off later. To accept them, the maintainer runs `raise`:

```sh
{ oxlint --type-aware -f json . || true; } | holdline oxlint raise --reason "Written before the rule was on."
```

Pipe in the same Oxlint command, with the same flags, as the one that your `check` reads. For example, if your `check`
passes `--report-unused-disable-directives-severity=error`, pass it here too.

`raise` starts from the `oxlint-baseline.json` committed at `HEAD`, adds what is past it and writes the file. It commits
nothing. Read the entries, format the file, commit it with `.oxlintrc.json`, and land both on the base branch: see
[Raising a baseline](against-the-base.md#raising-a-baseline). Without `--reason`, the added entries take the reason
`debt`. If your project has no baseline yet, write one with
[`holdline oxlint init`](oxlint.md#write-the-baseline-once) instead.

## Remove a construct

An agent removes a construct and never adds an entry. A written predicate is trusted as soon as its body returns a
boolean, whatever the body checks:

```ts
function isFact(u: unknown): u is Fact {
  return typeof u === "object";
}
```

Write the check as a decoder, so that the predicate comes from the shape that it checks. With the `Schema` module of
the `effect` library, where `Fact` is a schema:

```ts
const isFact = Schema.is(Fact);
```

The plugin does not require `effect`: a predicate that another library's function returns is not reported either. In a
callback such as `ids.filter((id): id is number => id !== undefined)`, delete the return type, and TypeScript 5.5 or
newer infers the predicate. The [rule pages](#what-each-rule-reports) show the other forms.

Then lower the baseline and commit it with your fix:

```sh
{ oxlint --type-aware -f json . || true; } | holdline oxlint prune --base HEAD
```

As with `raise`, use the flags of your `check`. See [Prune after fixing code](oxlint.md#prune-after-fixing-code).

## Keep one

An accepted construct is an entry of `oxlint-baseline.json`, with its reason, and not a directive:

```json
{
  "file": "src/core/parse.ts",
  "rule": "type-escapes/no-type-predicate",
  "kind": "diagnostic",
  "count": 1,
  "reason": "The library's types do not say what its `isNode` checks."
}
```

A comment such as `// oxlint-disable-next-line type-escapes/no-type-predicate` is no way around the check. holdline
counts the comment as an exception of its own, which the check refuses unless the baseline holds it.

For a whole kind of file, such as the declaration files that a tool generates, turn the rule off in the `overrides` of
your `.oxlintrc.json`, and say why there:

```jsonc
{
  "overrides": [
    {
      // Generated from the API's description: nobody writes these by hand.
      "files": ["src/generated/**"],
      "rules": { "type-escapes/no-ambient-value": "off" }
    }
  ]
}
```

## Oxlint versions

The plugin's tests run on Oxlint 1.95.0. Oxlint's JS plugins are in alpha and do not follow semver, so another release
of Oxlint, even a minor or a patch one, can change how the plugin loads or what it reports. After you upgrade Oxlint,
read what `check` and `prune` say before you commit a lower baseline.

## What the plugin does not do

- It does not report `as`, the non-null `!`, `any` or the compiler's comments. Oxlint already has rules for them, such
  as `typescript/consistent-type-assertions`, `typescript/no-non-null-assertion`, `typescript/no-explicit-any` and
  `typescript/ban-ts-comment`. Turn those on in `.oxlintrc.json`.
- It does not report an overload whose implementation is looser than its signatures, or an array type that could be
  `readonly`. Both need types, which an Oxlint JS plugin cannot read.
- It does not report a type predicate or an `asserts` written on an overload signature, such as
  `function isFact(u: unknown): u is Fact;` above an implementation that returns `boolean`. The compiler trusts that
  signature as it trusts a written predicate, so review overloads that narrow by hand.
- It does not report a function that throws where your project answers with a value. That is your project's policy, and
  not a type escape.
- It takes no options and has no list of allowed names or files. Accept one occurrence in the baseline, and a kind of
  file in `overrides`.
- It does not write your `.oxlintrc.json`.
- It does not load in ESLint.

## See also

- [Holding Oxlint's findings with holdline](oxlint.md): `init`, `check`, `prune`, `raise` and the baseline's entries.
- [Holding a baseline against the base](against-the-base.md): why only the maintainer raises a baseline.
