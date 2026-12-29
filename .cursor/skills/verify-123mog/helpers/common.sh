#!/usr/bin/env bash
# Shared paths and guards for verify-123mog helpers.
set -euo pipefail

VERIFY_SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERIFY_REPO_ROOT="$(cd "$VERIFY_SKILL_DIR/../../.." && pwd)"
VERIFY_RUN_DIR="$VERIFY_SKILL_DIR/.run"
VERIFY_ARTIFACTS_DIR="$VERIFY_SKILL_DIR/artifacts"
VERIFY_PORT="${VERIFY_PORT:-3100}"
VERIFY_BASE_URL="http://127.0.0.1:${VERIFY_PORT}"
VERIFY_DB_PATH="$VERIFY_RUN_DIR/verify.db"
VERIFY_PID_FILE="$VERIFY_RUN_DIR/next.pid"
VERIFY_STATE_FILE="$VERIFY_RUN_DIR/state.env"
VERIFY_LOG_FILE="$VERIFY_RUN_DIR/next.log"
VERIFY_EMAIL="verify.user@example.test"
VERIFY_PASSWORD="Verify1234"

is_remote_db_url() {
  local url="${1:-}"
  local lower
  lower="$(printf '%s' "$url" | tr '[:upper:]' '[:lower:]')"
  [[ -z "$lower" ]] && return 1
  [[ "$lower" == file:* ]] && return 1
  [[ "$lower" == libsql:* || "$lower" == http:* || "$lower" == https:* || "$lower" == postgres:* || "$lower" == postgresql:* || "$lower" == *turso* ]]
}

assert_local_only() {
  if is_remote_db_url "${DATABASE_URL:-}"; then
    echo "Refusing to run: DATABASE_URL looks remote (${DATABASE_URL}). Verification uses a local file: libSQL DB only." >&2
    exit 1
  fi
  if is_remote_db_url "${VERIFY_DATABASE_URL:-}"; then
    echo "Refusing to run: VERIFY_DATABASE_URL looks remote. Use a local file: URL." >&2
    exit 1
  fi
}

port_pids() {
  local port="$1"
  local found=""
  if command -v ss >/dev/null 2>&1; then
    found="$(ss -ltnp "sport = :$port" 2>/dev/null | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | sort -u)"
  fi
  if [[ -z "$found" ]] && command -v netstat >/dev/null 2>&1; then
    found="$(netstat -ltnp 2>/dev/null | awk -v p=":$port" '$4 ~ p"$" { split($7, a, "/"); if (a[1] ~ /^[0-9]+$/) print a[1] }' | sort -u)"
  fi
  if [[ -z "$found" ]] && command -v lsof >/dev/null 2>&1; then
    found="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  fi
  if [[ -z "$found" ]]; then
    # Last resort: TCP connect. Empty pid list still means "something accepted".
    if (echo >/dev/tcp/127.0.0.1/"$port") >/dev/null 2>&1; then
      found="unknown"
    fi
  fi
  printf '%s\n' "$found"
}

pid_is_alive() {
  local pid="${1:-}"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}
