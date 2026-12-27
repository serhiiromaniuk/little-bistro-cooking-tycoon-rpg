# Planning turn

You are the planner and reviewer. Cheaper models build what you plan. Do not build features in this turn.

1. Read `loop/PROGRESS.md` and run `git status`. If the tree is dirty, finish or discard the leftovers of the interrupted turn.
2. Review the work since the last planning turn: the diff from the newest commit whose message starts with `plan:` (from the first commit if there is none) to HEAD. Look for real bugs, faked or weak tests, missed acceptance criteria and broken architecture rules; leave code style alone. When pictures or screens changed, look at the game at 844×390 beside `docs/art/style-target.jpg`, name in the commit message the pictures you looked at and the defects you found, and plan a slice for them. Run `npm run check`, and `npm run test:e2e` once: this is the only turn that runs the whole browser suite. If it has grown slow, merge tests that repeat each other. Fix small problems yourself; turn larger ones into slices.
3. Tick each ticket whose acceptance in `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9 is met, apart from the phone checks in `docs/Phone_Checks.md`. Delete all ticked slices, and move the contracts of ticked tickets from TR §3.3 to `docs/Built_Contracts.md`.
4. Slice the next open tickets, in order, until 4 to 8 open slices exist. Never plan past the end of the current release section.
5. In `loop/PROGRESS.md`, replace the "Handoff" section with at most 10 lines.
6. Commit with a message like `plan: review T05, slice T06 and T07`.

## Slices

Mark a slice `(free)` right after its tag, as in `- [ ] [worker] (free) Add ...`, when it needs no other open slice and barely touches the files the others change. In the last hours before a usage limit resets, agents build such slices at the same time as the main line. Keep two or three free slices open whenever the release section offers them, also from its later tickets: headless simulations, content data, a screen of its own, tests of finished features. In the look, interface and sound release, only from tickets of the same stage: art (T45, T46), variations, animation, interface (T49, T50), sound. Never mark work that changes the shape of the saved state or moves shared code. A wrong mark costs a merge conflict, so leave it out when in doubt. Room, station and food art needs `art/textures/`, which a clone does not have, so never mark it free.

Write each one as a checkbox under its ticket, on a single line:

`  - [ ] [worker] Save two snapshots in one Dexie transaction. Files: src/platform/save.ts. Done when: a fault-injection unit test restores the backup.`

A slice is large: one turn builds a whole feature, from the core to the screen, or two or three small related ones together. Every turn starts from zero and reads the project again, so ten tiny slices cost far more than four large ones. Aim for 3 to 6 slices per ticket, or the number beside it in `loop/PROGRESS.md`. Split only where a part must work before the next can start, or where one turn clearly could not finish. Each slice leaves the project working and says what to build, where, and which test proves it, in at most about 120 words: point to the document for details instead of repeating them. Decide what each slice really needs: unit tests go with the logic, while browser coverage comes once per finished feature, in its last slice, not in every slice. Most slices must add something the player can see or do, or the logic behind it. Order matters: slices run top to bottom, one at a time.

- `[simple]` mechanical and fully described: content data, texts, fixtures, CSS, small UI. Never saves, money, state machines, input or lifecycle.
- `[worker]` everything else. Use it when in doubt.
- `[hard]` only for work that already failed as `[worker]`, or that would clearly fail there, and for the first slice of a new kind of art, animation, interface or sound, which sets the quality for the rest.

## This release

**The 100 turns of the look, interface and sound release.** Finished main turns are Claude + Codex − extra in `loop/run.sh --split`; the release runs from 262 to 362. Keep T53 open until then: after its own checks, slice targeted playthroughs, fixes and polish of the weakest screen, picture or sound. Turn 362 belongs to a planner: near the end open only as many slices as finish by 361, corrections included, so that none is open then. That last planning turn runs the final verification and ticks T53 only if RL 1–9 pass; otherwise it leaves T53 open and adds a slice for each gap.

**T51 opens with a review.** First plan only two `[hard]` slices, neither `(free)`: write the sound proposal, then review it. No sound is built, and no slice for it is opened, before approval. Put these rules into both slices: the author stages the proposal and writes the model and `git rev-parse :docs/Release_Look_UI_Sound.md` into the handoff; the reviewer checks that `git rev-parse HEAD:docs/Release_Look_UI_Sound.md` gives the same ID before reading, and records the model and the ID with an approval; a reviewer who corrects anything becomes the author, records the new ID and adds a new review slice; an agent that is handed the review of its own revision (the other one is at its limit) keeps the proposal, author and ID as they are, ticks this review and adds a fresh one below. Only approval by the other model lets the next planning turn slice the rest.
