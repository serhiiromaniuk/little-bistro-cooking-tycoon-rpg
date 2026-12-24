#!/usr/bin/env bash
# Tests loop/run.sh with fake claude and codex CLIs in a temporary repo.
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/repo/loop"
cp "$src/run.sh" "$src/PROMPT.md" "$tmp/repo/loop/"
cat >"$tmp/bin/claude" <<'F'
#!/usr/bin/env bash
me="$(basename "$0")"; final=/dev/stdout
while (($#)); do [[ $1 == -o ]] && final="$2"; shift; done
cat >/dev/null
echo "$me" >>"$T/calls"
case "$(cat "$T/mode-$me" 2>/dev/null || echo ok)" in
  ok) echo x >>work; git add work; git commit -qm "$me"; echo '<<LOOP:CONTINUE>>' >"$final" ;;
  done) echo '<<LOOP:DONE>>' >"$final" ;;
  blocked) echo '<<LOOP:BLOCKED>>' >"$final" ;;
  idle) echo '<<LOOP:CONTINUE>>' >"$final" ;;
  dirty) echo junk >junk; echo '<<LOOP:DONE>>' >"$final" ;;
  limit) echo 'ERROR: usage limit reached' >&2; exit 1 ;;
esac
F
chmod +x "$tmp/bin/claude"; cp "$tmp/bin/claude" "$tmp/bin/codex"
export PATH="$tmp/bin:$PATH" T="$tmp" LIMIT_WAIT=0
cd "$tmp/repo"
git init -q -b main; git config user.name t; git config user.email t@example.invalid
echo loop/logs/ >.gitignore; git add .; git commit -qm init
t() { # t <name> <exit code> <calls> <claude mode> <codex mode> [args...]
  local name=$1 rc=$2 want=$3 got=0; echo "$4" >"$T/mode-claude"; echo "$5" >"$T/mode-codex"; shift 5
  rm -f "$T/calls" junk
  loop/run.sh --no-push "$@" >"$T/out" 2>&1 || got=$?
  local calls; calls="$(tr '\n' ' ' <"$T/calls")"
  [[ $got == "$rc" && $calls == "$want " ]] || { echo "FAIL $name: exit $got, calls: $calls"; cat "$T/out"; exit 1; }
  echo "ok   $name"
}
t alternates 0 "claude codex claude" ok ok 3
t "resumes with the next agent" 0 "codex claude" ok ok 2
t "done stops" 0 "claude" done ok 5 --start claude
t "blocked stops" 3 "codex" ok blocked 5 --start codex
t "a turn without a commit fails" 1 "claude codex claude" idle idle 5 --start claude
t "a dirty tree fails" 1 "claude codex claude" dirty dirty 5 --start claude
t "a limited agent is replaced" 0 "claude codex claude codex" limit ok 2 --start claude
echo '{"scripts":{"check":"false"}}' >package.json; git add .; git commit -qm red
t "a red check fails" 1 "claude codex claude" ok ok 5 --start claude
