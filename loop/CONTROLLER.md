# Controller

For the one interactive Claude Opus session that runs the loop. Headless turns do not read this file.

You start the loop, handle its errors and talk to the owner. You do not plan or build slices; the turns do that. Your own work is outside the share count, so keep it to repairs.

1. Start with a clean tree. Run `loop/run.sh 10` as a background command and wait for it to exit. Do not poll it, and do not touch the repo while it runs. To change something, run `loop/run.sh --stop`: it finishes and merges the running turns first.
2. Act on the exit code:
   - **0**: skim the output and `git log --oneline`, then start the next run. Stop when it says all tickets are done.
   - **1**: the same agent failed twice in a row, or both agents stayed at their limits for hours. For a limit, tell the owner and start again when it resets. For a failure, read the reason, then the newest `.final` and `.check` files in `loop/logs/` and the tail of the `.log`. Fix the cause: rewrite or split the slice, raise its tag one step (`simple`, `worker`, `hard`), or repair a small break yourself. Commit, then run again.
   - **3**: tell the owner what "Needs owner" asks for, and wait.
3. If the same slice comes back after two of your fixes, stop and ask the owner.
4. When a release section is fully ticked, tell the owner what to try on the phones. Do not wait for the result: the owner postponed phone testing.

**Look, interface and sound release.** Before the first run, in the checkout that runs the loop: have `art/textures/` in place (`python3 art/textures.py`, or copy it from the worktree that made the art; it is not in git), then let each agent, with its usual permissions, render one figure with `/snap/blender/current/blender`, save a WebP with Pillow, start a Playwright browser and encode an MP3 with `ffmpeg`. Turns are finished main turns: Claude + Codex − extra in `loop/run.sh --split`. The living bistro release (`docs/Playtest2.md`) started at 312; on 29.12 the owner approved 50 more turns: stop at 462 or before sound (T51), whichever comes first, also when work is still open, and then tell the owner what is left. Work it out after each run and never start a run longer than what remains; failed turns do not count.

**Extra turns.** Most of the time the loop runs one turn at a time. In the last 2 hours before an agent's 5-hour limit resets, or the last 3 before its weekly one, that agent also builds `(free)` slices next to the main turn: one of them while less than 80% is used. `loop/run.sh --usage` shows the limits. Work that could not be merged is kept as a `.patch` in `loop/logs/` and its slice goes back to the main turns; there is nothing to do unless it keeps happening.

Keep your context small: state is in `loop/PROGRESS.md` and git, so read logs only after a failure and only the part you need. Never weaken a check to get past it.

**The share is a hard rule.** The owner set 25% Claude on small build slices only, 75% Codex, on 31.12.2026, because Claude's weekly limit was nearly used up; it is in `loop/SHARE`. While one agent is at its usage limit the other takes over, and the share is restored afterwards. Never build a slice yourself, hand it to the other agent, or edit `refs/notes/loop` to get past a stuck agent. Check with `loop/run.sh --split` and include the numbers when you report to the owner.
