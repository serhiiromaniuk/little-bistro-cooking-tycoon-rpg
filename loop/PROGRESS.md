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
- [x] T18 Reputation dimensions/weights (contract: TR §3.3 «T18 reputation»)
- [x] T19 Tutorial story (contract: TR §3.3 «T19 growth», «T19 story»)
- [x] T20 Minimal skills graph + guest book (contract: TR §3.3 «T20 skills»)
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

- [ ] T34 Content expansion, family lab, 15h shifts
  - [ ] [worker] Make both heroes matter beside the cook (GDD §2 LOCK, §15 «перевірка R5»). While Лев has work time left and is not on a break, Остап begins only the orders Лев cannot get to: he is busy, or the order has waited a few seconds (TUNE); later he takes all. Then tune wages or late demand so the 15-hour team earns 15–30% more than the family over 100 days, and make J01 wait until Лев has one dish at «стабільність» (a new `unlock`). Files: src/core/staff.ts, src/core/skills.ts, src/content/. Done when: unit tests cover both rules, `npm run test:sim` asserts Лев serves at least 35% and has no idle long day, and the GDD §15 table holds the new numbers.
  - [ ] [worker] (free) Prove a late game survives a kill at any moment (Q11, Q12, Q15). In a new tests/unit/late-restore.test.ts take a staffed 15-hour run and an author's run with tests/unit/simulation.ts, and on several late days save and restore at seeded ticks: mid-walk, on the stove, with a payment due, on a break, during closing, in the lab. Play the restored copy and the untouched one with the same commands. Done when: both end the day with equal state, money and XP; fix any difference found in src/. Keep the file under 30 s.
  - [ ] [worker] Bring the restaurant critic to a table (GDD §11). The `critic` news now only adds gourmets: on that day one named critic also comes, drawn from a day stream like `regularVisit`, high budget, orders from the menu's best mastered dish, judges mostly quality. The review weighs like several ordinary ones, and the evening shows it as a short printed column with what pleased and what did not; a good one brings more gourmets for three days, a bad one costs no more than an ordinary bad day. An explanation card says so once. Done when: unit tests cover arrival, weight, the three days and a restored save, and one browser test reads the column in the evening.
  - [ ] [worker] Let the player make the bistro their own (Roadmap §8, GDD §9). A night tab «Декор»: the bistro's name (Ukrainian, up to 24 characters, reuse the `validLabName` rules), floor and wall colours from a few warm palettes, and decor on fixed slots in the hall, about eight pieces, half without a skill, bought and sold like items. Atmosphere keeps a ceiling per category, so pieces are a choice, and the tab shows base, sources and sum. The name shows on the title screen, over the door and in the day report. Done when: unit tests cover the ceiling, sale and save, and one browser test names, paints and furnishes the hall, reloads and sees it.
  - [ ] [worker] Add the three keystones of GDD §8 as joint nodes, of which a game may hold one: «Сімейні традиції» (Лев's quality higher, staff get none of it), «Кухня майбутнього» (stations faster, upkeep higher), «Місце для своїх» (more regular guests, fewer new ones). Each needs a deep branch, shows its gain and price before the second tap, closes the other two until respec, and changes real rules in src/core/, not only numbers on the map. Give «Місце для своїх» two more named regulars beside Марко. Done when: unit tests cover each effect, exclusivity and respec, `validate:content` reaches all three, and one browser test takes one and sees the others closed.
- [ ] T35 Release candidate checks
  - [ ] [simple] (free) Bring README.md up to the release (Roadmap §9): what the game now holds, how to start, keep and restore a copy, iPhone without fullscreen, graphics and 30/60 settings, known limits (no sound, phones unchecked, WebGL provisional, hosting not chosen), the build's version, and a short changelog by release. Check every claim against src/ and docs/Phone_Checks.md. Done when: no line still speaks of R3 or eight dishes, and each listed command exists in package.json.
  - [ ] [worker] Walk a late game through every screen in the browser (Q22, Q23, Q27, Q28). From one Day-40 save with all staff, the larger hall, a family book and most skills: open each night tab, the evening report and pause at 667×320 and 844×390, and fix overlaps, cut text, targets under 44 px and page scrolling; then 20 day/night transitions without growing objects, an offline reload, and an update that keeps the save. Merge into existing specs where they already cover it. Done when: the new tests/e2e/late-game.spec.ts passes in both browsers.
  - [ ] [worker] Close the Q matrix (TR §8) once the slices above are done. For each of Q01–Q30 find the test that really proves it, write the missing ones, and add a «Доказ» column naming the test file or «телефон» or «власник». Repeat `npm run test:sim`, compare step time and bundle size with GDD §15 and TR §6.1, and list open limits in README.md. Done when: every row has an entry, and `npm run check` and `npm run test:sim` pass.

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Лев (kitchen) and Міра (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: the game is still very raw. Go for playable depth and content first; the owner will discuss the interface and looks later, so do not spend slices on polishing them before T28.
- 2026-12-25: no support for old saves before 0.1 is released (TR §4.2). A change of the saved state only raises `SCHEMA_VERSION`.
- 2026-12-25: the story is told with comic screens, which also explain the starting money, and new mechanics get light explanations (T37).
- 2026-12-25: larger slices and shorter documents, to move faster.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- T34 stays open for depth: its listed acceptance (Q28–Q30, three builds, step time) is met, but long days leave Лев idle, against GDD §2, and customisation, the critic and keystones are missing. Q25 is the owner's.
- `npm run test:sim` repeats the 100-day runs (≈6 min) and stays out of `check`; `validate:content` checks reachability.
- The `first-dish` strip plays on the first name in the family book; a fixture that names a dish must mark it learned or close it.
- The `late-shift` card names Остап in its text: change it if another cook is ever added.
- On the night screen only `late-shift` scrolls its card into view; other cards can sit above the fold after scrolling.
- `tests/unit/simulation-long.test.ts` is near its 40 s limit and can time out on a loaded machine.
- The browser suite takes about 7 min as `npx playwright test --project=chromium --project=webkit --fully-parallel --workers=10`, then the two `*-timing` projects with `--no-deps --workers=1`. At 10 workers three tests failed under load and passed when run apart: rerun failures with `--workers=4` before looking for a bug.
