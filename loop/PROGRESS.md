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
  - [ ] [worker] Make growth pay (GDD §10 «Два стилі», §15 last table). Today demand caps everything: `flow` in src/core/demand.ts uses tables only as a ceiling, and with Софія fewer guests even pay (1039 against 1188). Find out why first and fix any bug. Then let the finished «Більша зала» draw more guests, shown in the forecast and the «Будівництво» terms, and tune wages or work in src/content/staff.ts. Keep both heroes needed. Done when: a new `test:sim` comparison (15 h, larger hall, 45 days, seeds 7/19/31, decisions every 0.5 and 3 s) shows Тарас and Остап plus Софія, or plus Оля, earning no less than without her, all four at least 5% more, with no loans. The family bistro without works keeps its results within 5%; set the staffed-to-family band anew. Record it in GDD §15.
  - [ ] [worker] Make each joint choice worth taking (GDD §8 Keystone, §15). «Кухня майбутнього» only loses its upkeep and «Місце для своїх» loses a fifth of the guests. Give each a gain the player notices in the build it suits, such as tips for quick dishes in a fast kitchen or generous regulars whose loyalty grows; keep a real price. Files: src/content/skills.ts, src/core, their node texts, confirmation and evening report. Done when: over 45 days on seeds 7/19/31 each choice earns 3–15% more than no choice in its own build and loses at most 8% in the others, unit tests cover the new rules, and tests/e2e/keystones.spec.ts matches. Record the numbers in GDD §15.
  - [ ] [worker] Build «Тераса», a second project (GDD §10; Roadmap §8). Two tables outside, open on dry days and closed in rain and frost; the bulletin and the forecast say so the night before, and nobody is seated there when closed. It can be built before or after «Більша зала», one at a time, and draws its own guests in good weather. Files: src/content/projects.ts, src/core/works.ts, forecast.ts, guest seating, validate-content, the room art in src/scene, BuildTab. Done when: unit tests cover both building orders, a closed day, and a reload on each; the 45-day run pays it back by about Day 40; one browser test builds it, seats a guest there and shows it closed in rain at 667×320, no frame cost beyond the 20-guest stress scene.
  - [ ] [worker] (free) Tell the story after the first week, which now falls silent on Day 8. Add 6–8 two-line scenes to src/content/story.ts, each on the first time something real happens: the critic's praise or blame, new rooms opened, the first late shift, the first named dish sold, a joint choice learned, Марко's highest loyalty. Add one comic strip «Перший місяць» of three panels on the evening of Day 30 in src/content/comics.ts, about what this bistro became. Лев and Міра keep their voices and jobs; Ukrainian only. Moments go into src/core/story.ts, read from the state with no new saved field. Done when: unit tests show each scene once and never twice after a reload, and the strip fits in the existing comic browser test.

- [ ] T35 Release candidate checks
  - [ ] [worker] (free) Show the night tab before the district news. At 667×320 the bulletin fills the first screen of every tab, so «Магазин» opens with nothing to buy in view. Fold src/ui/DistrictBulletin.tsx at night into one row with the headlines (weather, event, breakdown) that opens on a tap to the full text; a breakdown must be noticeable while folded. Leave the morning card as it is. Update the README limitation. Done when: tests/e2e/late-game.spec.ts checks at 667×320 that the first shop item is in view on opening the tab, that the row is 44 px and opens, and the existing layout checks pass.
  - [ ] [worker] (free) Take real waiting out of the slowest browser tests. In tests/e2e: skills.spec.ts:47 (1.7 min), shop.spec.ts:106, prep.spec.ts:55, service.spec.ts:15, recipes.spec.ts:50 (about a minute each) sit through walks and work at real speed, which is slow and fails on a busy machine. Move the clock with `advanceFrames` between real taps, as keystones.spec.ts does, and share one helper in fixtures.ts. Keep every tap and assertion, and the 90-second limit in game ticks. Done when: each takes under 25 s and all pass with `--repeat-each=3` in both engines.
  - [ ] [worker] Close the release candidate once the slices above are done. Run the whole `npm run test:sim` and fix what breaks. Bring README (status, what is in the game, limitations, versions), the GDD §15 numbers and the evidence column of TR §8 up to the finished game. Compare the core step and the size of `dist` with TR §6.1. Done when: `npm run check` and `test:sim` pass and nothing in README calls finished work unfinished. Phone rows stay open.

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
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- R5–R6 is the last section. T34 stays open: bots show that hiring beyond two people, «Більша зала» and two of the three joint choices do not pay (GDD §15). The first two slices fix that, in order, since both retune the same numbers.
- Measure a balance change with `simulate` on 45 days; 8 processes at once take about a minute. The whole `test:sim` takes over six.
- Order tickets now show the table, the whole dish and the next step; the price is only in the label.
- Fixed: on WebKit a double tap on «Перейти до ранку» also hit «Відкрити» and lost the morning. A click counter (`event.detail`) starts again when another button comes up under the finger, so «Відкрити» stays inactive for its first 0.5 s.
- The full browser run had one failure, a frame gap that paused the game on a busy machine; that test now resumes. The two-regulars test ran out of patience under load and is fixed. All specs that open the day passed afterwards in both engines, and the four timing tests passed before these changes.
- Phone checks and sound are postponed; WebGL remains provisional.
