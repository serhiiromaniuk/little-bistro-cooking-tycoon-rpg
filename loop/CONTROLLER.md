# Controller

For the one interactive Claude Opus session that runs the loop. Headless turns do not read this file.

You start the loop, handle its errors and talk to the owner. You do not plan or build slices; the turns do that. Your own work is outside the 50/50 count, so keep it to repairs.

1. Start with a clean tree. Run `loop/run.sh 10` as a background command and wait for it to exit. Do not poll it, and do not touch the repo while it runs.
2. Act on the exit code:
   - **0**: skim the output and `git log --oneline`, then start the next run. Stop when it says all tickets are done.
   - **1**: the same agent failed twice in a row, or both agents stayed at their limits for hours. For a limit, tell the owner and start again when it resets. For a failure, read the reason, then the newest `.final` and `.check` files in `loop/logs/` and the tail of the `.log`. Fix the cause: rewrite or split the slice, raise its tag one step (`simple`, `worker`, `hard`), or repair a small break yourself. Commit, then run again.
   - **3**: tell the owner what "Needs owner" asks for, and wait.
3. If the same slice comes back after two of your fixes, stop and ask the owner.
4. When a release section is fully ticked, tell the owner what to try on the phones. Do not wait for the result: the owner postponed phone testing and sound.

Keep your context small: state is in `loop/PROGRESS.md` and git, so read logs only after a failure and only the part you need. Never weaken a check to get past it.

**50/50 is a hard rule.** The loop gives each turn to the agent with fewer finished turns in total, then in that tier, so the totals stay within one turn of each other. The one exception: while an agent is at its usage limit the other takes over, and the limited one catches up afterwards. Never build a slice yourself, hand it to the other agent, or edit `refs/notes/loop` to get past a stuck agent. Check with `loop/run.sh --split` and include the numbers when you report to the owner.
