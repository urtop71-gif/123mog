#!/usr/bin/env bash
# Tear down only the verify-123mog instance this skill started.
# Never kills by process name. Never deletes evidence under artifacts/.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

pid=""
if [[ -f "$VERIFY_PID_FILE" ]]; then
  pid="$(cat "$VERIFY_PID_FILE")"
fi

collect_descendants() {
  local root="$1"
  local queue=("$root")
  local seen=""
  local current children child
  while [[ ${#queue[@]} -gt 0 ]]; do
    current="${queue[0]}"
    queue=("${queue[@]:1}")
    [[ " $seen " == *" $current "* ]] && continue
    seen="$seen $current"
    children="$(pgrep -P "$current" 2>/dev/null || true)"
    for child in $children; do
      queue+=("$child")
    done
  done
  echo "$seen"
}

if [[ -n "$pid" ]]; then
  echo "Stopping verify-123mog process group/tree rooted at pid $pid"
  tree="$(collect_descendants "$pid")"
  # Prefer the session/process group created by launch (setsid).
  kill -TERM -- "-$pid" 2>/dev/null || true
  for member in $tree; do
    kill -TERM "$member" 2>/dev/null || true
  done
  for _ in $(seq 1 20); do
    still=""
    for member in $tree; do
      pid_is_alive "$member" && still="$still $member"
    done
    [[ -z "$still" ]] && break
    sleep 0.25
  done
  for member in $tree; do
    if pid_is_alive "$member"; then
      echo "pid $member still alive after SIGTERM; sending SIGKILL to that pid only"
      kill -9 "$member" 2>/dev/null || true
    fi
  done
  kill -KILL -- "-$pid" 2>/dev/null || true
else
  echo "No recorded verify-123mog pid to stop"
fi

# If the recorded parent already died, stop a leftover listener on OUR port
# only when it is a next-server started for this verification port.
if [[ -f "$VERIFY_STATE_FILE" ]]; then
  leftover="$(port_pids "$VERIFY_PORT" | tr '\n' ' ')"
  for lp in $leftover; do
    [[ "$lp" == "unknown" ]] && continue
    cmd="$(ps -o args= -p "$lp" 2>/dev/null || true)"
    if [[ "$cmd" == *next* ]]; then
      echo "Stopping leftover verify listener pid $lp on port $VERIFY_PORT"
      kill "$lp" 2>/dev/null || true
    fi
  done
fi

if [[ -d "$VERIFY_RUN_DIR" ]]; then
  rm -rf "$VERIFY_RUN_DIR"
  echo "Removed run dir $VERIFY_RUN_DIR"
fi

echo "Evidence kept under $VERIFY_ARTIFACTS_DIR"
if [[ -d "$VERIFY_ARTIFACTS_DIR" ]]; then
  find "$VERIFY_ARTIFACTS_DIR" -type f | sort || true
fi
