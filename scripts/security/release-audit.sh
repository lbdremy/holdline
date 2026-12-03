# Release & distribution audit — what actually ships to users.
#   - npm publish surface: `npm pack` dry run, file list, no stray secrets/junk
#   - install lifecycle scripts, which run on every consumer's machine
#   - CI/CD hardening: are GitHub Actions pinned; are token scopes minimal
#   - provenance, once a release workflow exists
#
# Usage: scripts/security/release-audit.sh
set -uo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
CHECK_NAME="release"
cd "$REPO_ROOT"
mkdir -p "$AUDIT_OUT_DIR"

head1 "Release & distribution audit"

# --- 1. npm publish surface --------------------------------------------------
# The published package is the repository's root package.
if [[ -f "$REPO_ROOT/package.json" ]] && have npm; then
  info "npm pack --dry-run (published tarball contents)"
  packlist="$AUDIT_OUT_DIR/npm-pack-files.txt"
  npm pack --dry-run --json 2>/dev/null >"$AUDIT_OUT_DIR/npm-pack.json" || true
  npm pack --dry-run 2>&1 | sed -n 's/^npm notice[[:space:]]*//p' >"$packlist" || true
  # Flag anything sensitive that would be published.
  if grep -qiE '(\.env|\.pem|\.key|\.local\.|id_rsa|\.npmrc|node_modules)' "$packlist" 2>/dev/null; then
    finding high "Sensitive/unexpected files in npm publish surface" "Review $packlist"
  else
    ok "npm publish surface contains no obviously sensitive files"
  fi
  # Lifecycle scripts run on the consumer's machine at install time.
  if grep -qE '"(pre|post)?install"\s*:' "$REPO_ROOT/package.json"; then
    finding med "package.json defines an install lifecycle script" \
      "Install-time scripts execute on every consumer machine — confirm intent in package.json."
  else
    ok "package.json has no install/postinstall lifecycle scripts"
  fi
else
  info "npm or package.json missing — skipped publish-surface check"
fi

# --- 2. CI/CD hardening ------------------------------------------------------
wf_dir="$REPO_ROOT/.github/workflows"
if [[ -d "$wf_dir" ]]; then
  for wf in "$wf_dir"/*.yml "$wf_dir"/*.yaml; do
    [[ -f "$wf" ]] || continue
    base=$(basename "$wf")
    # Actions pinned to a mutable tag (vN) rather than a commit SHA.
    if grep -qE 'uses:\s+[^@]+@v[0-9]' "$wf"; then
      finding low "Actions in ${base} pinned to mutable tags, not SHAs" \
        "A compromised upstream tag re-points your CI. Pin third-party actions to a full commit SHA."
    fi
    # Overly broad token permissions.
    if grep -qE 'contents:\s*write' "$wf"; then
      finding info "${base} grants contents: write" "Expected for a release job; confirm least privilege."
    fi
    # curl | tar / curl | sh style installs (unpinned remote code).
    if grep -qE 'curl .*\|\s*(tar|sh|bash)' "$wf"; then
      finding low "${base} pipes a remote download straight into tar/sh" \
        "Unpinned remote fetch executed in CI (e.g. the usage CLI). Pin by version+checksum or vendor the tool."
    fi
  done
else
  info "No .github/workflows directory"
fi

# --- 3. package provenance ---------------------------------------------------
if [[ ! -f "$wf_dir/release.yml" ]]; then
  info "No release workflow yet — skipped the provenance check"
elif grep -qE 'provenance' "$wf_dir/release.yml"; then
  ok "Release workflow requests npm provenance (--provenance)"
else
  finding low "npm publish does not request provenance" "Add --provenance for supply-chain attestation."
fi

finish_check
