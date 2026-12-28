# Progress

Tickets in build order. Details: `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9.
Planners add slices under a ticket, tagged `[simple]`, `[worker]` or `[hard]`. Builders tick slices; only planners tick tickets.

## R0 + R1: playground

- [x] T01 Repo, Vite, scripts, tests
- [x] T30 Test harness/fixtures
- [x] T02 Phaser 4.3 candidate scene
- [x] T03 Render cap 30/60
- [x] T31 Hardware test harness
- [x] T08 Mobile shell
- [x] T05 Minimal core
- [x] T09 Lifecycle controller wiring
- [x] T04 Physical spike on both models (owner checks pending)
- [x] T06 IndexedDB primary+backup
- [x] T07 Isometric projection
- [x] T10 Hybrid camera
- [x] T11 Manual/passive task state
- [x] T12 Basic cooking readiness/burn (sound postponed)
- [x] T32 Lifecycle/save stress suite

## R2: vertical slice

- [x] T13 Table/customer/order state machines
- [x] T14 Recipe steps
- [x] T15 Cash ledger, costs, payment
- [x] T16 Morning/service/closing/evening/night transitions
- [x] T17 Menu, stock, shop, chalkboard
- [x] T18 Reputation dimensions/weights (contract: Built_Contracts.md «T18 reputation»)
- [x] T19 Tutorial story (contract: Built_Contracts.md «T19 growth», «T19 story»)
- [x] T20 Minimal skills graph + guest book (contract: Built_Contracts.md «T20 skills»)
- [x] T21 Offline cache/manifest (contract: TR §5.4 «T21»)

## R3: 0.1

- [x] T22 0.1 content: recipes, guests, items, 13 nodes, seven days (Q25 by the owner pending, Q26 with T33)
- [x] T23 First passive worker (cleaner/dishwasher via D11)
- [x] T24 Save hardening (contract: TR §4.2 «T24 copy and import»)
- [x] T37 Comic story screens, starting money, light explanations
- [x] T28 Art and controls (sound postponed, phone checks pending)
- [x] T33 Headless 30/100-day simulations

## R4: 0.2

- [x] T25 Mise en place, expiry, mastery, containers, reports
- [x] T26 Guest management tools, shifts, staff learning and priorities
- [x] T27 Fixed-slot renovation and construction
- [x] T36 District events, weather, suppliers, breakdowns
- [x] T29 Full seed graph except J01, hidden perks, joint node J02, respec

## R5 + R6: depth and release

- [x] T34 Content expansion, family lab, 15h shifts
- [x] T35 Release candidate checks

## Repo in English

- [x] T38 Everything in the repo in English except texts the player sees (TR §9)

## Playtest 1

Design and reasons: `docs/Playtest1.md`; "(a) N" in a slice means its section (a) N.

- [x] T39 A short day for testing
- [x] T40 The rating drives the guests (GDD §§6, 7, 10)
- [x] T41 Clear cooking (GDD §§4, 5, 12)
- [x] T42 A day that shows its results (GDD §§7, 12)
- [x] T43 Sections open as they are learned and can be viewed by day (GDD §12)
- [x] T44 Prototype: set one dish aside

## Release: look, interface, sound

Design and limits: `docs/Release_Look_UI_Sound.md` ("RL"). Keep the order of the tickets.

Since playtest 2 ([Playtest2.md](../docs/Playtest2.md)) T54–T62 come first: 100 main turns, 312 to 412. T48 (rest), T50–T53 follow, to 452 (`loop/PLAN.md`). The number after a ticket is its share of turns.

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [x] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
- [x] T47 Guests who differ (RL (b)), 4 turns
- [x] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
- [x] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
- [ ] T56 Tea, eggs and toast, step by step (§3), 9 turns
  - [ ] [hard] Pickup beside the old way (Playtest2 §3 rules 1–4). New command and task in `src/core`: a tap on «Продукти» (dry shelf and fridge, one target) or the tea corner takes the first unstarted order of that source, or says why it is blocked, and never skips it. Lev visits the shelf, then the fridge, 1 s each. At the first touch the whole recipe leaves the stock (FIFO, substitutes, cost) and the ware is promised (`wareSpare`); cancelled before it, nothing is spent; after it, he finishes even if the guest leaves. The room shows the order before he walks; «Першим» changes it until the first touch. The old starts still work. Raise `SCHEMA_VERSION`. Done when: unit tests cover two waiting orders, a change on the way, the last egg taken by the cook, a guest leaving at each moment and a reload during pickup.
  - [ ] [worker] The shelf for everybody (rule 6). `aside` moves from the counter to the shelf (0,6) and takes any unplated load, also half-made work from board or counter. At a ready pan with full hands and a free shelf, one button «Відкласти й зняти»: he walks to the shelf and back, and the pan is judged again on arrival. Delete `?shelf=1`, its harness flag and the T44 contract; no dish beside dirty ware in his hands. Files: `core/orders.ts`, `commands.ts`, `snapshot.ts`, `session.ts`, `Hud.tsx`. Done when: unit tests cover a full shelf, a pan that burns on the way, closing and reload, and `shelf.spec.ts` does it by taps without the flag.
  - [ ] [worker] Tea corner and toast. The kettle is filled at the tea corner and stays busy (in hands, on the burner, on the shelf) until its tea is poured at the counter; one per working burner, else «Чайник зайнятий». Butter joins the toast recipe (24 ₴), the basket, substitutes and `EMERGENCY_INGREDIENTS`. Derive the busy kettles from the unplated tea; save no new field. Done when: unit tests pass for two teas on two burners, a third refused, a kettle on the shelf, and a penniless morning that sells six toasts.
  - [ ] [hard] The switch. `take` becomes the first step of every recipe for Lev, cook Ostap, Olia's prep, containers, lab dishes, hints, tickets and bots, in one slice. Search for `steps[0]`, `steps[1]`, `steps[prepared` and `stepsDone` in `src` and change each. An empty burner, board or counter with empty hands answers «Спершу візьми продукти». Heat stays one step with two actions. Hand work becomes 6 s alone, 3 s with strokes (rule 8). Update `simulation.ts`, `waiting.ts` and the touched browser specs; raise `SCHEMA_VERSION`. Done when: one unit test runs every recipe and variant from source to guest, and `npm run check` is green.
  - [ ] [worker] The last cup, the bin and burnt food (rules 4 and 7). No pickup without clean ware: «Немає чистих чашок» or «Немає чистих тарілок», and the hint points at the rack or the sink, wherever the next dirty piece is; portions promise theirs when taken from the containers. Burnt food stays in the pan until a tap; thrown food goes to the bin beside the shelf; a thrown plated dish leaves the dirty plate in the hands, to be carried to the rack. One write-off each. Done when: a seeded test with the cook working finds no way to hold a filled kettle without a cup, and ledger tests pass for raw, half-made, burnt and plated.
  - [ ] [worker] One food, one picture: a tray in the hands, cut, in the pan with its stage, on the shelf, plated, always drawn at one place, from present art and simple stand-ins until T60. Includes C4 (a cook plating shows the dish twice) and A3 of `docs/Review_2026-12-27.md`; use one loop for heroes and staff in `BistroScene.ts`. Done when: a browser test follows eggs and tea by sprites through every step, for Lev and for Ostap, and finds exactly one at each tick it samples; the commit names the pictures looked at 844×390 beside the style target.
  - [ ] [worker] Next place (rule 5). With a load in hands, the places where it can go get a soft outline, from `kitchenMove` alone; the first ticket names the step and the table («Візьми яйця · стіл 2») or the reason it is blocked, and the portrait agrees. Signs stay until T59. Done when: a unit test compares the outlines with `kitchenMove` for every state of tea, eggs and toast, also with dirty ware in hands, and one browser check sees them at 667×320.
  - [ ] [worker] First day again. Lessons, hints and comic captions teach the tea corner, «Продукти», take off, plate, rack, washing and stacking, each when the story first needs it, at most one at a time. Files: `content/story.ts`, `core/story.ts`, `content/comics.ts`. Done when: a new `tests/e2e/first-day.spec.ts` plays day 1 to the evening by taps only, without harness commands that change the game (the test clock may hurry waiting), and replaces older specs that repeat its parts.
- [ ] T57 All other recipes, 8 turns
- [ ] T58 Staff, breakdowns, closing, balance, 11 turns
- [ ] T59 Touch, words and the calm shift screen (with T49), 14 turns
- [ ] T60 Kitchen art, food stages, hands, moving objects, 13 turns
- [ ] T61 The lane outside, 11 turns
- [ ] T62 Whole shifts and tuning, 4 turns
- [ ] T48 People and objects that move (RL (c)), 3 turns after T62; all 28 guest looks have clips
  - Later (playtest 2: T56, T59, T60): A3 and A4 of `docs/Review_2026-12-27.md`.
  - Later (playtest 2: T60, T61): A6, A7, A10, A12 and A15 of the same review. C4 goes to T56.
  - Later (playtest 2: T60): moving objects, 30 days of clips and RL 4. Review the full cast in the final room after T62.
- [ ] T50 The other screens (RL (d)), 12 turns
- [ ] T51 Sound: discussion, player, controls (RL (e)), 5 turns
- [ ] T52 Sound: effects, music, mix (RL (e)), 9 turns
- [ ] T53 Final pass over the whole release, 5 turns, and whatever is left of the 100 (`loop/PLAN.md`)

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Lev (kitchen) and Mira (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: no support for old saves before 0.1 is released (TR §4.2). A change of the saved state only raises `SCHEMA_VERSION`.
- 2026-12-25: the story is told with comic screens, which also explain the starting money, and new mechanics get light explanations (T37).
- 2026-12-25: larger slices and shorter documents, to move faster.
- 2026-12-26: everything in the repo is written in English: documents, comments, test names, loop files. The game's language stays Ukrainian, so texts the player sees and test assertions on them do not change. Documents quote game strings in Ukrainian; prose calls the heroes Lev and Mira.
- 2026-12-27: the art style is approved (`docs/art/Style_Guide.md`), but the quality of the art is not good enough yet. Cover everything possible with art, with character variations and proper animation.
- 2026-12-27: then a full interface: light, clear, stylish and accessible, without information the player does not need.
- 2026-12-27: sound is no longer postponed. It comes after the interface; Opus and Sol first discuss what is best, then make it.
- 2026-12-27: about 100 loop turns for this release. The owner judges everything afterwards, so do not wait for approvals in between.
- 2026-12-27, playtest 2: real steps from product to plate, ware is carried, one person per place, tap areas like the models, names for 2 s only, a living street outside; about 100 more turns.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).

## Handoff

- T55 is reviewed and ticked. Fixed: the last clean plate was not kept for a dish still being cut, and the night header pushed the shop off the small phone.
- Five browser tests had failed unseen since the ware slices: run every spec that taps the sink, the rack or a dirty table, not only the new one.
- `takeWares` (`tests/unit/waiting.ts`) can now be called again later in a shift.
- E2E: at most 6 workers; 11 overload this machine and WebKit times out.
- T56 still needs one last slice, "play day 1 at both phone sizes, fix the three worst delays or wrong taps, replay" (Playtest2 §7): the next planner adds it.
- Turns: 339 of 412 with this one. T56–T62 need 70 and planners about 8, five too many: merge slices when T57 and T61 are planned.
- T58 checks the balance of staffed long shifts: Taras carries but does not wash.
- Desktop only; the renderer stays provisional until the owner's phone checks.
