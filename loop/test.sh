#!/usr/bin/env bash
# Tests loop/run.sh with fake claude and codex CLIs in a temporary repo.
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/repo/loop"
cp "$src"/{run.sh,PROMPT.md,BUILD.md,PLAN.md} "$tmp/repo/loop/"
cat >"$tmp/bin/claude" <<'F'
#!/usr/bin/env bash
me="$(basename "$0")"; final=/dev/stdout p=loop/PROGRESS.md
while (($#)); do case "$1" in -o) final="$2" ;; -m | --model) model="$2" ;; esac; shift; done
prompt="$(cat)"
echo "$model" >>"$T/calls"
commit() { echo x >>work; git add .; git commit -qm "$me"; echo '<<LOOP:CONTINUE>>' >"$final"; }
case "$(cat "$T/mode-$me")" in
  ok)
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
export PATH="$tmp/bin:$PATH" T="$tmp"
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
t "resumes with the agent that is behind" 0 "sonnet" ok ok 1
history; slices simple worker simple hard worker hard
t "tag picks the tier, every tier splits evenly" 0 "haiku $W $L opus sonnet $S" ok ok 6
grep -q 'claude/codex: 3/3, plan 0/0, hard 1/1, worker 1/1, simple 1/1' "$T/out" || { echo "FAIL split"; cat "$T/out"; exit 1; }
history "plan claude" "worker codex" "worker claude" "worker codex" "simple claude"; slices worker
t "the total comes before the tier" 0 "$W" ok ok 1
history "worker claude" "worker claude" "worker claude"; slices worker worker worker worker
t "an agent that is behind catches up" 0 "$W $W $W sonnet" ok ok 4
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
slices worker worker
t "a limited agent catches up afterwards" 0 "sonnet sonnet" ok ok 2
history; slices worker
t "both limited gives up" 1 "$(printf "sonnet $W %.0s" {1..12} | xargs)" limit limit 2
echo '{"scripts":{"check":"false"}}' >package.json; slices worker worker worker
t "a red check fails" 1 "sonnet sonnet" ok ok 5
