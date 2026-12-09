`npm-release`: holdline is published on npm as `@lbdremy/holdline`, compiled JavaScript (ESM) with its type
declarations, a `bin` named `holdline` for the command line and exports for the library, from a release workflow with
provenance. The same release serves the docs site at `holdline.lesecretairedefernand.co`. Its runtime dependencies are
few and named. Taken from phax's release, without the binaries.

## Why

The tools holdline reads, Oxlint, Knip and TypeScript, are npm packages run from `node_modules/.bin`: whoever has them
has Node. `pnpm add -D @lbdremy/holdline` fits their setup with nothing else to install, and
`npx @lbdremy/holdline` works without installing. There is nothing to make faster: the tools do the work, holdline reads
a report and writes a file.

A package others install in their CI is a supply-chain surface. What it depends on, who publishes it and from where,
must be visible and short.

## What exists (read it; do not restate it)

phax at `a5bbcf4`:

- **The release:** [`docs/release.md`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/docs/release.md),
  with the trusted publisher set once, and
  [`.github/workflows/release.yml`](https://github.com/lbdremy/phax/blob/a5bbcf47fa10ecbc7e9e085e6d3d9a3760470169/.github/workflows/release.yml),
  which also deploys `docs.phax.run` (an assets-only Cloudflare Worker, `site/wrangler.jsonc`, `docs-deploy.yml` to
  redeploy a tag by hand).
- **The audit before a release:** `scripts/security/release-audit.sh`.
- **The package's exports checked:** `tests/behaviourCorpus/baseline/package-exports.json`.

holdline on `main` (2026-12-09):

- `package.json`: `"private": true`, version `0.0.0`, no `engines`, no build script. `bin.holdline` and the exports
  `./schemas`, `./json/*` and `./knip-reporter` already point into `dist/`; `files` is `dist` and `json`.
  `tsconfig.build.json` compiles `src/` to `dist/`. `src/contracts/testing/builtPackage.ts` exists for tests of the
  built package.
- Runtime dependencies: `commander`, `effect`, `jsonc-parser`, `oxc-parser`. Their Node floors: `effect`
  `^20.19.0 || >=22.12.0`, `oxc-parser` `>=22.12.0`. `mise.toml` pins Node 26 for development.
- No `README.md`.
- The docs site: `pnpm site:build` writes `site/doc_build/` (Rspress, `site/rspress.config.ts`), with `llms.txt`, the
  share card and its tags already at `https://holdline.lesecretairedefernand.co`, and an install line and an agent's
  prompt on the home page. The ROADMAP item "The docs site's hosting" settles where it is served.

## What names the package today (measured on `main`, 2026-12-09)

The npm name `holdline`, free on 2 December, was taken on 4 December by an unrelated project (an MCP wrapper,
`holdline` 0.1.0-alpha.2). Everything that names the package says `holdline` and must change:

- **The stamps:** every written file's `$schema` is `https://unpkg.com/holdline@<stamp>/json/<format>.schema.json`
  (`src/contracts/stamp.ts`, which both writes and reads it). 144 occurrences: the three baselines at the root, the
  JSON Schemas under `json/`, the docs, and the tests. As they stand they would resolve to the other package.
- **The Knip reporter:** `holdline/knip-reporter`, in the code (`knipReporter.composition.ts`, the refusal messages),
  the docs, the CLI reference and `.oxlintrc.json`.
- **The docs site:** the install line, the agent's prompt, Get started.

No format has been published, so every stamp and name changes in place (formats-and-stamps: before the first release a
shape may change in place).

## Settled (do not reopen)

1. **The name:** `@lbdremy/holdline`, scoped under the maintainer's account as `@lbdremy/phax` is. The command stays
   `holdline` (`bin`). The product, the site and the repository keep the name holdline.
2. **Compiled, not loaded:** `tsc` to ESM with declarations; no TypeScript loader at run time.
3. **The doors:** `bin: { holdline }` and the exports `./schemas`, `./json/*` and `./knip-reporter`; the JSON Schemas
   shipped under `json/`.
4. **Runtime dependencies:** `effect`, `commander`, `oxc-parser`, `jsonc-parser`, and nothing else without a reason in
   this brief. `jsonc-parser` is the JSON-with-comments editor `holdline tsconfig init` writes a configuration with,
   keeping its comments and layout, and the parser `holdline tsconfig` reads the named configuration with; it is
   Microsoft's, the one VS Code uses, with no dependency of its own.
5. **Published from CI only,** by the trusted publisher, with provenance; never from a laptop.
6. **No binary of our own.** If an adapter for a tool outside npm (Clippy) comes one day, its distribution is decided
   then.
7. **The docs site is served at `holdline.lesecretairedefernand.co`,** whose DNS is at Cloudflare: an assets-only Worker
   serving `site/doc_build`, as phax serves `docs.phax.run`, deployed by the release; the custom domain is attached once
   by hand. `package.json`'s `homepage` points there.

## Open questions

- **Where a stamp points:** `https://unpkg.com/@lbdremy/holdline@<stamp>/json/<format>.schema.json` (served by npm's
  CDN from the published package, as today's URL means), or the docs site (`https://holdline.lesecretairedefernand.co/
  json/<stamp>/<format>.schema.json`), which the release would have to publish and keep for every stamp.
- **The Node floor:** `>=22.12.0`, what the dependencies require, or the oldest maintained LTS at release time, or 26,
  what holdline is developed on; and whether CI tests the floor.
- **The first version:** 0.1.0, and what makes 1.0.
- **The README:** what it holds, now that the site holds the docs: the pitch, the install, the pipe for each tool, and
  links; and the upgrade notes per release (here, on the site, or in GitHub Releases).
- **The release workflow:** on a tag or by hand; what it checks before publishing (`pnpm check:full`, the release audit,
  the packed package's contents and exports); and how the site's deployment follows a failed publish.
- **`oxc-parser`'s weight** for a reader who only wants `@lbdremy/holdline/schemas`: it is a native package. Kept in one
  package until a reader asks; then the schemas move to a package of their own (ROADMAP, later).

## Out of scope

- holdline holding itself through its published package instead of its source, and phax using holdline: later items
  of the ROADMAP, after this release.
- A package of its own for the schemas.
