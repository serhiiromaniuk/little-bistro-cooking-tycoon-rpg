#!/usr/bin/env bash
# loop/usage.sh <claude|codex>: one line per usage limit: <window in minutes> <percent used> <reset, epoch seconds>
# Prints nothing when the numbers cannot be read; the loop then simply runs as usual.
set -uo pipefail
case "${1:-}" in
  claude) # a one-word request; the CLI reports the limits with every answer
    cd / && timeout 60 claude -p ok --model haiku --setting-sources project --tools "" --system-prompt "Reply: ok" \
      --no-session-persistence --output-format stream-json --verbose </dev/null 2>/dev/null |
      jq -r 'select(.type == "rate_limit_event").rate_limit_info.unifiedWindows // empty
        | (.five_hour | "300 \(.utilization * 100) \(.resetsAt)"), (.seven_day | "10080 \(.utilization * 100) \(.resetsAt)")' 2>/dev/null | tail -n 2 ;;
  codex) # written into its session files on every answer
    while IFS= read -r file; do
      line="$(jq -rc 'select(.payload.rate_limits.primary != null).payload.rate_limits | .primary, .secondary | select(. != null) | "\(.window_minutes) \(.used_percent) \(.resets_at)"' "$file" 2>/dev/null | tail -n 2)"
      [[ -n $line ]] && { echo "$line"; break; }
    done < <(find "${CODEX_HOME:-$HOME/.codex}/sessions" -name '*.jsonl' -mtime -7 -printf '%T@ %p\n' 2>/dev/null | sort -rn | cut -d' ' -f2- | head -n 40) ;;
  *) echo "usage: loop/usage.sh <claude|codex>" >&2; exit 2 ;;
esac
exit 0
