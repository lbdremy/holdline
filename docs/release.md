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

1. Create a custom API token with one permission, **Account › Workers Scripts › Edit**, its account resources limited
   to the account that holds lesecretairedefernand.co, and no zone permission. It is all a deployment needs: the
   Worker serves no `workers.dev` address and no preview URL (`site/wrangler.jsonc`), and the custom domain is attached
   by hand. Store it as the GitHub secret `CLOUDFLARE_API_TOKEN`, and the account id as the secret
   `CLOUDFLARE_ACCOUNT_ID`, from a terminal so neither passes through anything else:

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN -R lbdremy/holdline
   gh secret set CLOUDFLARE_ACCOUNT_ID -R lbdremy/holdline
   ```

2. Create the `holdline-docs` Worker from a local checkout, logged in with your own account
   (`pnpm dlx wrangler@4.168.0 login`): `pnpm site:build`, then
   `pnpm dlx wrangler@4.168.0 deploy --config site/wrangler.jsonc`.
3. In the dashboard, attach the custom domain holdline.lesecretairedefernand.co to `holdline-docs` (Workers & Pages ›
   holdline-docs › Settings › Domains & Routes › Add › Custom domain). Attaching it creates the DNS record and the
   certificate.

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
