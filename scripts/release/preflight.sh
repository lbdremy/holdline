#!/usr/bin/env bash
# What a release checks before it builds, publishes or deploys anything, run from the repository's root on the tagged
# commit: the tag names the manifest's version, no written format is stamped above it, and the version's upgrade notes
# exist (docs/releases/<version>.md), which the GitHub Release carries. Spec npm-release: §5.15, §5.16, §5.24.
#   bash scripts/release/preflight.sh v0.1.0
set -euo pipefail

tag="${1:-}"
fail() { echo "✗ $*" >&2; exit 1; }

[[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || fail "the tag '$tag' is not v<X.Y.Z>: nothing published"
version="${tag#v}"
manifest="$(node -p 'JSON.parse(require("node:fs").readFileSync("package.json", "utf8")).version')"
[ "$version" = "$manifest" ] || fail "tag $tag does not match package.json $manifest: nothing published"
echo "✓ tag $tag matches package.json $manifest"

# Each written format's JSON Schema names its stamp in its $id; none may be above the version released.
node - "$version" <<'NODE'
const { readdirSync, readFileSync } = require("node:fs");
const [version] = process.argv.slice(2);
const parts = (v) => v.split(".").map(Number);
const above = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
const stamped = /^https:\/\/unpkg\.com\/@lbdremy\/holdline@(\d+\.\d+\.\d+)\/json\/([a-z][a-z0-9-]*)\.schema\.json$/u;
const ahead = [];
for (const file of readdirSync("json").filter((f) => f.endsWith(".schema.json")).sort()) {
  const id = JSON.parse(readFileSync(`json/${file}`, "utf8")).$id;
  const match = typeof id === "string" ? stamped.exec(id) : null;
  if (match !== null && above(match[1], version)) ahead.push(`${match[2]} ${match[1]}`);
}
if (ahead.length > 0) {
  console.error(`✗ stamped above ${version}: ${ahead.join(", ")}: nothing published`);
  process.exit(1);
}
console.log(`✓ no format stamped above ${version}`);
NODE

notes="docs/releases/$version.md"
[ -s "$notes" ] || fail "$notes is missing or empty: the release commit carries the version's upgrade notes"
echo "✓ upgrade notes: $notes"
