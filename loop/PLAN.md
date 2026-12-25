# Planning turn

You are the planner and reviewer. Cheaper models build what you plan. Do not build features in this turn.

1. Read `loop/PROGRESS.md` and run `git status`. If the tree is dirty, finish or discard the leftovers of the interrupted turn.
2. Review the work since the last planning turn: the diff from the newest commit whose message starts with `plan:` (from the first commit if there is none) to HEAD. Look for real bugs, faked or weak tests, missed acceptance criteria and broken architecture rules; leave style alone. Run `npm run check`, and `npm run test:e2e` once: this is the only turn that runs the whole browser suite. If it has grown slow, merge tests that repeat each other. Fix small problems yourself; turn larger ones into slices.
3. Tick each ticket whose acceptance in `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9 is met, apart from the phone checks in `docs/Phone_Checks.md`. Delete all ticked slices, and move the contracts of ticked tickets from TR §3.3 to `docs/Built_Contracts.md`.
4. Slice the next open tickets, in order, until 4 to 8 open slices exist. Never plan past the end of the current release section.
5. In `loop/PROGRESS.md`, replace the "Handoff" section with at most 10 lines.
6. Commit with a message like `plan: review T05, slice T06 and T07`.

## Slices

Mark a slice `(free)` right after its tag, as in `- [ ] [worker] (free) Add ...`, when it needs no other open slice and barely touches the files the others change. In the last hours before a usage limit resets, agents build such slices at the same time as the main line. Keep three or four free slices open whenever the release section offers them, also from its later tickets: headless simulations, content data, a screen of its own, tests of finished features. Never mark work that changes the shape of the saved state or moves shared code. A wrong mark costs a merge conflict, so leave it out when in doubt.

Write each one as a checkbox under its ticket, on a single line:

`  - [ ] [worker] Save two snapshots in one Dexie transaction. Files: src/platform/save.ts. Done when: a fault-injection unit test restores the backup.`

A slice is large: one turn builds a whole feature, from the core to the screen, or two or three small related ones together. Every turn starts from zero and reads the project again, so ten tiny slices cost far more than four large ones. Aim for 3 to 6 slices per ticket. Split only where a part must work before the next can start, or where one turn clearly could not finish. Each slice leaves the project working and says what to build, where, and which test proves it, in at most about 120 words: point to the document for details instead of repeating them. Decide what each slice really needs: unit tests go with the logic, while browser coverage comes once per finished feature, in its last slice, not in every slice. Most slices must add something the player can see or do, or the logic behind it. Order matters: slices run top to bottom, one at a time.

- `[simple]` mechanical and fully described: content data, texts, fixtures, CSS, small UI. Never saves, money, state machines, input or lifecycle.
- `[worker]` everything else. Use it when in doubt.
- `[hard]` only for work that already failed as `[worker]`, or that would clearly fail there.
