#!/usr/bin/env bash
# The local gate. Run before every push and paste the output in the pull request.
# It runs the steps .github/workflows/deploy-site.yml runs before a deploy, in game/. Hosted CI runs only on deploy,
# so this output is the record for a pull request.
# Usage: scripts/check.sh   (SKIP_INSTALL=1 skips npm ci when node_modules is current)
set -uo pipefail
cd "$(dirname "$0")/.."
fail=0
ok()   { printf 'ok    %s\n' "$1"; }
skip() { printf 'skip  %s\n' "$1"; }
bad()  { printf 'FAIL  %s\n' "$1"; fail=1; }

# Run one command quietly; show the end of its output only when it fails.
run() {
  local label="$1"; shift
  local out
  if out=$("$@" 2>&1); then ok "$label"; else bad "$label"; printf '%s\n' "$out" | tail -n 25; fi
}

for f in AGENTS.md CLAUDE.md; do
  if [ -f "$f" ]; then
    n=$(wc -l < "$f")
    [ "$n" -lt 150 ] && ok "$f is $n lines" || bad "$f is $n lines; keep it under 150"
  else
    bad "$f missing"
  fi
done
grep -qxE '[[:space:]]*@AGENTS\.md[[:space:]]*' CLAUDE.md 2>/dev/null && ok "CLAUDE.md imports AGENTS.md" || bad "CLAUDE.md does not import @AGENTS.md"

if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  cd game || { bad "game/ folder missing"; echo; echo "CHECKS FAILED"; exit 1; }
  if [ "${SKIP_INSTALL:-0}" = "1" ]; then skip "npm ci (SKIP_INSTALL=1)"; else run "npm ci" npm ci; fi
  for s in typecheck test build; do
    run "npm run $s" npm run "$s"
  done
  cd ..
else
  bad "node or npm is not installed"
fi

echo; [ $fail -eq 0 ] && echo "all checks passed" || echo "CHECKS FAILED"
exit $fail
