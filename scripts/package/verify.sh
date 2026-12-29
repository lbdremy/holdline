#!/usr/bin/env bash
# The package as a dependent gets it: packs holdline, checks what the tarball holds and what its manifest declares,
# installs it into an empty project with nothing but npm, and runs every door from there, on the node found on the
# PATH (CI runs it on the floor engines.node declares). Run `pnpm build` first. Spec npm-release: §5.1-§5.7, §5.13,
# §5.18, §5.23. Spec type-escapes-plugin: §5.1, §5.11, §5.15.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
fail() { echo "✗ $*" >&2; exit 1; }
step() { echo "· $*"; }

# One node for the whole run: version managers (mise, nvm) resolve `node` per folder, and the run moves into temporary
# folders. The node found here, and the npm beside it, are put first on the PATH, where `#!/usr/bin/env node` looks.
node_dir="$(dirname "$(node -p process.execPath)")"
export PATH="$node_dir:$PATH"
step "node $(node --version), npm $(npm --version), from $node_dir"
# CI names the floor it means to test, so a PATH that resolves another node fails here instead of passing unseen.
if [ -n "${EXPECT_NODE:-}" ] && [ "$(node --version)" != "v$EXPECT_NODE" ]; then
  fail "node is $(node --version), the floor is v$EXPECT_NODE"
fi
[ -f "$root/dist/cli/main.js" ] || fail "no dist/: run pnpm build first"

