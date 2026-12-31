#!/usr/bin/env bash
# Agent loop: one fresh headless agent per turn. State lives in loop/PROGRESS.md and git.
# The first open slice in PROGRESS.md picks the tier; with no open slice a planner
# reviews finished work and plans more.
# Share rule: 50/50 by taking turns, unless loop/SHARE sets another share. Each finished turn is recorded in git notes
# (refs/notes/loop), and the next one goes to the other agent. A failed agent retries.
# While one agent is at its usage limit the other takes over; nobody catches up afterwards.
# Extra turns: in the last hours before an agent's limit resets, quota left over (loop/usage.sh)
# goes into slices marked (free), each in its own clone next to the main turn. Finished work is rebased,
# checked and merged between main turns. Extra turns do not count towards the number asked for.
#
#   loop/run.sh                 10 turns, automatic permission review
#   loop/run.sh 40              40 turns
#   loop/run.sh 40 --yolo       no permission checks or sandbox for either agent
#   loop/run.sh --split         show finished turns per tier and agent
#   loop/run.sh --no-push       keep commits local
#   loop/run.sh --usage         show the limits and who would get extra turns now
#   loop/run.sh --stop          finish and merge the running turns, then stop (Ctrl-C drops them)
#
# Env: ONLY=codex|claude, TURN_TIMEOUT (90m), LIMIT_WAIT (1800 seconds), EXTRA=0 (no extra turns), LANES (their clones)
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
declare -A effort=([plan]=high [hard]=high [worker]=medium [simple]=medium)

tally() { git notes --ref=loop list 2>/dev/null | cut -d' ' -f1 | xargs -r -n1 git cat-file -p; } # "<tier> <agent>" lines
count() { tally | grep -cE "$1"; }
split() {
  local t
  echo ">> finished turns, claude/codex: $(count ' claude( extra)?$')/$(count ' codex( extra)?$')$(for t in plan hard worker simple; do printf ', %s %s/%s' "$t" "$(count "^$t claude( extra)?$")" "$(count "^$t codex( extra)?$")"; done), extra $(count ' extra$')"
}
other() { [[ $1 == claude ]] && echo codex || echo claude; }
next_agent() { # loop/SHARE "<Claude %> <commit>": hold that share of main turns since the commit
  local share since
  if [[ -f loop/SHARE ]]; then
    read -r share since <loop/SHARE
    git log --notes=loop --format=%N "$since..HEAD" | awk -v s="$share" 'NF == 2 {n++; c += $2 == "claude"} END {print c * 100 < s * (n + 1) ? "claude" : "codex"}'
    return
  fi
  # without the file: whoever did not finish the last recorded main turn; Claude starts
  [[ $(git log --notes=loop --format=%N | awk 'NF == 2 {print $2; exit}') == claude ]] && echo codex || echo claude
}

# How many extra turns an agent may run now: normally 0. In the last 2 hours of its 5-hour limit or
# the last 3 of its weekly one, 2 below 50% used (3 for Claude, which has the larger plan) and 1
# below 80%. The rest is for the main turns and
# the controller. The 5-hour limit does not count while the week is used up faster than it passes,
# because then nothing is lost at its reset.
spare() {
  "${USAGE:-loop/usage.sh}" "$1" | awk -v now="$EPOCHSECONDS" '
    { left = ($3 - now) / 60 }
    left <= 0 { next }
    $2 >= 80 { full = 1 }
    $1 <= 1440 { used = $2; if (left <= 120) soon = 1; next }
    { if (left <= 180) week = 1; else if ($2 > 100 * (1 - left / $1)) ahead = 1 }
    END { print full || !(week || (soon && !ahead)) ? 0 : 1 }'
}
usage() {
  local a
  for a in claude codex; do
    echo "$a: $("${USAGE:-loop/usage.sh}" "$a" | while read -r w u t; do printf '%s %.0f%% until %s; ' "$( ((w <= 1440)) && echo "$((w / 60))h" || echo week)" "$u" "$(date -d "@${t%.*}" '+%d.%m %H:%M')"; done)extra turns now: $(spare "$a")"
  done
}

turns=10 yolo=0 push=1
while (($#)); do
  case "$1" in
    --yolo) yolo=1 ;;
    --no-push) push=0 ;;
    --split) split; exit 0 ;;
    --usage) usage; exit 0 ;;
    --stop) kill -TERM "$(cat "$(git rev-parse --git-path loop.pid)")"; exit ;;
    -h | --help) sed -n '2,/^set /{/^set /d;s/^# \{0,1\}//;p}' loop/run.sh; exit 0 ;;
    *) [[ $1 =~ ^[1-9][0-9]*$ ]] || { echo "unknown argument: $1 (try --help)" >&2; exit 2; }; turns=$1 ;;
  esac
  shift
