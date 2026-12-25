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
- [ ] T23 First passive worker (cleaner/dishwasher via D11) (TR §3.3 «T23 helper»)
  - [ ] [worker] Build the helper in the core as TR §3.3 «T23 helper» says: content, hiring, the shift, the wage in the ledger and every sum built on it, and his own work with walks and reservations next to both heroes. Files: src/content/staff.ts, src/core/{staff,state,commands,clock,day,ledger,movement}.ts, src/platform/snapshot.ts. No screen offers him yet. Done when: unit tests show one wage a day also after a reload, a short till ending his shift, no station with two owners, wares adding up over ten seeded days with him, and a save in the middle of his walk and work read back.
  - [ ] [worker] Put the helper into the game: a night tab «Персонал» (who he is, wage, on the shift or not, dismissal, a warning when the till may not cover the wage, and D11 as the way to him), wages in the evening and week reports and in D06, his sprite and current job in the room, the reason when his station is taken, and hiring as a choice of the Day 7 evening. Say what he did today in the evening («прибрав столів», «помив»). Update the D11 text. Done when: a browser test hires him, sees him clear a table and wash without a tap, reloads, and finds one wage in the report.
- [ ] T24 Save hardening (TR §4.2 «T24 copy and import»)
  - [ ] [worker] (free) Let the player keep and open a copy of the game as TR §4.2 «T24 copy and import» says, with the note about losing the data and the request for persistent storage. Files: src/platform/save.ts, src/ui/{StartButtons,PauseOverlay,SaveError}.tsx, src/app/App.tsx. Done when: unit tests cover the replacing transaction (backup kept, a revision changed by another tab, a fault in the middle), and a browser test downloads a copy, starts a new game, opens the copy after its summary and plays on, and sees a damaged and an older file refused with the save unchanged.
  - [ ] [worker] Prove that nothing is lost or doubled at the critical moments T22 and T23 added: buying, selling, the loan, the emergency menu, hiring, and the evening with a wage and a repayment. For each, a failed write and a reload before and after the commit leave one entry and the right till (Q11–Q13, Q15). Add to `offline.spec.ts` an update to a build with a higher `SCHEMA_VERSION`: the old save is refused clearly and can be downloaded (Q23). Fix what fails. Done when: these tests pass.
- [ ] T37 Comic story screens, starting money, light explanations (GDD §11 «Комікс і пояснення», TR §3.3 «T37 comic»)
  - [ ] [worker] (free) Write and draw the four strips and the screen that shows one: `src/content/comics.ts`, `src/ui/Comic.tsx` (props: strip, close) and its own CSS file. Short warm Ukrainian lines in the tone of GDD §2, simple original SVG pictures of Лев, Міра and the bistro, nothing cut off at 667x320, buttons of at least 44 px. Do not wire it into the game. Done when: a unit test checks that every panel has a picture and a text of at most 140 characters, and you have looked at a screenshot of each strip at 667x320.
  - [ ] [worker] Tell the story with the comic: open the strips at their moments, stop time while one is up, mark it when closed, and list the seen ones on the pause screen, as TR §3.3 «T37 comic» says. Drop the short scenes they replace. Done when: unit tests cover the moments and the still clock, and a browser test starts a new game, reads the intro, reloads and does not see it again, reads it from the pause screen, and skips the next strip.
  - [ ] [worker] Explain each new mechanic with one light card when it first matters: the list and the rules are in TR §3.3 «T37 comic». Extend `content/story.ts` and `core/story.ts`; do not repeat what a hint already teaches. Done when: unit tests show every card at its moment, once, after a reload too, and never with hints off, and one browser test at 667x320 shows a card that covers no control.
- [ ] T28 Art/audio pass
- [ ] T33 Headless 30/100-day simulations
  - [ ] [worker] (free) Add a player bot and long runs in `tests/unit/simulation.ts` and `simulation.test.ts`, using only `dispatch` and `step`. `hintOf` with its lessons forgotten names a good next move. Give the bot a pace (a decision every 0.5 s or every 3 s) and a way to spend. Every 100 ticks and after every night command check that `readSnapshot` accepts the state. Run 30 days on several seeds and 100 days on one: no invalid state, no day the game cannot leave, a history of at most 30 days, the till explained by the ledger. Print a table per strategy (guests, losses, result, till, skills, items) and write its main numbers into GDD §15. Change no balance. Done when: it passes in under 20 s.

## R4: 0.2

- [ ] T25 Mise en place
- [ ] T26 Guest management tools
- [ ] T27 Fixed-slot renovation and construction
- [ ] T36 District events, weather, suppliers, breakdowns
- [ ] T29 Full seed graph except J01

## R5 + R6: depth and release

- [ ] T34 Content expansion, family lab, 15h shifts
- [ ] T35 Release candidate checks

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

- Planner bot, 30 days: every state was valid, but a careful player serves all 15–16 guests without any purchase, knows all 13 skills by about Day 14 and holds 9000–14000 ₴ on Day 30. After the simulation and the helper exist, plan a balance slice: more demand or slower hands, so that the burner, the dishwasher and the helper matter.
- Лев can swap at the stove: food that goes on next changes places with the finished dish. Before, chopping ahead ruined one of the two.
- Scenes are moments in `core/story.ts`, texts in `content/story.ts`; `adviceOf` there builds the evening's choices. A new scene that waits for an event goes after the dated ones.
- Show money with `money()` from `content/money.ts`. A new state field needs its check in `snapshot.ts` and a raised `SCHEMA_VERSION` (37 now).
- After a change of the HUD run `viewport.spec.ts`: it found the scene covering the task panel. Name specs with their `.spec.ts`, because the bare word `cooking` also matches the repo folder and runs everything.
- The whole browser suite takes 5 min. Sound and phone checks remain postponed. WebGL is provisional.