# --- The tarball --------------------------------------------------------------------------------------------------
cd "$root"
# PACK_DIR keeps the tarball for the release to publish, the very file checked here.
pack_dir="${PACK_DIR:-$work}"
mkdir -p "$pack_dir"
npm pack --json --pack-destination "$pack_dir" > "$work/pack.json"
node - "$work/pack.json" <<'NODE'
const [{ filename, files }] = JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8"));
const allowed = (p) =>
  ["package.json", "README.md", "LICENSE"].includes(p) ||
  /^json\/[a-z][a-z0-9-]*\.schema\.json$/u.test(p) ||
  (p.startsWith("dist/") && /\.(js|d\.ts)$/u.test(p) && !/\.test\./u.test(p) && !/\/testing\//u.test(p));
const stray = files.map((f) => f.path).filter((p) => !allowed(p));
if (stray.length > 0) {
  console.error(`✗ the tarball holds files that do not ship:\n  ${stray.join("\n  ")}`);
  process.exit(1);
}
for (const needed of ["package.json", "README.md", "LICENSE", "dist/cli/main.js", "json/oxlint-baseline.schema.json"]) {
  if (!files.some((f) => f.path === needed)) {
    console.error(`✗ the tarball lacks ${needed}`);
    process.exit(1);
  }
}
console.log(`· ${filename}: ${files.length} files, all of them shipped code, schemas, manifest, README or licence`);
NODE
tarball="$pack_dir/$(node -e 'console.log(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))[0].filename)' "$work/pack.json")"

# --- An empty project installs it ---------------------------------------------------------------------------------
app="$work/app"
mkdir -p "$app"
cd "$app"
printf '{ "name": "dependent", "private": true, "type": "module" }\n' > package.json
npm install --no-audit --no-fund --loglevel=error "$tarball" > /dev/null
pkg="$app/node_modules/@lbdremy/holdline"
[ -d "$pkg" ] || fail "the tarball did not install as @lbdremy/holdline"

# --- The manifest ------------------------------------------------------------------------------------------------
node - "$pkg/package.json" <<'NODE'
const m = JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8"));
const problems = [];
const deps = Object.keys(m.dependencies ?? {}).sort().join(",");
if (deps !== "@lbdremy/command-contract,commander,effect,jsonc-parser,oxc-parser") problems.push(`dependencies are ${deps}`);
for (const script of ["preinstall", "install", "postinstall"]) {
  if (m.scripts?.[script] !== undefined) problems.push(`it runs a ${script} script`);
}
if (m.private !== undefined) problems.push("it is private");
if (m.publishConfig?.access !== "public") problems.push("publishConfig.access is not public");
if (m.engines?.node !== ">=22.12.0") problems.push(`engines.node is ${m.engines?.node}`);
if (m.homepage !== "https://holdline.lesecretairedefernand.co") problems.push(`homepage is ${m.homepage}`);
if (!String(m.repository?.url).includes("github.com/lbdremy/holdline")) problems.push("repository is not lbdremy/holdline");
if (m.bin?.holdline !== "./dist/cli/main.js") problems.push("bin.holdline is not ./dist/cli/main.js");
const doors = Object.keys(m.exports ?? {}).sort().join(",");
if (doors !== "./json/*,./knip-reporter,./oxlint-plugin,./schemas") problems.push(`exports are ${doors}`);
if (problems.length > 0) {
  console.error(`✗ the manifest: ${problems.join("; ")}`);
  process.exit(1);
}
console.log(`· the manifest: ${m.name} ${m.version}, five dependencies, node ${m.engines.node}, four exports and the bin`);
NODE
version="$(node -e 'console.log(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).version)' "$pkg/package.json")"

# --- The doors ---------------------------------------------------------------------------------------------------
answered="$("$app/node_modules/.bin/holdline" --version)"
[ "$answered" = "$version" ] || fail "holdline --version answered '$answered', the package is $version"
step "holdline --version: $answered"

node --input-type=module -e '
const schemas = await import("@lbdremy/holdline/schemas");
if (typeof schemas.parseDocument !== "function") throw new Error("schemas has no parseDocument");
const reporter = await import("@lbdremy/holdline/knip-reporter");
if (typeof reporter.default !== "function") throw new Error("knip-reporter has no default export");
const plugin = await import("@lbdremy/holdline/oxlint-plugin");
if (plugin.default.meta.name !== "type-escapes") throw new Error("oxlint-plugin is not named type-escapes");
const schema = import.meta.resolve("@lbdremy/holdline/json/oxlint-baseline.schema.json");
const { readFileSync } = await import("node:fs");
JSON.parse(readFileSync(new URL(schema), "utf8"));
console.log("· imports: @lbdremy/holdline/schemas, @lbdremy/holdline/knip-reporter (default), @lbdremy/holdline/oxlint-plugin (default), json/oxlint-baseline.schema.json");
'

# The library door's types: a strict project imports parseDocument and typechecks against the shipped declarations.
cat > tsconfig.json <<'JSON'
{ "compilerOptions": { "strict": true, "noEmit": true, "module": "NodeNext", "moduleResolution": "NodeNext",
  "target": "ES2022", "skipLibCheck": false, "types": [] }, "files": ["uses.ts"] }
JSON
cat > uses.ts <<'TS'
import { parseDocument } from "@lbdremy/holdline/schemas";

export const read = parseDocument('{"$schema":"https://unpkg.com/@lbdremy/holdline@0.1.0/json/oxlint-baseline.schema.json"}');
TS
"$root/node_modules/.bin/tsc" -p tsconfig.json || fail "a strict project does not typecheck against the shipped declarations"
step "types: parseDocument typechecks from the shipped declarations"

# --- The plugin, in Oxlint ---------------------------------------------------------------------------------------
# holdline's pinned Oxlint, as its tsc above, without --type-aware: the app has no oxlint-tsgolint.
cp "$root/src/cli/testing/typeEscapes/samples/probe.ts" "$app/probe.ts"
cat > .oxlintrc.json <<'JSON'
{
  "jsPlugins": ["@lbdremy/holdline/oxlint-plugin"],
  "rules": {
    "type-escapes/no-type-predicate": "error",
    "type-escapes/no-assertion-function": "error",
    "type-escapes/no-ambient-value": "error",
    "type-escapes/no-definite-assignment": "error"
  }
}
JSON
# Oxlint exits 1 on the errors it is meant to find; the report is judged below.
"$root/node_modules/.bin/oxlint" -f json probe.ts > "$work/oxlint.json" || true
node - "$work/oxlint.json" <<'NODE'
const text = require("node:fs").readFileSync(process.argv[2], "utf8");
let report;
try {
  report = JSON.parse(text);
} catch {
  console.error(`✗ Oxlint wrote no JSON report:\n${text}`);
  process.exit(1);
}
const codes = report.diagnostics.map((d) => String(d.code)).filter((code) => code.startsWith("type-escapes("));
const wanted = ["no-type-predicate", "no-assertion-function", "no-ambient-value", "no-definite-assignment"].map(
  (rule) => `type-escapes(${rule})`,
);
const problems = wanted
  .map((code) => [code, codes.filter((found) => found === code).length])
  .filter(([, count]) => count !== 1)
  .map(([code, count]) => `${code} reported ${count} times, expected once`);
problems.push(...codes.filter((code) => !wanted.includes(code)).map((code) => `${code} is not expected`));
if (problems.length > 0) {
  console.error(`✗ the plugin on the probe: ${problems.join("; ")}`);
  process.exit(1);
}
NODE
step "plugin: one diagnostic of each type-escapes rule on the probe, in holdline's Oxlint ($("$root/node_modules/.bin/oxlint" --version))"

# --- The command, on a fixture -----------------------------------------------------------------------------------
fixture="$work/fixture"
mkdir -p "$fixture/src"
cd "$fixture"
git init -q -b main .
printf 'export const one = 1;\n' > src/a.ts
report='{"diagnostics":[],"number_of_files":1,"number_of_rules":96,"threads_count":4}'
echo "$report" | "$app/node_modules/.bin/holdline" oxlint init > /dev/null
git add -A
git -c user.name=holdline -c user.email=holdline@example.invalid -c commit.gpgsign=false commit -q -m fixture
echo "$report" | "$app/node_modules/.bin/holdline" oxlint check --base HEAD \
  || fail "holdline oxlint check --base HEAD failed on a clean fixture"
grep -q '"https://unpkg.com/@lbdremy/holdline@' oxlint-baseline.json || fail "the baseline does not carry the scoped stamp"

echo "✓ the package installs, answers, lints and typechecks on node $(node --version)"
