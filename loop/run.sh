#!/usr/bin/env bash
# Agent loop: one fresh headless agent per turn. State lives in loop/PROGRESS.md and git.
# The first open slice in PROGRESS.md picks the tier; with no open slice a planner
# reviews finished work and plans more.
# 50/50 rule: each finished turn is recorded in git notes (refs/notes/loop), and the next
# one goes to the agent with fewer in total, then fewer in that tier. A failed agent retries.
# While one agent is at its usage limit the other takes over; the count evens out afterwards.
#
#   loop/run.sh                 10 turns, automatic permission review
#   loop/run.sh 40              40 turns
#   loop/run.sh 40 --yolo       no permission checks or sandbox for either agent
#   loop/run.sh --split         show finished turns per tier and agent
#   loop/run.sh --no-push       keep commits local
#
# Env: TURN_TIMEOUT (90m), LIMIT_WAIT (1800 seconds)
# Exit: 0 done or turns used up, 1 needs the controller, 2 usage, 3 blocked on the owner
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

# Claude aliases follow new releases. Codex has no aliases: update those names by hand.
declare -A model=(
  [plan-claude]=opus     [plan-codex]=gpt-6.2-sol
  [hard-claude]=opus     [hard-codex]=gpt-6.2-sol
  [worker-claude]=sonnet [worker-codex]=gpt-6.1-terra
  [simple-claude]=haiku  [simple-codex]=gpt-6-luna
)
declare -A effort=([plan]=high [hard]=high [worker]=high [simple]=medium)

tally() { git notes --ref=loop list 2>/dev/null | cut -d' ' -f1 | xargs -r -n1 git cat-file -p; } # "<tier> <agent>" lines
count() { tally | grep -cE "$1"; }
split() {
  local t
  echo ">> finished turns, claude/codex: $(count ' claude$')/$(count ' codex$')$(for t in plan hard worker simple; do printf ', %s %s/%s' "$t" "$(count "^$t claude$")" "$(count "^$t codex$")"; done)"
}
other() { [[ $1 == claude ]] && echo codex || echo claude; }
next_agent() { # next_agent <tier>: fewer finished turns in total, then fewer in the tier
  local d=$(($(count ' claude$') - $(count ' codex$')))
  ((d == 0)) && d=$(($(count "^$1 claude$") - $(count "^$1 codex$")))
  ((d > 0)) && echo codex || echo claude
}

turns=10 yolo=0 push=1
while (($#)); do
  case "$1" in
    --yolo) yolo=1 ;;
    --no-push) push=0 ;;
    --split) split; exit 0 ;;
    -h | --help) sed -n '2,/^set /{/^set /d;s/^# \{0,1\}//;p}' loop/run.sh; exit 0 ;;
    *) [[ $1 =~ ^[1-9][0-9]*$ ]] || { echo "unknown argument: $1 (try --help)" >&2; exit 2; }; turns=$1 ;;
  esac
  shift
done

exec 9>"$(git rev-parse --git-path loop.lock)"
flock -n 9 || { echo "another loop is already running here" >&2; exit 1; }
trap 'echo; echo ">> interrupted; the next run reconciles leftovers"; exit 130' INT TERM
trap 'sweep; split' EXIT

# Agents and gates run with LOOP_TURN set, so a server one of them left behind can be found and stopped.
leftovers() { grep -lzsx "LOOP_TURN=$$" /proc/[0-9]*/environ | cut -d/ -f3; }
sweep() {
  local pids; pids="$(leftovers)"; [[ -n $pids ]] || return 0
  echo ">> stopping processes left behind: "$pids
  kill $pids 2>/dev/null; sleep 1
  pids="$(leftovers)"; [[ -z $pids ]] || kill -9 $pids 2>/dev/null
}
boxes() { grep -E '^ *- \[[ xX]\]' loop/PROGRESS.md; }
mkdir -p loop/logs

run_agent() { # run_agent <agent> <tier> <prompt file> <log> <final message file>
  local cmd m="${model[$2-$1]}" e="${effort[$2]}"
  if [[ $1 == claude ]]; then
    # User settings are skipped so personal plugins and style hooks stay out of the loop.
    cmd=(claude -p --model "$m" --effort "$e"
      --setting-sources project,local --disallowedTools=ScheduleWakeup,CronCreate)
    if ((yolo)); then cmd+=(--dangerously-skip-permissions); else cmd+=(--permission-mode auto); fi
    LOOP_TURN=$$ timeout --foreground -k 30 "${TURN_TIMEOUT:-90m}" "${cmd[@]}" <"$3" >"$5" 2>"$4" 9>&-
  else
    cmd=(codex exec -m "$m" --effort "$e" -o "$5")
    if ((yolo)); then cmd+=(--dangerously-bypass-approvals-and-sandbox); else cmd+=(--approve-for-me); fi
    LOOP_TURN=$$ timeout --foreground -k 30 "${TURN_TIMEOUT:-90m}" "${cmd[@]}" - <"$3" >"$4" 2>&1 9>&-
  fi
}

