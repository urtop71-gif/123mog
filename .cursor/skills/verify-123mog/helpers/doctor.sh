#!/usr/bin/env bash
# Read-only check: is this verify-123mog instance worth driving?
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

fail() {
  echo "DOCTOR FAIL: $*" >&2
  exit 1
}

[[ -f "$VERIFY_STATE_FILE" ]] || fail "no state file at $VERIFY_STATE_FILE — launch first"
# shellcheck disable=SC1090
source "$VERIFY_STATE_FILE"

[[ "${DATABASE_URL:-}" == file:* ]] || fail "DATABASE_URL is not a local file: URL (${DATABASE_URL:-unset})"
[[ -f "$VERIFY_DB_PATH" ]] || fail "local DB missing at $VERIFY_DB_PATH"

pid="$(cat "$VERIFY_PID_FILE" 2>/dev/null || true)"
pid_is_alive "$pid" || fail "Next.js pid ${pid:-missing} is not running"

listeners="$(port_pids "$VERIFY_PORT" | tr '\n' ' ')"
[[ -n "${listeners// /}" ]] || fail "nothing is listening on port $VERIFY_PORT"
if [[ "$listeners" != *"unknown"* ]]; then
  tree_ok=0
  for lp in $listeners; do
    if [[ "$lp" == "$pid" ]]; then tree_ok=1; break; fi
    walk="$lp"
    for _ in 1 2 3 4 5 6 7 8; do
      parent="$(ps -o ppid= -p "$walk" 2>/dev/null | tr -d ' ')"
      [[ -z "$parent" || "$parent" == "0" || "$parent" == "1" ]] && break
      if [[ "$parent" == "$pid" ]]; then tree_ok=1; break; fi
      walk="$parent"
    done
    [[ "$tree_ok" == "1" ]] && break
  done
  [[ "$tree_ok" == "1" ]] || fail "port $VERIFY_PORT is not owned by verify pid $pid (listeners: $listeners)"
fi

login_html="$(curl -fsS "$VERIFY_BASE_URL/login")" || fail "GET $VERIFY_BASE_URL/login failed"
printf '%s' "$login_html" | grep -q 'data-testid="login-email"' || fail "login page is not usable (missing login-email handle)"

session_json="$(curl -fsS "$VERIFY_BASE_URL/api/auth/session")" || fail "GET /api/auth/session failed"
printf '%s' "$session_json" | grep -q '^{' || fail "session endpoint did not return JSON"

# Confirm the fake seed user exists. Read-only query against the local file DB.
user_count="$(
  cd "$VERIFY_REPO_ROOT"
  DATABASE_URL="file:${VERIFY_DB_PATH}" npx tsx "$SCRIPT_DIR/check-seed-user.ts"
)"
[[ "$user_count" == "1" ]] || fail "seed user verify.user@example.test not found (count=$user_count)"

gemini_state="unset"
if [[ -n "${GEMINI_API_KEY:-}" ]]; then
  gemini_state="present-in-shell-but-launch-unsets-unless-VERIFY_ALLOW_GEMINI=1"
fi

echo "DOCTOR OK"
echo "  url:     $VERIFY_BASE_URL"
echo "  pid:     $pid"
echo "  port:    $VERIFY_PORT (listeners: $listeners)"
echo "  db:      $VERIFY_DB_PATH"
echo "  user:    $VERIFY_EMAIL"
echo "  gemini:  $gemini_state"
