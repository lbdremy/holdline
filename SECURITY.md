# Security policy

## Reporting a vulnerability

Report it privately, through GitHub: the repository's **Security** tab, then **Report a vulnerability** ([direct link](https://github.com/lbdremy/holdline/security/advisories/new)). Please do not open a public issue for it.

Say which version you ran (`holdline --version`), what you did, what happened, and what an attacker could gain. A baseline file or a report that reproduces it helps most.

You get an acknowledgement within 7 days. holdline has one maintainer, so there is no promised date for the fix; you are kept informed until it ships, and credited in the advisory if you wish.

## Supported versions

Only the latest release. A fix ships in the next release, with no backport to older versions.

## Scope

In scope: the `holdline` npm package (its command line and the `@lbdremy/holdline/schemas` library) and the release workflow that publishes it.

Out of scope: a vulnerability in Oxlint or Knip themselves. Report it to their maintainers.

## Verifying what you install

The npm package is published from the release workflow with provenance: `npm audit signatures` checks it after an install.
