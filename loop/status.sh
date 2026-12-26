#!/usr/bin/env bash
# Live view of the loop: loop/status.sh [seconds] (Ctrl-C quits), loop/status.sh --once. Read-only.
# Claude limits are read with your login: set CLAUDE_CONFIG_DIR if the loop uses a separate one.
cd "${LOOP_REPO:-$(git rev-parse --show-toplevel)}" || exit 1
B=$'\e[1m' D=$'\e[2m' R=$'\e[31m' G=$'\e[32m' Y=$'\e[33m' C=$'\e[36m' N=$'\e[0m'
declare -A limits

bar() { # bar <percent> <color>
  local n=$(($1 * 20 / 100)) f e
  printf -v f '%*s' "$n" ''; printf -v e '%*s' $((20 - n)) ''
  printf '%s%s%s%s%s' "$2" "${f// /█}" "$D" "${e// /░}" "$N"
}

draw() {
  local pid done all f name a w u t c
  pid="$(cat .git/loop.pid 2>/dev/null)"
  printf '%sLittle Bistro · loop%s   %(%H:%M:%S)T\n\n' "$B" "$N" -1

  if [[ -n $pid ]] && kill -0 "$pid" 2>/dev/null; then
    echo "${G}● running$N"
    # A turn is running while its final message is still empty.
    for f in $(ls -t loop/logs/*.prompt 2>/dev/null | head -n 3); do
      f="${f%.prompt}"; name="${f##*/}"
      [[ -s $f.final || $name == *-merge ]] && continue
      t="$(date -d "${name:0:8} ${name:9:2}:${name:11:2}:${name:13:2}" +%s)"
      echo "  $C${name:16}$N  $(((EPOCHSECONDS - t) / 60)) min"
    done
  else
    echo "${R}● stopped$N"
  fi

  done=$(grep -cE '^- \[x\] T' loop/PROGRESS.md) all=$(grep -cE '^- \[[ x]\] T' loop/PROGRESS.md)
  printf '\n%sTickets%s   %s %s/%s\n' "$B" "$N" "$(bar $((done * 100 / all)) "$G")" "$done" "$all"
  grep -E '^ +- \[ \] \[' loop/PROGRESS.md | head -n 5 | sed -E 's/^ +- \[ \] \[[a-z]+\] (\(free\) )?/  · /' | cut -c1-$(($(tput cols) - 2))

  printf '\n%sLimits%s\n' "$B" "$N"
  for a in claude codex; do
    while read -r w u t; do
      [[ -n $t ]] || { printf '  %-7s %slimits unavailable%s\n' "$a" "$D" "$N"; continue; }
      u=${u%.*}; c=$G; ((u >= 50)) && c=$Y; ((u >= 80)) && c=$R
      printf '  %-7s %-7s %s %3s%%  %suntil %s%s\n' "$a" "$( ((w <= 1440)) && echo "$((w / 60)) hour" || echo week)" "$(bar "$u" "$c")" "$u" "$D" "$(date -d "@${t%.*}" '+%d.%m %H:%M')" "$N"
    done <<<"${limits[$a]}"
  done

  printf '\n%sTurns%s  %s\n' "$B" "$N" "$(loop/run.sh --split | grep -o 'claude/codex: [0-9]*/[0-9]*')"
  printf '\n%sLatest commits%s\n' "$B" "$N"
  git log -6 --date=format:%H:%M --format='  %ad  %s' | cut -c1-$(($(tput cols) - 2))
}

# Asking for Claude's limits costs a tiny request, so ask every 10 minutes only.
asked=-600
while :; do
  if ((SECONDS - asked >= 600)); then
    asked=$SECONDS
    for a in claude codex; do limits[$a]="$(loop/usage.sh "$a" 2>/dev/null)"; done
  fi
  out="$(draw)"
  [[ $1 == --once ]] && { echo "$out"; exit; }
  clear; echo "$out"; sleep "${1:-10}"
done