done

exec 9>"$(git rev-parse --git-path loop.lock)"
flock -n 9 || { echo "another loop is already running here" >&2; exit 1; }
echo $$ >"$(git rev-parse --git-path loop.pid)"
stop=0
trap 'echo; echo ">> interrupted; the next run reconciles leftovers"; exit 130' INT
trap 'stop=1; echo ">> stopping after the running turns"' TERM
trap 'sweep "[a-z0-9-]+"; split' EXIT

# Agents and gates run with LOOP_TURN set, so a server one of them left behind can be found and stopped.
lane=main
leftovers() { grep -lzxE "LOOP_TURN=$1-$$" /proc/[0-9]*/environ 2>/dev/null | cut -d/ -f3; }
sweep() { # sweep <lane>
  local pids; pids="$(leftovers "$1")"; [[ -n $pids ]] || return 0
  echo ">> stopping processes left behind: "$pids
  kill $pids 2>/dev/null; sleep 1
  pids="$(leftovers "$1")"; [[ -z $pids ]] || kill -9 $pids 2>/dev/null
}
boxes() { grep -E '^ *- \[[ xX]\]' loop/PROGRESS.md; }
mkdir -p loop/logs

run_agent() { # run_agent <agent> <tier> <prompt file> <log> <final message file>
  local cmd m="${model[$2-$1]}" e="${effort[$2]}"
  if [[ $1 == claude ]]; then
    # User settings are skipped so personal plugins and style hooks stay out of the loop.
    cmd=(claude -p --model "$m" --effort "$e"
      --setting-sources project,local --strict-mcp-config --disallowedTools=ScheduleWakeup,CronCreate)
    if ((yolo)); then cmd+=(--dangerously-skip-permissions); else cmd+=(--permission-mode auto); fi
    LOOP_TURN="$lane-$$" timeout --foreground -k 30 "${TURN_TIMEOUT:-90m}" "${cmd[@]}" <"$3" >"$5" 2>"$4" 9>&-
  else
    cmd=(codex exec -m "$m" --effort "$e" -o "$5")
    if ((yolo)); then cmd+=(--dangerously-bypass-approvals-and-sandbox); else cmd+=(--approve-for-me); fi
    LOOP_TURN="$lane-$$" timeout --foreground -k 30 "${TURN_TIMEOUT:-90m}" "${cmd[@]}" - <"$3" >"$4" 2>&1 9>&-
  fi
}

check() { # the project's own gate; planners run the browser tests
  [[ -f package.json ]] && jq -e .scripts.check package.json >/dev/null || return 0
  LOOP_TURN="$lane-$$" timeout --foreground -k 30 20m npm run check >"$1" 2>&1 9>&-
}

write_prompt() { # write_prompt <agent> <tier> <slice>
  if [[ $2 == plan ]]; then cat loop/PLAN.md loop/PROMPT.md
  else cat loop/BUILD.md; printf '\nYour slice:\n\n%s\n\n' "$3"; cat loop/PROMPT.md; fi
  # Claude Code adds its own co-author line; Codex has to be told.
  [[ $1 != codex ]] || printf '\n## Commit trailer\n\nEnd every commit message with a blank line and exactly this one co-author line:\n\nCo-Authored-By: Codex %s <noreply@openai.com>\n' "${model[$2-codex]}"
}
marker() { awk 'NF {l = $0} END {print l}' "$1" | grep -oE '<<LOOP:(CONTINUE|BLOCKED)>>'; }
hit_limit() { tail -n 5 "$1.log" "$1.final" | grep -iE 'usage limit|rate limit|hit your .*limit|too many requests|overloaded' >/dev/null; } # -q would break the pipe
tier_of() { local t="${1#*- \[ \] \[}"; echo "${t%%\]*}"; }
push_main() {
  ((push)) || return 0
  { git push -q && git push -q origin 'refs/notes/loop*:refs/notes/loop*'; } 9>&- || echo ">> push failed; commits stay local until the next push" >&2
}