check() { # the project's own gate; planners run the browser tests
  [[ -f package.json ]] && jq -e .scripts.check package.json >/dev/null || return 0
  LOOP_TURN=$$ timeout --foreground -k 30 20m npm run check >"$1" 2>&1 9>&-
}

declare -A limited=([claude]=0 [codex]=0) # when to try an agent again after a usage limit
fails=0 waits=0
for ((i = 1; i <= turns; i++)); do
  before_boxes="$(boxes)" || { echo ">> no checkboxes in loop/PROGRESS.md" >&2; exit 1; }
  slice="$(grep -m1 -E '^ *- \[ \] \[(simple|worker|hard)\]' <<<"$before_boxes")"
  if [[ -n $slice ]]; then
    tier="${slice#*- \[ \] \[}"; tier="${tier%%\]*}"
  elif grep -qE '^ *- \[ \]' <<<"$before_boxes"; then
    tier=plan
  else
    echo ">> all tickets done"; exit 0
  fi
  agent="$(next_agent "$tier")"
  ((limited[$agent] > EPOCHSECONDS)) && agent="$(other "$agent")"

  base="loop/logs/$(date +%Y%m%d-%H%M%S)-$tier-$agent"
  before="$(git rev-parse HEAD)"
  echo ">> [$(date +%H:%M)] turn $i/$turns: $tier, $agent ${model[$tier-$agent]} (log: $base.log)"
  if [[ $tier == plan ]]; then cat loop/PLAN.md loop/PROMPT.md
  else cat loop/BUILD.md; printf '\nYour slice:\n\n%s\n\n' "$slice"; cat loop/PROMPT.md; fi >"$base.prompt"
  # Claude Code adds its own co-author line; Codex has to be told.
  [[ $agent == codex ]] && printf '\n## Commit trailer\n\nEnd every commit message with a blank line and exactly this one co-author line:\n\nCo-Authored-By: Codex %s <noreply@openai.com>\n' "${model[$tier-codex]}" >>"$base.prompt"
  : >"$base.final"
  why=""
  run_agent "$agent" "$tier" "$base.prompt" "$base.log" "$base.final"
  rc=$?
  sweep
  cat "$base.final"; echo
  marker="$(awk 'NF {l = $0} END {print l}' "$base.final" | grep -oE '<<LOOP:(CONTINUE|BLOCKED)>>')"

  if ((rc)); then why="exit code $rc"
  elif [[ -z $marker ]]; then why="no marker on the last line"
  elif [[ $marker == *CONTINUE* && $(git rev-parse HEAD) == "$before" ]]; then why="no commit"
  elif [[ $marker == *CONTINUE* && $(boxes) == "$before_boxes" ]]; then why="no checkbox changed in loop/PROGRESS.md"
  elif [[ -n $(git status --porcelain) ]]; then why="uncommitted files left behind"
  elif ! check "$base.check"; then why="npm run check failed (see $base.check)"
  fi

  if [[ -z $why ]]; then
    fails=0 waits=0
    [[ $marker == *CONTINUE* ]] && { git notes --ref=loop add -m "$tier $agent" HEAD || exit 1; }
    if ((push)); then { git push -q && git push -q origin 'refs/notes/loop*:refs/notes/loop*'; } 9>&- || echo ">> push failed; commits stay local until the next push" >&2; fi
    [[ $marker == *BLOCKED* ]] && { echo ">> blocked: see \"Needs owner\" in loop/PROGRESS.md"; exit 3; }
    continue
  fi

  echo ">> turn failed: $why" >&2
  if ((rc)) && tail -n 5 "$base.log" "$base.final" | grep -qiE 'usage limit|rate limit|hit your .*limit|too many requests|overloaded'; then
    # A limit costs no turn. The other agent takes over; wait only when both are limited.
    ((i--, waits++))
    limited[$agent]=$((EPOCHSECONDS + ${LIMIT_WAIT:-1800}))
    if ((waits % 2 == 0)); then
      ((waits >= 24)) && { echo ">> both agents still limited, giving up" >&2; exit 1; }
      echo ">> both agents limited, waiting ${LIMIT_WAIT:-1800}s"
      sleep "${LIMIT_WAIT:-1800}"
      limited=([claude]=0 [codex]=0)
    fi
  elif ((++fails >= 2)); then
    echo ">> 2 failed turns in a row, handing over to the controller" >&2
    exit 1
  fi
done
echo ">> $turns turns used; run again to continue"
