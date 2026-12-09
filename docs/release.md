# Releasing holdline

For the maintainer. A release publishes `@lbdremy/holdline` to npm from CI, with provenance and no npm token, then
deploys the docs site to https://holdline.lesecretairedefernand.co and writes the GitHub Release. It starts when a tag
`v<X.Y.Z>` is pushed (`.github/workflows/release.yml`).

## One-time setup, by hand

### npm: the trusted publisher

npm authenticates the release workflow through a trusted publisher (OIDC), configured on the package, and a trusted
publisher can only be configured on a package that exists. So `@lbdremy/holdline` needs one hand-published placeholder
before the first release. Logged in to npm (`npm login`), with npm ≥ 11.16:

```sh
PLACEHOLDER="$(mktemp -d)"
cat > "$PLACEHOLDER/package.json" <<'JSON'
{
  "name": "@lbdremy/holdline",
  "version": "0.0.0",
  "description": "Placeholder reserving the name; install a release instead",
  "license": "Apache-2.0",
  "repository": { "type": "git", "url": "git+https://github.com/lbdremy/holdline.git" }
}
JSON
(cd "$PLACEHOLDER" && npm publish --access public)
npm deprecate @lbdremy/holdline@0.0.0 "placeholder: install a release of @lbdremy/holdline"
npm trust github @lbdremy/holdline --file release.yml --repo lbdremy/holdline --allow-publish
```

Each command asks for a one-time password (`--otp=<code>`), or run them in a terminal where npm can open the browser to
authenticate. `--allow-publish` lets the workflow run `npm publish`. The first real version still comes from the tag,
with provenance. No npm token is stored anywhere.

### Cloudflare: the docs site

The DNS of lesecretairedefernand.co is at Cloudflare. No workflow creates a Cloudflare resource or a DNS record.

Creating a Worker needs the product-level Admin role, deploying an existing one only the Editor role for that Worker.
So the Worker is created once with your own login, and the release's token can deploy that one Worker and nothing else.

1. Create the `holdline-docs` Worker from a local checkout, logged in with your own account:

   ```sh
   pnpm dlx wrangler@4.168.0 login
   pnpm site:build
   pnpm dlx wrangler@4.168.0 deploy --config site/wrangler.jsonc
   ```

   It serves no `workers.dev` address and no preview URL (`site/wrangler.jsonc`): nothing answers until the domain is
   attached.

2. In the dashboard, attach the custom domain holdline.lesecretairedefernand.co to `holdline-docs` (Workers & Pages ›
   holdline-docs › Settings › Domains & Routes › Add › Custom domain). Attaching it creates the DNS record and the
   certificate.
3. Create an account API token (Manage account › Account API tokens › Create token) with one permission, **Workers ›
   Editor**, scoped to the Worker `holdline-docs`. Store it as the GitHub secret `CLOUDFLARE_API_TOKEN`, and the
   account id as `CLOUDFLARE_ACCOUNT_ID`, from a terminal so neither passes through anything else:

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN -R lbdremy/holdline
   gh secret set CLOUDFLARE_ACCOUNT_ID -R lbdremy/holdline
   ```

## Release process

1. On `main`, in a reviewed pull request: set `package.json`'s `version`, and write the version's upgrade notes in
   `docs/releases/<X.Y.Z>.md`. The GitHub Release carries them, and Dependabot and Renovate show them in the pull
   requests that bump holdline.
2. Once merged, tag the merge commit and push the tag:

   ```sh
   git tag -s v0.1.0 -m "holdline 0.1.0" && git push origin v0.1.0
   ```

3. The workflow runs, in order: the preflight (`scripts/release/preflight.sh`: the tag names the manifest's version, no
   format is stamped above it, the notes exist), `pnpm check:full`, the security audit, the site's build, the package's
   build and check (`scripts/package/verify.sh`), then `npm publish` with provenance, the site's deployment and the
   GitHub Release. Anything that fails before the publish publishes and deploys nothing; a failed publish leaves the
   served site as it was.
4. Check the release: `npm view @lbdremy/holdline@0.1.0`, `npm audit signatures` in a project that installed it, the
   site, and the GitHub Release.

## Redeploying the site

To ship a docs-only fix, or to deploy again after a Cloudflare failure, redeploy a released tag; nothing is published:

```sh
gh workflow run docs-deploy.yml -f tag=v0.1.0
```

## A failed release

A tag whose release failed before the publish can be deleted and pushed again once the cause is fixed:

```sh
git push --delete origin v0.1.0 && git tag -d v0.1.0
```

Once npm has published a version, that version is never published again: fix forward with the next one.
