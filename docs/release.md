# Releasing holdline

For the maintainer. A release publishes `@lbdremy/holdline` to npm from CI, with provenance and no npm token, then
deploys the docs site to https://holdline.lesecretairedefernand.co and writes the GitHub Release. It starts when a tag
`v<X.Y.Z>` is pushed (`.github/workflows/release.yml`). `pnpm release:cut`, run on your machine, makes that tag.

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

## The cycle

Between two releases, `package.json` names the opened version: the one being prepared, never a released one. The checks
fail when it names a version tagged on another commit.

An opening starts the version's notes, `docs/releases/<X.Y.Z>.md`, with only their title. Write them for users, in pull
requests, during the cycle. The GitHub Release carries them, and Dependabot and Renovate show them in the pull requests
that bump holdline. Leave out the list of the formats that changed stamp: the cut appends it.

A format changed during the cycle takes the opened version as its stamp ([formats](formats.md#across-upgrades)).

## Cutting a release

On an up-to-date `main` with `docs/releases/0.2.0.md` written:

```sh
pnpm release:cut
```

It refuses, naming the condition, unless:

- `HEAD` is on `main`;
- the working tree is clean;
- `main` is level with `origin/main`, which it fetches;
- `v0.2.0` is tagged neither locally nor on `origin`;
- git can sign: configure `user.signingkey` and `gpg.format` as for `git tag -s`;
- the notes exist and hold more than their title.

The push goes straight to `main`, so your account must be allowed to bypass the branch's ruleset.

Then, in order, it:

1. locks the cycle's stamps in `history.lock.json`;
2. appends a `## Formats` section to the notes, when it locked at least one;
3. regenerates `json/`, `holdline.usage.kdl` and `docs/cli/reference.md`;
4. runs the preflight for `v0.2.0`, `pnpm check:full`, `pnpm audit:security`, `pnpm site:build`, `pnpm build` and the
   package verification (`scripts/package/verify.sh`);
5. commits `release: 0.2.0` and signs the tag `v0.2.0`;
6. pushes `main` and the tag in one atomic push;
7. opens 0.3.0, commits `release: open 0.3.0` and pushes `main`.

Between the checks' own output, it prints:

```
✓ on main, clean, level with origin/main; v0.2.0 is not tagged; tags can be signed
✓ notes: docs/releases/0.2.0.md
✓ froze oxlint-baseline 0.2.0 in history.lock.json
✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
✓ preflight v0.2.0, check:full, audit:security, site:build, build, package verification
✓ committed "release: 0.2.0", tagged v0.2.0 (signed)
✓ pushed main and v0.2.0: the release workflow publishes 0.2.0
✓ opened 0.3.0: package.json, docs/releases/0.3.0.md
✓ pushed main
```

When no format changed, the third line is `✓ froze nothing: every format is locked`.

The pushed tag starts the workflow. It runs the preflight, `pnpm check:full`, the security audit, the site's build, the
package's build and check, then `npm publish` with provenance, the site's deployment and the GitHub Release. Anything
that fails before the publish publishes and deploys nothing; a failed publish leaves the served site as it was.

Check the release: `npm view @lbdremy/holdline@0.2.0`, `npm audit signatures` in a project that installed it, the
site, and the GitHub Release.

## What a failed cut leaves

A cut exits 1 and says what failed.

| What failed                    | What is left                                                        |
| ------------------------------ | ------------------------------------------------------------------- |
| A precondition                 | Nothing changed.                                                    |
| Any later step before the push | Nothing committed, tagged or pushed. The working tree is as it was. |
| The push of `main` and the tag | Nothing on `origin`. The local commit and tag are removed.          |
| The opening, or its push       | The release is out. `main` is back at the release commit.           |

In the last case, finish with `pnpm release:open <next>`, the command the cut names, and commit the opening in a pull
request.

A check that changes a file the cut does not write fails the cut too: the release commit is exactly what was checked.

Interrupting a cut (Ctrl-C) skips this clean-up. Look at `git status`, `git log` and `git tag` before cutting again.

## Re-opening

The cut opens the next minor. To release something else, a patch or a major, re-open the cycle:

```sh
pnpm release:open 1.0.0
```

With 0.3.0 opened and `oxlint-baseline` changed during the cycle, it prints:

```
✓ package.json: 0.3.0 → 1.0.0
✓ docs/releases/0.3.0.md → docs/releases/1.0.0.md
✓ restamped oxlint-baseline 0.3.0 → 1.0.0 (src/contracts/frozen/oxlint-baseline/v1.0.0.ts)
  nothing committed: commit the opening in a pull request
```

It sets `package.json`'s `version` and moves the unreleased notes under the new version. Each unreleased stamp follows:
its module moves, and its format's definition is rewritten. It regenerates what derives from them, with the tools
`mise.toml` pins. It commits nothing.

It refuses, changing no file:

- a version that is not `X.Y.Z`, or not above every released tag of your clone;
- a patch while a format change is pending, since no format changes in a patch.

## The rehearsal

```sh
pnpm release:cut --rehearse
```

It rehearses the cut and the next opening in the working tree. It locks the stamps, completes the notes and
regenerates. It then runs the cut's checks on that state: the preflight, `pnpm check:full`, `pnpm audit:security`,
`pnpm site:build`, `pnpm build` and the package verification. Last, it opens the next minor and runs `pnpm typecheck`
and `pnpm test`. A check that would stop the cut, or a test that only holds until the next release, fails here instead
of on release day.

It makes none of the cut's git or notes checks, and a check that would stop the cut stops the rehearsal. A file a check
changes outside the cut's files fails it, as it would refuse the cut's commit. An uncommitted edit already in the tree
does not. It commits, tags and pushes nothing. It runs on a tree with uncommitted changes too, and puts back the files
it wrote. Interrupting it (Ctrl-C) skips that: look at `git status` before going on.

```
~ rehearsal of 0.3.0: no git check, no notes check, nothing committed, tagged or pushed
✓ froze nothing: every format is locked
✓ regenerated json/, holdline.usage.kdl, docs/cli/reference.md
✓ preflight v0.3.0, check:full, audit:security, site:build, build, package verification
✓ opened 0.4.0: package.json, docs/releases/0.4.0.md
✓ typecheck, test
✓ working tree as it was
```

A failed rehearsal exits 1. A check that fails prints its own output, and the rehearsal ends with:

```
✓ working tree as it was
✗ pnpm check:full failed (output above)
```

A check that changes a file outside the cut's files ends it with:

```
✓ put back the files it wrote; left in place: <file>
✗ the release checks failed: changed outside the cut's files: <file>
```

The rehearsal does not put that file back, since it did not write it: look at `git status`.

The `rehearsal` job of `.github/workflows/ci.yml` runs it on every pull request and push to `main`, beside the `ci`
job, with the same checks a local rehearsal runs and no switch that drops one. The `ci` job checks the pull request's
own state, the rehearsal job the state the cut would release: a failure there is a failure the cut would meet.
Reproduce it with `pnpm release:cut --rehearse`. A local rehearsal also meets what depends on the maintainer's machine,
which CI cannot.

## Redeploying the site

To ship a docs-only fix, or to deploy again after a Cloudflare failure, redeploy a released tag; nothing is published:

```sh
gh workflow run docs-deploy.yml -f tag=v0.1.0
```

## A failed release

For a workflow that fails after the tag is pushed.

When it failed before the publish and the cause is outside the tagged commit (a secret, the trusted publisher, an
outage), fix the cause, then delete the tag on `origin` and push it again:

```sh
git push --delete origin v0.2.0 && git push origin v0.2.0
```

When the fix needs a commit, or once npm has published, fix forward with the next version: the opened one, or a patch
through `pnpm release:open`. A published version is never published again.
