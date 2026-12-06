`npm-release`: holdline is published on npm as `holdline`, compiled JavaScript (ESM) with its type declarations,
a `bin` for the command line and an export for the library, from a release workflow with provenance. Its runtime
dependencies are few and named. Taken from phax's release, without the binaries.

## Why

The tools holdline reads, Oxlint and Knip, are npm packages run from `node_modules/.bin`: whoever has them has Node.
`pnpm add -D holdline` fits their setup with nothing else to install, and `npx holdline` works without installing.
There is nothing to make faster: Oxlint and Knip do the work, holdline reads a report and writes a file.

A package others install in their CI is a supply-chain surface. What it depends on, who publishes it and from where,
must be visible and short.

## What phax has (read it; do not restate it)

All links are to phax at `a5bbcf4`.

- **The release:** [`docs/release.md`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/release.md),
  with the trusted publisher set once for the schemas package, and
  [`.github/workflows/release.yml`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/.github/workflows/release.yml).
- **The audit before a release:** `scripts/security/release-audit.sh`.
- **The package's exports checked:** `tests/behaviourCorpus/baseline/package-exports.json`.

## Settled (do not reopen)

1. **The name:** `holdline`, unscoped, free on npm on 2 December 2026.
2. **Compiled, not loaded:** `tsc` to ESM with declarations; no TypeScript loader at run time.
3. **Two doors:** `bin: { holdline }` and `exports: { "./schemas": … , "./json/*": … }`; the JSON Schemas shipped
   under `json/`, which the stamps' URLs point to.
4. **Runtime dependencies:** `effect`, `commander`, `oxc-parser`, `jsonc-parser`, and nothing else without a reason
   in this brief. `jsonc-parser` is the JSON-with-comments editor `holdline tsconfig init` writes a configuration with,
   keeping its comments and layout, and the parser `holdline tsconfig` reads the named configuration with; it is
   Microsoft's, the one VS Code uses, with no dependency of its own.
5. **Published from CI only,** by the trusted publisher, with provenance; never from a laptop.
6. **No binary of our own.** If an adapter for a tool outside npm (Clippy) comes one day, its distribution is decided
   then.

## Open questions

- **The Node floor:** the oldest maintained LTS, or what phax requires (26); what Effect and `oxc-parser` require.
- **`oxc-parser`'s weight** for a reader who only wants `holdline/schemas`: it is a native package. Kept in one
  package until a reader asks; then the schemas move to a package of their own.
- **The first version:** 0.1.0, and what makes 1.0.
- **The README:** the pipe for each tool, the commands, the comparison with the tools that exist, the upgrade notes
  per release.

## Out of scope

- A documentation site.
