#!/usr/bin/env bash
# Tests loop/run.sh with fake claude and codex CLIs in a temporary repo.
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/repo/loop"
cp "$src"/{run.sh,PROMPT.md,BUILD.md,PLAN.md,EXTRA.md,MERGE.md} "$tmp/repo/loop/"
cat >"$tmp/bin/claude" <<'F'
#!/usr/bin/env bash
me="$(basename "$0")"; final=/dev/stdout p=loop/PROGRESS.md
while (($#)); do case "$1" in -o) final="$2" ;; -m | --model) model="$2" ;; esac; shift; done
prompt="$(cat)"
echo "$model" >>"$T/calls"
commit() { if [[ -f shared ]]; then echo "$me $PWD" >shared; else echo x >"work-$$"; fi; git add .; git commit -qm "$me"; echo '<<LOOP:CONTINUE>>' >"$final"; }
case "$(cat "$T/mode-$me")" in
  ok)
    if [[ $prompt == "# Merge turn"* ]]; then
      echo both >shared; git add .; GIT_EDITOR=true git rebase --continue >/dev/null; echo '<<LOOP:CONTINUE>>' >"$final"; exit
    fi
    [[ $prompt != *"## Extra turn"* ]] || echo "$me $(git config user.email)" >>"$T/extra"
    if [[ $prompt == "# Planning turn"* ]]; then
      if grep -q 'x\] \[' $p; then sed -i 's/^- \[ \]/- [x]/' $p; else echo '  - [ ] [worker] planned' >>$p; fi
    else
      [[ $prompt == *"Your slice:"*"- [ ] ["* ]] || exit 9
      sed -i '0,/- \[ \] \[/s//- [x] [/' $p
    fi
    commit ;;
  server) setsid /usr/bin/sleep 300 >/dev/null 2>&1 & echo $! >"$T/server"; echo '<<LOOP:BLOCKED>>' >"$final" ;;
  same) commit ;;
  blocked) echo '<<LOOP:BLOCKED>>' >"$final" ;;
  idle) echo '<<LOOP:CONTINUE>>' >"$final" ;;
  dirty) echo junk >junk; echo '<<LOOP:BLOCKED>>' >"$final" ;;
  limit) echo 'ERROR: usage limit reached' >&2; exit 1 ;;
