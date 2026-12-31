# Build turn

Build the whole slice named below, with tests. It may hold several related features; finish all of them. A planner prepared it and will review it.

1. Read `loop/PROGRESS.md`, then run `git status` and `git show --stat HEAD`.
2. Repair first. If the tree is dirty, finish or discard the leftovers of the interrupted turn. If `npm run check` exists and fails, fix it.
3. Read the slice's parent ticket in `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9 and only the sections the slice needs.
4. Build the slice and nothing beyond it. Finish and tick it in this turn: polish you find beyond its "done when" goes as one line under "Later", never keeps the slice open. If it is too big, finish one working part, narrow the slice's text to that part, and add the rest as new tagged slices right below it.
5. While you work, run only the tests of the code you are changing, with quiet output (`--reporter=dot`, show only the tail of long logs), and read only the parts of files you need. At the end run `npm run check` once. Its unit tests take about 7 minutes and print little meanwhile: that is not a stall, wait for them (give the command 15 minutes). Write or run a browser test only when the slice asks for one, and then run only that spec: planners run the whole suite. Look at one screenshot of a visual change.
6. In `loop/PROGRESS.md`, tick the slice and cut its text to its first sentence. Never tick the parent ticket. Replace the "Handoff" section with at most 10 lines for the next agent.
7. Commit with a message like `feat(T07): ...`.