# Extra turns, at most one per agent. Each has a lane such as claude-1 with its own clone and ports.
lanes="${LANES:-${XDG_CACHE_HOME:-$HOME/.cache}/little-bistro-lanes}"
declare -A x_pid=() x_slice=() x_base=() refused=() port=([claude-1]=4327 [codex-1]=4347)
open_slices() { # open slices that no extra turn is building
  local l a
  while IFS= read -r l; do
    for a in "${!x_slice[@]}"; do [[ ${x_slice[$a]} == "$l" ]] && continue 2; done
    echo "$l"
  done < <(grep -E '^ *- \[ \] \[(simple|worker|hard)\]' loop/PROGRESS.md)
}
start_extra() { # start_extra <lane> <slice of the main turn>
  local l slice="" tier base agent="${1%-*}" dir="$lanes/$1"
  while IFS= read -r l; do
    [[ $l == *'] (free) '* && $l != "$2" && -z ${refused[$l]:-} ]] && { slice="$l"; break; }
  done < <(open_slices)
  [[ -n $slice ]] || return 0
  tier="$(tier_of "$slice")" base="$PWD/loop/logs/$(date +%Y%m%d-%H%M%S)-$tier-$1-extra"
  rm -rf "$dir"; mkdir -p "$lanes"
  git clone -q . "$dir" && git -C "$dir" config user.name "$(git config user.name)" &&
    git -C "$dir" config user.email "$(git config user.email)" &&
    git -C "$dir" update-ref refs/loop/start HEAD || { echo ">> no clone for an extra turn" >&2; return 0; }
  # Hard links cost no space, where the disk allows them. The tool caches are written in place, so they stay out.
  if [[ -d node_modules ]]; then
    cp -al node_modules "$dir/" 2>/dev/null || { rm -rf "$dir/node_modules"; cp -a node_modules "$dir/"; }
    rm -rf "$dir"/node_modules/.vite*
  fi
  { write_prompt "$agent" "$tier" "$slice"; cat loop/EXTRA.md; } >"$base.prompt"
  : >"$base.final"
  echo ">> [$(date +%H:%M)] extra turn: $tier, $1 ${model[$tier-$agent]} (log: $base.log)"
  (trap - EXIT TERM; lane="$1"; cd "$dir" && E2E_PORT="${port[$1]}" run_agent "$agent" "$tier" "$base.prompt" "$base.log" "$base.final") &
  x_pid[$1]=$! x_slice[$1]="$slice" x_base[$1]="$base"
}
merge_extra() { # merge_extra <lane> <tier> <slice> <base> <exit code>: sets why, or leaves the work on main
  local dir="$lanes/$1" start line
  start="$(git -C "$dir" rev-parse refs/loop/start)"
  if (($5)); then why="exit code $5"; return; fi
  if [[ $(marker "$4.final") != *CONTINUE* ]]; then why="no finish marker"; return; fi
  if [[ -n $(git -C "$dir" status --porcelain) ]]; then why="uncommitted files left behind"; return; fi
  # One commit by the owner, without the shared progress file: the loop ticks the slice itself.
  git -C "$dir" log -1 --format=%B >"$4.message"
  git -C "$dir" reset -q --soft "$start" && git -C "$dir" checkout -q "$start" -- loop/PROGRESS.md
  if git -C "$dir" diff --cached --quiet; then why="no commit"; return; fi
  git -C "$dir" commit -qF "$4.message" || { why="commit failed"; return; }
  git -C "$dir" diff "$start" HEAD >"$4.patch"
  git -C "$dir" fetch -q origin
  if ! git -C "$dir" rebase -q origin/main >/dev/null 2>&1; then
    echo ">> extra turn of $1 meets conflicts, asking it to resolve them"
    cat loop/MERGE.md >"$4-merge.prompt"; : >"$4-merge.final"
    (trap - EXIT TERM; lane="$1"; cd "$dir" && run_agent "${1%-*}" "$2" "$4-merge.prompt" "$4-merge.log" "$4-merge.final")
    if ! git -C "$dir" symbolic-ref -q HEAD >/dev/null || ! git -C "$dir" merge-base --is-ancestor origin/main HEAD ||
      [[ -n $(git -C "$dir" status --porcelain) ]]; then why="conflicts not resolved"; return; fi
  fi
  line="$(sed -E 's/\[ \]/[x]/; s/^(.{20}[^.]*\.) .*/\1/' <<<"$3")"
  if ! grep -qxF -- "$3" "$dir/loop/PROGRESS.md"; then why="the slice changed meanwhile"; return; fi
  OLD="$3" NEW="$line" awk '$0 == ENVIRON["OLD"] {$0 = ENVIRON["NEW"]} {print}' "$dir/loop/PROGRESS.md" >"$4.progress" && cat "$4.progress" >"$dir/loop/PROGRESS.md"
  git -C "$dir" commit -q --amend --no-edit -a
  (trap - EXIT TERM; lane="$1"; cd "$dir" && check "$4.check") || { why="npm run check failed (see $4.check)"; return; }
  [[ -z $(git status --porcelain) ]] || { why="the main tree is not clean"; return; }
  start="$(git rev-parse HEAD)"
  git fetch -q "$dir" HEAD && git merge -q --ff-only FETCH_HEAD || { why="main moved meanwhile"; return; }
  git diff --quiet "$start" HEAD -- package-lock.json 2>/dev/null || npm ci >/dev/null 2>&1
  git notes --ref=loop add -m "$2 ${1%-*} extra" HEAD
}
finish_extra() { # finish_extra <lane>
  local why="" rc slice="${x_slice[$1]}" base="${x_base[$1]}"
  while :; do wait "${x_pid[$1]}"; rc=$?; kill -0 "${x_pid[$1]}" 2>/dev/null || break; done
  unset "x_pid[$1]" "x_slice[$1]" "x_base[$1]"
  sweep "$1"
  cat "$base.final"; echo
  merge_extra "$1" "$(tier_of "$slice")" "$slice" "$base" "$rc"
  if [[ -z $why ]]; then echo ">> [$(date +%H:%M)] extra turn of $1 merged"; push_main; return; fi
  echo ">> extra turn of $1 not merged: $why" >&2
  # After a limit the slice stays free for a later extra turn; otherwise the main turns build it.
  if ((rc)) && hit_limit "$base"; then limited[${1%-*}]=$((EPOCHSECONDS + ${LIMIT_WAIT:-1800})); else refused[$slice]=1; fi
}
collect() { # collect [all]: merge finished extra turns, or wait for every one
  local a
  for a in "${!x_pid[@]}"; do [[ -z ${1:-} ]] && kill -0 "${x_pid[$a]}" 2>/dev/null || finish_extra "$a"; done
}
quit() { collect all; exit "$1"; }

