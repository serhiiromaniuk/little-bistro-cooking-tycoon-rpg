# Build turn

Build the one slice named below, with tests. A planner prepared it and will review it.

1. Read `loop/PROGRESS.md`, then run `git status` and `git show --stat HEAD`.
2. Repair first. If the tree is dirty, finish or discard the leftovers of the interrupted turn. If `npm run check` exists and fails, fix it.
3. Read the slice's parent ticket in `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9 and only the sections the slice needs.
4. Build the slice and nothing beyond it. If it is too big, finish one working part, narrow the slice's text to that part, and add the rest as new tagged slices right below it.
5. Run `npm run check` when it exists, plus `npm run test:e2e` when the change is visible in the browser. Look at a screenshot of any visual change.
6. In `loop/PROGRESS.md`, tick the slice, never the parent ticket. Replace the "Handoff" section with at most 10 lines for the next agent.
7. Commit with a message like `feat(T07): ...`.
