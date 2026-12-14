#!/usr/bin/env bash
# Static source scan for injection & unsafe-execution patterns.
#   - semgrep with the bundled ruleset when installed (deep)
#   - always: dependency-free grep checks for the repo's specific hazards:
#       * shell:true / string-interpolated exec  -> command injection
#       * eval / new Function                    -> arbitrary code execution
# Which part of the code may import what (where side effects live) is the
# boundaries' check, not this one.
#
# Usage: scripts/security/code-scan.sh
set -uo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
CHECK_NAME="code"
cd "$REPO_ROOT"
mkdir -p "$AUDIT_OUT_DIR"

head1 "Static source scan (injection & unsafe execution)"

# The folders the scan reads, those of src, scripts and tests that exist: GNU grep
# exits 2 on a missing operand even when it matched, which the checks below would
# read as "nothing found".
SRC_GLOB=()
for dir in src scripts tests; do
  [[ -d "$dir" ]] && SRC_GLOB+=("$dir")
done

# gnu/bsd grep both support -rnE; -I skips binaries. The patterns use only POSIX
# classes, so that GNU and BSD grep read them alike. It reads the folders above,
# and with none it matches nothing rather than reading stdin or the working
# directory (an empty array is never expanded, for macOS's bash 3.2 under set -u).
gg() {
  (( ${#SRC_GLOB[@]} > 0 )) || return 1
  grep -rnE -I "$@" "${SRC_GLOB[@]}" 2>/dev/null
}

# --- 1. command injection via shell interpretation ---------------------------
if m=$(gg 'shell:[[:space:]]*true' --include='*.ts' --include='*.js'); then
  while IFS= read -r line; do
    finding high "spawn/exec with shell:true" "$line — enables shell metacharacter injection; use array argv instead."
  done <<<"$m"
else
  ok "No 'shell: true' subprocess calls"
fi

# execSync / exec / execFileSync with an interpolated (\$ or \`) command string.
if m=$(gg '(execSync|exec)\([[:space:]]*[`"'"'"']?[^)]*[`$]\{' --include='*.ts' --include='*.js' \
        | grep -vE 'execFile'); then
  while IFS= read -r line; do
    finding high "Interpolated command string in exec()/execSync()" "$line — prefer execFile/spawn with an argv array."
  done <<<"$m"
else
  ok "No interpolated exec()/execSync() command strings"
fi

# --- 2. arbitrary code execution --------------------------------------------
if m=$(gg '(^|[^.[:alnum:]_])eval\(|new Function\(' --include='*.ts' --include='*.js'); then
  while IFS= read -r line; do
    finding high "Dynamic code execution (eval / new Function)" "$line"
  done <<<"$m"
else
  ok "No eval / new Function usage"
fi

# --- 3. semgrep (optional deep pass) ----------------------------------------
if have semgrep; then
  info "Running semgrep (p/javascript, p/typescript, p/command-injection)"
  semgrep --error --json --quiet --metrics=off \
    --config p/javascript --config p/typescript --config p/command-injection \
    --output "$AUDIT_OUT_DIR/semgrep.json" ${SRC_GLOB[@]+"${SRC_GLOB[@]}"} >/dev/null 2>&1 || true
  if [[ -s "$AUDIT_OUT_DIR/semgrep.json" ]]; then
    n=$(grep -o '"check_id"' "$AUDIT_OUT_DIR/semgrep.json" | wc -l | tr -d ' ')
    if (( n > 0 )); then
      finding med "semgrep reported ${n} result(s)" "Triage $AUDIT_OUT_DIR/semgrep.json"
    else
      ok "semgrep: no findings"
    fi
  fi
else
  info "semgrep not installed (optional deep pass). Install: brew install semgrep"
fi

finish_check