declare -A limited=([claude]=0 [codex]=0) # when to try an agent again after a usage limit
fails=0 waits=0
for ((i = 1; i <= turns && !stop; i++)); do
  # A failed main turn is repaired first; finished extra work waits for a sound main.
  ((fails)) || [[ -n $(git status --porcelain) ]] || collect
  before_boxes="$(boxes)" || { echo ">> no checkboxes in loop/PROGRESS.md" >&2; exit 1; }
  slice="$(open_slices | head -n 1)"
  if [[ -n $slice ]]; then
    tier="$(tier_of "$slice")"
  elif ((${#x_pid[@]})); then # planners need everything merged
    collect all; ((i--)); continue
  elif grep -qE '^ *- \[ \]' <<<"$before_boxes"; then
    tier=plan
  else
    echo ">> all tickets done"; exit 0
  fi
  agent="$(next_agent)"
  ((limited[$agent] > EPOCHSECONDS)) && agent="$(other "$agent")"
  [[ -f loop/SHARE && $tier == @(plan|hard) ]] && agent=codex # Claude takes small slices only while a share is set
  agent="${ONLY:-$agent}" # ONLY=codex or claude: no other agent, also at a limit

  base="loop/logs/$(date +%Y%m%d-%H%M%S)-$tier-$agent"
  before="$(git rev-parse HEAD)"
  echo ">> [$(date +%H:%M)] turn $i/$turns: $tier, $agent ${model[$tier-$agent]} (log: $base.log)"
  write_prompt "$agent" "$tier" "$slice" >"$base.prompt"
  if [[ ${EXTRA:-1} == 1 && $tier != plan ]]; then
    for a in claude codex; do
      # Reading the limits is not free, so ask only when there is something to build.
      open_slices | grep -vxF -- "$slice" | grep -F '] (free) ' >/dev/null && ((limited[$a] <= EPOCHSECONDS)) || continue
      [[ -n ${x_pid[$a-1]:-} || $(spare "$a") != 1 ]] || start_extra "$a-1" "$slice"
    done
  fi
  : >"$base.final"
  why=""
  run_agent "$agent" "$tier" "$base.prompt" "$base.log" "$base.final"
  rc=$?
  sweep main
  cat "$base.final"; echo
  marker="$(marker "$base.final")"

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
    push_main
    [[ $marker == *BLOCKED* ]] && { echo ">> blocked: see \"Needs owner\" in loop/PROGRESS.md"; quit 3; }
    continue
  fi

  echo ">> turn failed: $why" >&2
  if ((rc)) && hit_limit "$base"; then
    # A limit costs no turn. The other agent takes over; wait only when both are limited.
    ((i--, waits++))
    limited[$agent]=$((EPOCHSECONDS + ${LIMIT_WAIT:-1800}))
    if ((waits % 2 == 0)); then
      ((waits >= 24)) && { echo ">> both agents still limited, giving up" >&2; quit 1; }
      echo ">> both agents limited, waiting ${LIMIT_WAIT:-1800}s"
      sleep "${LIMIT_WAIT:-1800}"
      limited=([claude]=0 [codex]=0)
    fi
  elif ((++fails >= 2)); then
    echo ">> 2 failed turns in a row, handing over to the controller" >&2
    quit 1
  fi
done
collect all
((stop)) && echo ">> stopped on request after $((i - 1)) of $turns turns" || echo ">> $turns turns used; run again to continue"
