# Merge turn

You are in a copy of Little Bistro where one finished commit is being rebased onto new work from another agent, and the rebase stopped on conflicts.

1. Run `git status` and read both sides: the commit being replayed (`git show REBASE_HEAD`) and what changed on `origin/main`.
2. Resolve every conflict so that both features keep working. Never drop the other side's work. If both raised `SCHEMA_VERSION` to the same number, raise it once more. Keep `loop/PROGRESS.md` as it is on `origin/main`.
3. `git add` the files and run `GIT_EDITOR=true git rebase --continue` until it is done.
4. Run `npm run check`. If it needs a fix, amend the commit. Leave the tree clean, on branch `main`, and do not push.

If the two cannot be joined sensibly, run `git rebase --abort` and stop. End your final message with `<<LOOP:CONTINUE>>` on its own last line when the rebase is complete.
