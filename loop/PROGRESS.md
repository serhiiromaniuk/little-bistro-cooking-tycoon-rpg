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

Since playtest 2 ([Playtest2.md](../docs/Playtest2.md)) T54–T62 come first, then T63, T48 (rest) and T50, to main turn 462. T51–T53 wait for the owner (decision of 2026-12-29 below, which wins over the numbers in `loop/PLAN.md`). The number after a ticket is its share of turns.

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [x] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
- [x] T47 Guests who differ (RL (b)), 4 turns
- [x] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
- [x] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
- [x] T56 Tea, eggs and toast, step by step (§3), 9 turns
- [x] T57 All other recipes, 8 turns (Playtest2 §3 «Full chains» and rule 7)
- [x] T58 Staff, breakdowns, closing, balance, 11 turns
- [x] T59 Touch, words and the calm shift screen (with T49), 8 turns

- [x] T60 Kitchen art, food stages, hands, moving objects, 12 turns

- [x] T61 The lane outside, 10 turns
- [x] T62 Whole shifts and tuning, 4 turns

- [x] T63 Free camera (owner, 28.12), 6 turns. GDD §4, Built_Contracts «T63 camera».

- [ ] T48 People and objects that move (RL (c)), 3 turns after T63 plus one for WebKit. All 28 guest looks have clips.

  - [x] [worker] Keep the full-capacity notice clear of table 1.
  - [x] [worker] Keep prices clear of unavailable-dish strikeouts on the menu board.
  - [x] [worker] Keep the bistro name clear of the menu prices.
  - [x] [worker] Check menu prices and strikeouts in both halls, with and without the terrace, at 667×320 and 844×390.
  - [x] [worker] Include the automatic availability display in the menu board’s placement bounds.
  - [x] [worker] Keep the one-dish menu board and automatic display clear of the doorway and nearby tables.
  - [x] [worker] Check that every full-menu line and price stays inside the visible board.
  - [x] [worker] Keep two- to four-dish boards clear of the doorway and nearby tables.
  - [x] [worker] Keep the five-dish menu board clear of the doorway and nearby tables.
  - [x] [worker] Fit six-dish menus around the doorway in src/scene/BistroScene.ts.
  - [x] [worker] Fit seven-dish menus around the doorway in src/scene/BistroScene.ts.
  - [x] [worker] Fit menus of eight or more dishes and the full menu board on the building around the doorway in src/scene/BistroScene.ts.
  - [x] [worker] Keep the till guest, table 2 and Mira readable together in src/scene/BistroScene.ts.

