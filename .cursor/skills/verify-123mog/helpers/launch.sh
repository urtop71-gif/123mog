#!/usr/bin/env bash
# Launch an isolated local 123mog instance for verification.
# Fresh libSQL file DB, migrations, fake seed user. Never touches Turso.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

assert_local_only

if [[ -f "$VERIFY_PID_FILE" ]] && pid_is_alive "$(cat "$VERIFY_PID_FILE")"; then
  echo "Refusing to launch: a verify-123mog instance is already running (pid $(cat "$VERIFY_PID_FILE")). Run cleanup first, or drive the existing instance after doctor." >&2
  exit 1
fi

existing_pids="$(port_pids "$VERIFY_PORT" | tr '\n' ' ')"
if [[ -n "${existing_pids// /}" ]]; then
  echo "Refusing to launch: port $VERIFY_PORT is already in use by pid(s) $existing_pids. This checkout drives one instance at a time." >&2
  exit 1
fi

if [[ ! -d "$VERIFY_REPO_ROOT/node_modules" ]]; then
  echo "node_modules missing. Run npm install in $VERIFY_REPO_ROOT first." >&2
  exit 1
fi

rm -rf "$VERIFY_RUN_DIR"
mkdir -p "$VERIFY_RUN_DIR" "$VERIFY_ARTIFACTS_DIR"

# Isolated env. Parent Turso / Gemini credentials are ignored unless the
# operator explicitly opts into a real Gemini call.
export DATABASE_URL="file:${VERIFY_DB_PATH}"
export NEXTAUTH_URL="$VERIFY_BASE_URL"
export NEXTAUTH_SECRET="${VERIFY_NEXTAUTH_SECRET:-+Q7v3kL9mN2pR5sT8uW1xY4zA6bC0dE=verify-local-only}"
if [[ "${VERIFY_ALLOW_GEMINI:-}" == "1" && -n "${GEMINI_API_KEY:-}" ]]; then
  echo "VERIFY_ALLOW_GEMINI=1 and GEMINI_API_KEY is set; AI meal input may call Gemini."
else
  unset GEMINI_API_KEY || true
  unset GEMINI_MODEL || true
fi

cd "$VERIFY_REPO_ROOT"

echo "Applying migrations to $DATABASE_URL"
npx prisma migrate deploy

echo "Seeding fake verification user and foods"
npx tsx "$SCRIPT_DIR/seed.ts" | tee "$VERIFY_RUN_DIR/seed.json"

echo "Starting Next.js on $VERIFY_BASE_URL"
# Bind localhost only. Do not inherit a production DATABASE_URL.
# New session so cleanup can stop the whole Next.js tree by process group.
setsid env \
  DATABASE_URL="$DATABASE_URL" \
  NEXTAUTH_URL="$NEXTAUTH_URL" \
  NEXTAUTH_SECRET="$NEXTAUTH_SECRET" \
  ${GEMINI_API_KEY:+GEMINI_API_KEY="$GEMINI_API_KEY"} \
  ${GEMINI_MODEL:+GEMINI_MODEL="$GEMINI_MODEL"} \
  npx next dev --hostname 127.0.0.1 --port "$VERIFY_PORT" \
  >"$VERIFY_LOG_FILE" 2>&1 < /dev/null &
echo $! >"$VERIFY_PID_FILE"

cat >"$VERIFY_STATE_FILE" <<EOF
VERIFY_PORT=$VERIFY_PORT
VERIFY_BASE_URL=$VERIFY_BASE_URL
VERIFY_DB_PATH=$VERIFY_DB_PATH
DATABASE_URL=$DATABASE_URL
VERIFY_PID=$(cat "$VERIFY_PID_FILE")
VERIFY_EMAIL=$VERIFY_EMAIL
EOF

echo "Waiting for a usable login page at $VERIFY_BASE_URL/login"
ready=0
for _ in $(seq 1 90); do
  if ! pid_is_alive "$(cat "$VERIFY_PID_FILE")"; then
    echo "Next.js exited during startup. Last log lines:" >&2
    tail -n 40 "$VERIFY_LOG_FILE" >&2 || true
    exit 1
  fi
  body="$(curl -fsS "$VERIFY_BASE_URL/login" 2>/dev/null || true)"
  if printf '%s' "$body" | grep -q 'data-testid="login-email"'; then
    ready=1
    break
  fi
  sleep 1
done

if [[ "$ready" != "1" ]]; then
  echo "App did not become usable at $VERIFY_BASE_URL/login. Last log lines:" >&2
  tail -n 60 "$VERIFY_LOG_FILE" >&2 || true
  exit 1
fi

echo "Ready: $VERIFY_BASE_URL  pid=$(cat "$VERIFY_PID_FILE")  db=$VERIFY_DB_PATH"
echo "Seed user: $VERIFY_EMAIL / $VERIFY_PASSWORD"
