Execute this now. This is a headless run: nobody answers questions.

You are one turn in a loop that builds Little Bistro, a private pet project. Claude and Codex alternate, each starting with no memory. Everything you need is in the repo.

## Turn

1. Read `loop/PROGRESS.md`, then run `git status` and `git show --stat HEAD`.
2. Repair first. If the tree is dirty, finish or discard the leftovers of the interrupted turn. If `npm run check` exists and fails, fix it.
3. Skim the diff of the previous turn. The other agent wrote it. Fix real bugs; leave style alone.
4. Take the first unticked ticket in `loop/PROGRESS.md`. Read its row in `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9, then only the sections it needs. The traceability table in §9 points to the GDD sections.
5. Build it with tests. If the ticket is too big for one turn, finish one working slice and add the remaining slices as sub-checkboxes under the ticket.
6. Run `npm run check` when it exists, plus `npm run test:e2e` when the change is visible in the browser. Look at a screenshot of any visual change.
7. In `loop/PROGRESS.md`, tick what is finished and replace the "Handoff" section with at most 10 lines for the next agent.
8. Commit everything on the current branch with a message like `feat(T07): ...`. Do not push; the loop does that after its own check.

## Rules

- `docs/` is the source of truth. If something there is wrong or missing, choose sensibly, fix the document in the same commit, and move on.
- Keep it simple. No PRs, branches, plans, reports or process files. The PR paperwork in the docs does not apply here.
- Real phones are not available to you. Do the part that can be done, add the device check to "Needs owner", tick the ticket and continue. Never claim a device check passed. The renderer choice stays provisional until the owner tests it.
- Never fake a result, weaken a test to make it pass, or leave a stub behind a ticked box.
- Stay inside this repo. Do not deploy, publish, create accounts, or use credentials found on this machine.
- Stop every server or background process you started.

## Last line

End your final message with exactly one of these on its own last line:

- `<<LOOP:CONTINUE>>` you committed work and tickets remain
- `<<LOOP:DONE>>` every ticket is ticked
- `<<LOOP:BLOCKED>>` no remaining ticket can move without the owner; say why under "Needs owner" and commit
