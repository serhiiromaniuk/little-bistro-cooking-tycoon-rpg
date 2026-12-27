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

- [x] T34 Content expansion, family lab, 15h shifts
- [x] T35 Release candidate checks

## Repo in English

- [x] T38 Everything in the repo in English except texts the player sees (TR §9)

## Playtest 1

Design and reasons: `docs/Playtest1.md`; "(a) N" in a slice means its section (a) N.

- [ ] T39 A short day for testing
  - [ ] [worker] Add the developer shift `?shift=1|2` exactly as in `docs/Playtest1.md` (a) 5: saved with the day, applied at a new game or the next morning, no cut by works, every arrival before closing after the spread. The gate covers the dev server and the test build. New schema. Files: src/core/shift.ts, guests.ts, state.ts, src/platform/snapshot.ts, src/app/session.ts, App.tsx, src/ui/HarnessStart.tsx. Done when: unit tests cover both lengths, the first tea, the guest due at tick 1200, days with the spread and with named visitors, a reload during building works, a changed option, and unchanged speed and patience; one browser test reaches the evening with `?shift=1` in the test build, and one shows that the normal build ignores it.
- [ ] T40 The rating drives the guests (GDD §§6, 7, 10)
  - [ ] [worker] Replace the demand rule: P(R), the gate, no table caps, step 25%, five places in line and none from the hall. Arrivals and D08 keep one rule. Reword every card that promises guests. New schema for the queue cells. Repair the loan, terrace, weather and staff runs, tuning only TUNE numbers, J05's included. Files: src/core/demand.ts, forecast.ts, reviews.ts, guests.ts, src/content/layout.ts, projects.ts, story.ts, src/ui/StaffTab.tsx, BuildTab.tsx. Done when: identical saves differing only in R give the table in (a) 2; `npm run check` and the full `npm run test:sim` pass on all three seeds and both speeds with no looser limit. Record losses by reason, paid guests, waiting without a free table and both heroes' idle share.
  - [ ] [worker] Balance turn, only if the gate above still fails; otherwise delete this line.
- [ ] T41 Clear cooking (GDD §§4, 5, 12)
  - [ ] [worker] Show the order of work: numbered tickets with «Першим», patience and who is on it; the preview at each station, with its order number, and the next dish at the pass with the tables it suits, all as defined in (a) 6; the dish in the pan with time left; Lev's step in words; a message when a half-done step is dropped. One core function returns the candidate and its order from the existing matching and station rules, never a second rule. Files: src/core/orders.ts, recipes.ts, src/app/session.ts, src/scene/BistroScene.ts, src/ui/OrderTickets.tsx, Hud.tsx. Done when: unit tests show that the preview equals the action at the moment the core decides it, for three orders, a first order that cannot start there, two orders of one dish with one already being made, full hands, and «Першим» pressed while Lev walks; a browser test makes the third order first and sees the station change, then follows a dish from the pass to either matching table with hints off. The first-time text is «Черга — для кухні. Міра спершу бере найдавніше з того, що ще чекають гості»; when nobody wants anything on the pass, the preview shows the oldest dish with no table.
  - [ ] [worker] Explain the kitchen: names, second lines and idle texts from (a) 7; one name for the counter in hints, tickets, menu, lab, skills and refusals. In the room: the wanted dish, the coin, the payment after it is saved, and marks on stations with work for the active hero, also with hints off. Files: src/content/layout.ts, story.ts, skills.ts, src/scene/grayboxAtlas.ts, BistroScene.ts, src/app/session.ts, src/ui/. Done when: no player text says «стійка»; a browser test plays the first cup to payment with hints off; signs are readable at 667×320 and 844×390 in the zone views and nothing covers a patience bar.