- [ ] T50 The other screens (RL (d)), 12 turns.

  - [x] [worker] Show the stock hint on the closed card, then the action.
  - [x] [worker] Guide shop purchases from the closed card to its button and preserve keyboard focus after buying or selling.
  - [x] [worker] Keep keyboard focus after buying stock.
  - [x] [worker] Keep keyboard focus after changing a price.
  - [x] [worker] Keep keyboard focus after following a skill.
  - [x] [worker] Show construction status on closed project cards by day and night.
  - [x] [worker] Keep expanded shift cards and staff selectors legible beside the fullscreen note at both text sizes.
  - [x] [worker] Keep keyboard focus inside the night screen and skip controls in folded cards.
  - [x] [worker] Keep the stock hint on its ingredient when the basket already contains another item.
  - [x] [worker] Keep keyboard focus on the destination rail button when a staff link changes sections.
  - [x] [worker] Keep the folded bulletin compact above the first shop card at both text sizes.
  - [x] [worker] Mark new rail sections with a star and check daytime access beside the fullscreen note.
  - [x] [worker] Keep keyboard focus on construction fitting cards after installing or removing a fitting.
  - [x] [worker] Keep the next stock purchase action visible when the guided ingredient is added.
  - [x] [worker] Keep the skill map and its controls legible at minimum zoom on small landscape screens.
  - [x] [worker] Keep skill confirmations scrollable and search legible on small screens.
  - [x] [worker] Finish the heroes and skill map in src/ui/SkillTab.tsx and its styles, with legible details and read-only daytime routes.
  - [x] [worker] Finish the guest book and family lab in src/ui/{BookTab,LabTab}.tsx and their styles, preserving read-only daytime routes.
  - [x] [worker] Give src/ui/{DayReport,HistoryReport,RunResult}.tsx and their styles the paper report in RL (d).
  - [x] [worker] Apply the shared parts to the title, copies and save errors in src/ui/{StartButtons,SaveError,UpdateNote}.tsx and their styles.
  - [x] [worker] Bring pause, graphics settings, comics, explanation cards and rotation into the same design in src/ui/{PauseOverlay,Comic,RotateHint,FullscreenNote}.tsx and their styles.
  - [x] [worker] Cover pause, graphics, comic, explanation and fullscreen layouts at both text sizes and the smallest landscape, including picture and text fit, viewport safe edges and a portrait round trip.
  - [x] [worker] Check opened night sections and skill details for layout at all four landscape sizes and both text scales.
  - [x] [worker] Check night focus boundaries and fitting-card focus return at all four sizes and both text scales.
  - [x] [worker] Check night screens for Ukrainian text at all four sizes and both text scales, including opened cards and the supplies hint.
  - [x] [worker] Check night screens for contrast and accessible labels at all four sizes and both text scales, including opened cards and hints; fix failures.
  - [x] [worker] Check night screens for safe edges at all four sizes and both text scales, including opened cards and hints; fix failures and inspect 844×390 pictures in Chromium and WebKit.
  - [x] [worker] Keep keyboard focus through skill confirmation, cancellation and closing at all four sizes and both text scales.
  - [x] [worker] Check remaining night keyboard order and focus return across sections, opened cards and hints at all four sizes and both text scales; fix failures.
  - [x] [worker] Check pause, graphics and comic accessibility at all four sizes and both text scales.
  - [x] [worker] Complete RL 6 for title, copies and save-error journeys at all four sizes and both text scales.
  - [x] [worker] Check the default evening report, details, history and night transition at all four sizes and both text scales.
  - [x] [worker] Check the weekly report and its chair advice journey at all four sizes and both text scales.
  - [x] [worker] Check ordinary daily advice for days 2–6 at all four sizes and both text scales.
  - [x] [worker] Complete RL 6 for conditional daily advice and remaining report variants at all four sizes and both text scales.
  - [x] [worker] Complete RL 6 for diagnostic report journeys at all four sizes and both text scales.
  - [x] [worker] Check rotation round trips at all four sizes and both text scales.
  - [x] [worker] Complete RL 6 for the patience explanation card journey at all four sizes and both text scales.
  - [x] [worker] Complete RL 6 for the remaining explanation card journeys at all four sizes and both text scales.
  - [x] [worker] Check the fullscreen note in the morning and daytime Bistro at all four sizes and both text scales.
  - [x] [worker] Complete RL 6 for fullscreen note journeys in evening and night, including focus return after dismissal, at all four sizes and both text scales.
  - [x] [worker] Check fullscreen and orientation-lock refusal variants and standalone mode at all four sizes and both text scales.
  - [ ] [worker] Complete remaining RL 6 journey checks, including a whole day by keyboard and by taps without harness commands, and fix failures.

**Stop before sound (owner, 29.12).** Planners open no slice for T51, T52 or T53. When only they are left, the planner ticks nothing of them, writes «Sound waits for the owner» under "Needs owner" and ends with `<<LOOP:BLOCKED>>`.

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
- 2026-12-28: free camera (swipe to pan, pinch to zoom, T63). No highlights of places at all: the player remembers where things are, the 2 s name identifies them.
- 2026-12-27, playtest 2: real steps from product to plate, ware is carried, one person per place, tap areas like the models, names for 2 s only, a living street outside; about 100 more turns.
- 2026-12-29: 50 more turns, to main turn 462, but stop before sound: do not slice T51–T53. On 30.12 the owner added 15 Codex-only turns, to 477. On 31.12: up to 50 more, to 527, still stopping before sound; finish the T50 screens, no further polish of the menu board. When T50 is ticked, say so under "Needs owner" and end with BLOCKED.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Large text at 667×320: the night title wraps to three lines and leaves about 110 px for the section under it.
- T50 night and daytime rail, hints and remaining cards: closed on 31.12 after nine polish turns; not verified against its full acceptance. The last screen check covers the guided route and all ten sections at both text sizes.
- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).

## Handoff

- Fullscreen and orientation refusals and standalone mode: `tests/e2e/fullscreen-variants.spec.ts`; no game code needed changing.
- Importing `src/core/day` before `state` in a spec trips an import cycle; keep the lazy imports in that order.
- Next: the last T50 slice (remaining RL 6 journeys, a whole day by keyboard and by taps). With 8 workers the morning play-through can auto-pause; 2–4 is safe.
