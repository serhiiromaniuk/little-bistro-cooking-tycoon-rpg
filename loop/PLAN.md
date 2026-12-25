# Planning turn

You are the planner and reviewer. Cheaper models build what you plan. Do not build features in this turn.

1. Read `loop/PROGRESS.md` and run `git status`. If the tree is dirty, finish or discard the leftovers of the interrupted turn.
2. Review the work since the last planning turn: the diff from the newest commit whose message starts with `plan:` (from the first commit if there is none) to HEAD. Look for real bugs, faked or weak tests, missed acceptance criteria and broken architecture rules; leave style alone. Run `npm run check`, and `npm run test:e2e` once: this is the only turn that runs the whole browser suite. If it has grown slow, merge tests that repeat each other. Fix small problems yourself; turn larger ones into slices.
3. Tick each ticket whose acceptance in `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9 is met, apart from device checks listed under "Needs owner". Delete the slices of ticked tickets.
4. Slice the next open tickets, in order, until 5 to 12 open slices exist. Never plan past the end of the current release section.
5. In `loop/PROGRESS.md`, replace the "Handoff" section with at most 10 lines.
6. Commit with a message like `plan: review T05, slice T06 and T07`.

## Slices

Write each one as a checkbox under its ticket, on a single line:

`  - [ ] [worker] Save two snapshots in one Dexie transaction. Files: src/platform/save.ts. Done when: a fault-injection unit test restores the backup.`

A slice fits one turn, leaves the project working, and says what to build, where, and which test proves it. Decide what each slice really needs: unit tests go with the logic, while browser coverage comes once per finished feature, in its last slice, not in every slice. Most slices must add something the player can see or do, or the logic behind it. Order matters: slices run top to bottom, one at a time.

- `[simple]` mechanical and fully described: content data, texts, fixtures, CSS, small UI. Never saves, money, state machines, input or lifecycle.
- `[worker]` everything else. Use it when in doubt.
- `[hard]` only for work that already failed as `[worker]`, or that would clearly fail there.