- [ ] T42 A day that shows its results (GDD §§7, 12)
  - [ ] [worker] Show why guests leave: stars or a reason over them, a full door at the entrance, a paid guest unlike a lost one. The evening says how the rating changes tomorrow's flow with today's plans, apart from news and staff. Files: src/app/session.ts, src/scene/BistroScene.ts, src/ui/DayReport.tsx. Done when: unit tests cover every leave reason and the sentence; one browser test sees a guest turned away.
  - [ ] [worker] Put the other hero's most urgent signal on the portrait with word, shape and colour; the others stay one tap away. Add the shift line. Files: src/ui/Hud.tsx, notices.ts. Done when: a browser test sees a burning dish on Lev's portrait from the hall, still reaches a second notice, and the HUD fits 667×320.
- [ ] T43 Sections open as they are learned and can be viewed by day (GDD §12)
  - [ ] [worker] One core function returns the open sections by the table in (a) 1, with «Нове», the saved 1800 ₴ mark and focus after a respec. Turn «Навички» into «Герої» with level, experience, points and learned skills above the map. New schema. Files: src/core/story.ts, state.ts, src/platform/snapshot.ts, src/ui/NightScreen.tsx, SkillTab.tsx, StaffTab.tsx. Done when: unit tests cover each condition, money spent before the night and a respec of D01; a browser test learns D01 and finds «Книга» new.
  - [ ] [worker] Announce new recipes as in (a) 1. New schema for the announced dishes and those accepted tonight. Files: src/ui/NightScreen.tsx, MenuTab.tsx, StockTab.tsx, src/app/session.ts. Done when: unit tests cover salad and tomato pasta in both orders (8 tomatoes, 8 oil), stock and a delivery subtracted once, a reload between the cards, a failed save and its retry without a double fill, too little money, and a lab dish; a reload after the last card and before the purchase keeps the basket needs; a browser test takes the salad from the card to the next morning's menu.
  - [ ] [worker] Add «Бістро» by day as in (a) 3. Files: src/ui/NightScreen.tsx and its tabs, src/app/App.tsx, session.ts, src/core/pause.ts, src/ui/Hud.tsx. Done when: unit tests show that no tick passes, that after cooking, serving and a payment the stock, mastery, experience, guest book and saved till are today's, and that closing after focus was lost and returned still waits for the player; a browser test visits every section, finds no changing button, and survives rotation and a failed save.
- [ ] T44 Prototype: set one dish aside
  - [ ] [worker] Behind `?shelf=1`, in dev and test builds only: Lev leaves one dish bound for the stove at the counter and takes it back, with the buttons and rules in (a) 6; its order counts as being cooked. New schema. Files: src/core/recipes.ts, orders.ts, ledger.ts, state.ts, src/platform/snapshot.ts, src/app/session.ts, src/scene/BistroScene.ts, src/ui/Hud.tsx. Done when: unit tests show Lev cutting and plating a salad while the soup heats with the pasta set aside, a reload with and without the flag, a refused order, and one write-off at closing; with the flag off and the place empty nothing changes. Then stop: the owner plays with and without it.

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Lev (kitchen) and Mira (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: the game is still very raw. Go for playable depth and content first; the owner will discuss the interface and looks later, so do not spend slices on polishing them before T28.
- 2026-12-25: no support for old saves before 0.1 is released (TR §4.2). A change of the saved state only raises `SCHEMA_VERSION`.
- 2026-12-25: the story is told with comic screens, which also explain the starting money, and new mechanics get light explanations (T37).
- 2026-12-25: larger slices and shorter documents, to move faster.
- 2026-12-26: everything in the repo is written in English: documents, comments, test names, loop files. The game's language stays Ukrainian, so texts the player sees and test assertions on them do not change. Documents quote game strings in Ukrainian; prose calls the heroes Lev and Mira.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).
- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- Owner playtest 1 planned and approved (27.12.2026): T39–T44. Open questions in `docs/Playtest1.md` (d) use the defaults.
- Lunch pairs and Mira seating guests are under "Later".
- Phone checks, Q25/Q29 playtests and hosting choice await the owner.
