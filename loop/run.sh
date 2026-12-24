#!/usr/bin/env bash
# Alternating agent loop: Claude, Codex, Claude, ... One fresh agent per turn.
# State lives in loop/PROGRESS.md and git. The turn order survives restarts.
#
#   loop/run.sh                 10 turns, automatic permission review
#   loop/run.sh 40              40 turns
#   loop/run.sh 40 --yolo       no permission checks or sandbox for either agent
#   loop/run.sh --start codex   choose who goes first
#   loop/run.sh --no-push       keep commits local
#
# Env: CLAUDE_MODEL (opus), CLAUDE_EFFORT (high), CODEX_MODEL (your Codex config),
#      TURN_TIMEOUT (90m), LIMIT_WAIT (1800 seconds)
# Exit: 0 done or turns used up, 1 failure, 2 usage, 3 blocked on the owner
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

turns=10 yolo=0 push=1 start=""
while (($#)); do
  case "$1" in
    --yolo) yolo=1 ;;
    --no-push) push=0 ;;
    --start) start="${2:-}"; shift; [[ $start == claude || $start == codex ]] || { echo "--start needs claude or codex" >&2; exit 2; } ;;
    -h | --help) sed -n '2,/^set /{/^set /d;s/^# \{0,1\}//;p}' loop/run.sh; exit 0 ;;
    *) [[ $1 =~ ^[1-9][0-9]*$ ]] || { echo "unknown argument: $1 (try --help)" >&2; exit 2; }; turns=$1 ;;
  esac
  shift
done

exec 9>"$(git rev-parse --git-path loop.lock)"
flock -n 9 || { echo "another loop is already running here" >&2; exit 1; }
trap 'echo; echo ">> interrupted; the next run reconciles leftovers"; exit 130' INT TERM

next_file="$(git rev-parse --git-path loop-next)"
agent="${start:-$(cat "$next_file" 2>/dev/null || echo claude)}"
other() { [[ $1 == claude ]] && echo codex || echo claude; }
mkdir -p loop/logs

run_agent() { # run_agent <agent> <log> <final message file>
  local cmd
  if [[ $1 == claude ]]; then
    # User settings are skipped so personal plugins and style hooks stay out of the loop.
    cmd=(claude -p --model "${CLAUDE_MODEL:-opus}" --effort "${CLAUDE_EFFORT:-high}"
      --setting-sources project,local --disallowedTools=ScheduleWakeup,CronCreate)
    if ((yolo)); then cmd+=(--dangerously-skip-permissions); else cmd+=(--permission-mode auto); fi
    timeout --foreground -k 30 "${TURN_TIMEOUT:-90m}" "${cmd[@]}" <loop/PROMPT.md >"$3" 2>"$2" 9>&-
  else
    cmd=(codex exec -o "$3")
    [[ -n ${CODEX_MODEL:-} ]] && cmd+=(-m "$CODEX_MODEL")
    if ((yolo)); then cmd+=(--dangerously-bypass-approvals-and-sandbox); else cmd+=(--approve-for-me); fi
    timeout --foreground -k 30 "${TURN_TIMEOUT:-90m}" "${cmd[@]}" - <loop/PROMPT.md >"$2" 2>&1 9>&-
  fi
}

check() { # the project's own gate, once T01 has created it
  [[ -f package.json ]] && jq -e '.scripts.check' package.json >/dev/null || return 0
  npm run check >"$1" 2>&1 9>&-
}

fails=0 waits=0
for ((i = 1; i <= turns; i++)); do
  base="loop/logs/$(date +%Y%m%d-%H%M%S)-$agent"
  before="$(git rev-parse HEAD)"
  echo ">> [$(date +%H:%M)] turn $i/$turns: $agent (log: $base.log)"
  : >"$base.final"
  why=""
  run_agent "$agent" "$base.log" "$base.final"
  rc=$?
  cat "$base.final"; echo
  marker="$(awk 'NF {l = $0} END {print l}' "$base.final" | grep -oE '<<LOOP:(CONTINUE|DONE|BLOCKED)>>')"

  if ((rc)); then why="exit code $rc"
  elif [[ -z $marker ]]; then why="no marker on the last line"
  elif [[ $marker == *CONTINUE* && $(git rev-parse HEAD) == "$before" ]]; then why="no commit"
  elif [[ -n $(git status --porcelain) ]]; then why="uncommitted files left behind"
  elif ! check "$base.check"; then why="npm run check failed (see $base.check)"
  fi

  agent="$(other "$agent")"
  echo "$agent" >"$next_file"

  if [[ -z $why ]]; then
    fails=0 waits=0
    if ((push)); then git push -q 9>&- || echo ">> push failed; commits stay local until the next push" >&2; fi
    case "$marker" in
      *DONE*) echo ">> all tickets done"; exit 0 ;;
      *BLOCKED*) echo ">> blocked: see \"Needs owner\" in loop/PROGRESS.md"; exit 3 ;;
    esac
    continue
  fi

  echo ">> turn failed: $why. Next: $agent" >&2
  if ((rc)) && tail -n 5 "$base.log" "$base.final" | grep -qiE 'usage limit|rate limit|hit your .*limit|too many requests|overloaded'; then
    # A limit costs no turn. The other agent takes over; wait only when both are limited.
    ((i--, waits++))
    if ((waits % 2 == 0)); then
      ((waits >= 24)) && { echo ">> both agents still limited, giving up" >&2; exit 1; }
      echo ">> both agents limited, waiting ${LIMIT_WAIT:-1800}s"
      sleep "${LIMIT_WAIT:-1800}"
    fi
  elif ((++fails >= 3)); then
    echo ">> 3 failed turns in a row, stopping" >&2
    exit 1
  fi
done
echo ">> $turns turns used; run again to continue with $agent"