esac
F
chmod +x "$tmp/bin/claude"; cp "$tmp/bin/claude" "$tmp/bin/codex"
export PATH="$tmp/bin:$PATH" T="$tmp" LANES="$tmp/lanes" USAGE="$tmp/bin/usage"
printf '#!/bin/sh\ncat "$T/usage-$1" 2>/dev/null\n' >"$tmp/bin/usage"; chmod +x "$tmp/bin/usage" # no limits known yet
printf '#!/bin/sh\n' >"$tmp/bin/sleep"; chmod +x "$tmp/bin/sleep" # waits return at once
cd "$tmp/repo"
git init -q -b main; git config user.name t; git config user.email t@example.invalid
echo loop/logs/ >.gitignore
slices() { # slices <tag>...  resets PROGRESS.md to one open ticket with these slices
  echo '- [ ] T01 ticket' >loop/PROGRESS.md
  local s; for s; do echo "  - [ ] [$s] slice" >>loop/PROGRESS.md; done
  rm -f junk; git add .; git commit -qm reset --allow-empty
}
t() { # t <name> <exit code> <models called> <claude mode> <codex mode> [args...]
  local name=$1 rc=$2 want=$3 got=0; echo "$4" >"$T/mode-claude"; echo "$5" >"$T/mode-codex"; shift 5
  : >"$T/calls"; rm -f loop/logs/*
  loop/run.sh --no-push "$@" >"$T/out" 2>&1 || got=$?
  local calls; calls="$(xargs <"$T/calls")"
  [[ $got == "$rc" && $calls == "$want" ]] || { echo "FAIL $name: exit $got, calls: $calls"; cat "$T/out"; exit 1; }
  echo "ok   $name"
}
history() { # history <"tier agent">...  replaces the recorded finished turns
  git update-ref -d refs/notes/loop
  local h; for h; do git commit -qm past --allow-empty; git notes --ref=loop add -m "$h" HEAD; done
}
S=gpt-6.2-sol W=gpt-6.1-terra L=gpt-6-luna
slices worker worker worker
t "alternates" 0 "sonnet $W" ok ok 2
t "resumes with the other agent" 0 "sonnet" ok ok 1
history; slices simple worker simple hard worker hard
t "tag picks the tier" 0 "haiku $W haiku $S sonnet $S" ok ok 6
grep -q 'claude/codex: 3/3, plan 0/0, hard 0/2, worker 1/1, simple 2/0' "$T/out" || { echo "FAIL split"; cat "$T/out"; exit 1; }
history "worker claude" "worker claude" "worker claude"; slices worker worker worker worker
t "an agent that is behind does not catch up" 0 "$W sonnet $W sonnet" ok ok 4
history "plan claude"; slices
t "plans, builds, reviews, stops when done" 0 "$S sonnet $S" ok ok 9
grep -lq 'Co-Authored-By: Codex gpt' loop/logs/*-codex.prompt && ! grep -lq 'Co-Authored-By: Codex' loop/logs/*-claude.prompt || { echo "FAIL codex trailer"; exit 1; }
t "nothing left to do" 0 "" ok ok 5
history "worker claude"; slices worker
t "blocked stops" 3 "$W" ok blocked 5
t "a server left behind is stopped" 3 "$W" ok server 5
! kill -0 "$(cat "$T/server")" 2>/dev/null || { echo "FAIL server still runs"; exit 1; }
t "a turn without a commit fails, same agent retries" 1 "$W $W" ok idle 5
t "a commit without progress fails" 1 "$W $W" ok same 5
t "a dirty tree fails" 1 "$W $W" ok dirty 5
history; slices worker worker
t "a limited agent is replaced" 0 "sonnet $W $W" limit ok 2
slices worker worker worker
t "a limited agent rejoins in turn" 0 "sonnet $W sonnet" ok ok 3
history; slices worker
t "both limited gives up" 1 "$(printf "sonnet $W %.0s" {1..12} | xargs)" limit limit 2
echo '{"scripts":{"check":"false"}}' >package.json; slices worker worker worker
t "a red check fails" 1 "sonnet sonnet" ok ok 5
rm package.json; git add -A; git commit -qm "no gate"

# Extra turns
limits() { # limits <agent> [<window minutes> <percent> <minutes until reset>]...
  local a=$1; shift; : >"$T/usage-$a"
  while (($#)); do echo "$1 $2 $((EPOCHSECONDS + $3 * 60))" >>"$T/usage-$a"; shift 3; done
}
spare() { # spare <name> <extra turns> <limits...>
  local name=$1 want=$2; shift 2; limits claude "$@"
  loop/run.sh --usage | grep "^claude: .*extra turns now: $want$" >/dev/null || { echo "FAIL $name"; loop/run.sh --usage; exit 1; }; echo "ok   $name"
}
spare "5-hour reset near, little used" 3 300 30 110 10080 40 5040
spare "5-hour reset near, some left" 1 300 60 110 10080 40 5040
spare "5-hour reset near, nearly used" 0 300 80 60 10080 10 5040
spare "5-hour reset far" 0 300 10 130 10080 40 5040
spare "week used faster than it passes" 0 300 30 60 10080 70 5040
spare "weekly reset near" 3 300 10 280 10080 25 170
spare "weekly reset near, 5-hour limit nearly used" 0 300 85 280 10080 25 170
spare "weekly reset far" 0 300 10 280 10080 25 200
spare "a limit that has reset already" 0 300 100 -5 10080 40 5040
spare "limits unknown" 0
limits codex 300 30 110; loop/run.sh --usage | grep "^codex: .*extra turns now: 2$" >/dev/null || { echo "FAIL codex gets two"; exit 1; }; echo "ok   codex gets two"; limits codex
free() { slices; printf '%s\n' '  - [ ] [worker] main one' '  - [ ] [worker] (free) side one. More text.' '  - [ ] [worker] main two' >>loop/PROGRESS.md; git add .; git commit -qm free; }
x() { # x <name> <exit code> <text in the output> <finished split> <turns> [<percent used>]: claude has quota to spare
  local got=0; rm -f "$T/extra"; limits claude 300 ${6:-60} 90; : >"$T/calls"; rm -f loop/logs/*
  loop/run.sh --no-push "$5" >"$T/out" 2>&1 || got=$?
  [[ $got == "$2" ]] && grep -q -- "$3" "$T/out" && grep -q "$4" "$T/out" && [[ -z $(git status --porcelain) ]] || { echo "FAIL $1: exit $got"; cat "$T/out"; exit 1; }
  echo "ok   $1"
}
echo ok >"$T/mode-claude"; echo ok >"$T/mode-codex"
history "worker claude"; free
x "an extra turn is merged beside the main turn" 0 "extra turn of claude-1 merged" "claude/codex: 2/1, .*extra 1" 1
[[ $(cat "$T/extra") == "claude t@example.invalid" ]] || { echo "FAIL identity of the extra commit"; exit 1; }
grep -qx '  - \[x\] \[worker\] (free) side one\.' loop/PROGRESS.md && grep -qx '  - \[ \] \[worker\] main two' loop/PROGRESS.md || { echo "FAIL ticks"; cat loop/PROGRESS.md; exit 1; }
history "worker claude"; free; sed -i 's/main two/(free) side two/; $a\  - [ ] [worker] (free) side three' loop/PROGRESS.md; git commit -qam three
x "three extra turns when little is used" 0 "extra turn of claude-3 merged" "claude/codex: 4/1, .*extra 3" 1 20
echo start >shared; history "worker claude"; free
x "conflicts are resolved by the agent" 0 "meets conflicts" "claude/codex: 2/1, .*extra 1" 1
[[ $(cat shared) == both ]] || { echo "FAIL merge result"; exit 1; }
rm shared; echo '{"scripts":{"check":"test ! -e red"}}' >package.json; history "worker claude"; free
echo limit >"$T/mode-claude"
x "an extra turn at its limit leaves main alone" 0 "not merged: exit code 1" "claude/codex: 1/1, .*extra 0" 1
grep -q 'side one\. More text' loop/PROGRESS.md || { echo "FAIL slice was lost"; exit 1; }
echo ok >"$T/mode-claude"; history "worker claude"; free
sed -i 's/^\( *\)commit ;;/\1[[ $prompt != *"## Extra turn"* ]] || touch red; commit ;;/' "$T/bin/claude"
x "a red check keeps an extra turn out" 0 "not merged: npm run check failed" "claude/codex: 1/1, .*extra 0" 1
[[ ! -e red ]] || { echo "FAIL red work reached main"; exit 1; }
history "worker claude"; slices worker worker worker; (while [[ ! -s $T/calls ]]; do /usr/bin/sleep 0.05; done; loop/run.sh --stop) & : >"$T/calls"
x "a stop request ends after the running turn" 0 "stopped on request" "claude/codex" 50
