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
- [ ] T18 Reputation dimensions/weights (contract: TR §3.3 «T18 reputation»)
  - [x] [worker] Let guests judge the visit in the core: `reviews.ts` with one review per guest on leaving, only over what they lived through, the weights of GDD §7 in content, greeting by hero 2 (taking the order, or arriving at the entrance while guests queue), `reputation` updated once on entering the evening and used by the next day's demand instead of the fixed 65, and schema 18. Files: src/core/{reviews,guests,orders,day,state,clock}.ts, src/content/guests.ts, scripts/validate-content.ts, src/platform/snapshot.ts, tests/fixtures/save-v17.json, tests/unit/{reviews,guests,day,snapshot,stress}.test.ts. Done when: unit tests check the score by hand for each way of leaving, find no quality key for a guest who never ate and no review for `full`, `informed` or a queue sent home at closing, move the rating once although the evening is reloaded, keep it without reviews, and hold demand at the cap of 1.8 guests per table and hour at a rating of 100.
  - [x] [worker] Show the rating and why it moved: stars from the committed state in the HUD instead of «Рейтинг: 0», and in the report the stars before and after, the number of reviews and the groups by main factor, each with its count and one line of what to do about it; a greeted guest shows a short smile in the scene. Files: src/ui/{Hud,DayReport}.tsx, src/app/{session,App.tsx}, src/content/reviews.ts (texts), src/scene/{BistroScene,grayboxAtlas}.ts, src/styles/main.css, tests/unit/{dayReport,session}.test.ts, tests/e2e/day.spec.ts. Done when: unit tests check the groups against a day with a slow, a refused and a happy guest and find no reason that did not happen; day.spec sees the new stars in the report, after a reload, and in the HUD of the next morning, and the report still scrolls at 667×320.
- [ ] T19 Tutorial story (contract: TR §3.3 «T19 growth», «T19 story»)
  - [x] [worker] Give both heroes experience: `growth.ts` with XP from served dishes, paid guests and a profitable day, levels that carry the rest over, 1 SP each, the Day 1 gift, and schema 19. A level shows as a message by day, and the evening report shows XP gained, level and free SP of each hero. Files: src/core/{growth,day,clock,commands,state}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/DayReport.tsx, tests/fixtures/save-v18.json, tests/unit/{growth,day,snapshot,session,stress}.test.ts. Done when: unit tests cover quality 79 and 80, two levels from one gain, the profit bonus once and not on a loss, the gift only with no SP, a reload in the evening giving nothing twice, and the scripted Day 1 leaving hero 2 at least 1 SP over 20 seeds.
  - [x] [worker] Teach the first service: `hintOf(state)` with `learned`, the hint card with «Зрозуміло» and «Без підказок», the outlined station, the list and the switch on the pause screen, the scripted first guest `g1-1`, and schema 20. Files: src/core/{story,guests,orders,commands,state}.ts, src/content/story.ts, src/platform/snapshot.ts, src/app/{session,App.tsx}, src/ui/{HintCard,PauseOverlay,Hud}.tsx, src/scene/BistroScene.ts, src/styles/main.css, tests/fixtures/save-v19.json, tests/unit/{story,guests,snapshot,session}.test.ts. Done when: unit tests walk the first order in the usual order and in a mixed one, skip a hint, turn hints off and on, keep all of it over a reload, find the other seven guests of a seed unchanged, and find a hint for no action that the core would refuse; the card covers no control at 667×320.
  - [x] [worker] Split the work between Лев and Міра in the core and the scene, as the owner decided (contract: TR §3.3 «T19 roles», GDD §2 LOCK): home zones in content, the `other-hero` refusal for walks, tasks and uses, food crossing only at the pass, the notice that names whose work it is and offers the switch, hints that never ask for foreign work, and a new save schema with its migration. Correct the older contract lines that say «either hero». Files: src/content/heroes.ts, src/core/{state,commands,tasks,orders,heat,paths,story}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{Hud,HintCard}.tsx, src/scene/BistroScene.ts, a fixture of the previous schema, their unit tests, and browser specs that used one hero for everything. Done when: unit tests refuse every foreign entry for each hero while changing nothing, show that neither hero alone can take an order from the table to payment while both together can, and load an old save with a hero, a task and food on the wrong side without losing an order, ware or money; the stress test never gets stuck; service.spec plays a guest with both heroes.
  - [x] [worker] Make everything the player sees Ukrainian: a Ukrainian name for every layout entry in content, drawn on the station signs instead of IDs such as `stove` and `table-1`, and «Лев» and «Міра» instead of «Герой 1/2» in portraits, hints, messages, reports and accessibility labels. Check the page title, manifest, errors and pause screen too; IDs in code and the dev panel stay as they are. Files: src/content/{layout,heroes}.ts, src/scene/{grayboxAtlas,BistroScene}.ts, src/ui/{Hud,HintCard,DayReport}.tsx, src/app/session.ts, scripts/validate-content.ts, index.html, tests that look for the old names. Done when: validate:content refuses a layout entry, hero or other named content without a Cyrillic name, no «Герой 1» or English label is left in a screenshot of the kitchen, the hall and the overview at 844×390, and long names fit their signs.
  - [x] [worker] Tell the story and play it: the four short scenes of Lev and Mira, and the night hints that lead to the shop. Files: src/content/story.ts, src/core/story.ts, src/ui/{StoryLines,NightScreen,DayReport}.tsx, src/app/{session,App.tsx}, src/styles/main.css, tests/unit/story.test.ts, tests/e2e/tutorial.spec.ts, docs/Device_Testing.md, loop/PROGRESS.md. Done when: tutorial.spec starts from an empty slot and, only by following the hints with real taps, opens the bistro, serves and charges the first guest within 90 game seconds of opening, then (with the test clock) reaches the evening and buys the hinted item; a reload shows no seen scene again, and it passes in Chromium and WebKit. Add phone steps for the first two minutes under Needs owner.
- [ ] T20 Minimal skills graph + guest book (contract: TR §3.3 «T20 skills»)
  - [x] [worker] Add skills and the guest book to the core: the four nodes in content with validation of IDs, prerequisites and cycles, `ALLOCATE_SKILL`, the effects of F01, F03 and D03, the facts that D01 opens, and schema 22. Files: src/content/skills.ts, src/core/{skills,book,tasks,heat,guests,orders,growth,commands,state}.ts, scripts/validate-content.ts, src/platform/snapshot.ts, tests/fixtures/save-v21.json, tests/unit/{skills,book,tasks,heat,snapshot,stress}.test.ts. Done when: unit tests refuse a skill by day, locked, owned and without SP while changing nothing, spend SP once over a reload, compare each effect with and without its node, record nothing before D01, give a fact's XP once, call a fact typical on the third sighting only, and reload a save with a longer boost and a greeted guest's extra patience.
  - [x] [worker] Show the skill map at night: tab «Навички» with the map, finger scrolling, + and −, nodes by shape and state (owned, available, locked), and the details with the exact effect, price and what is missing; buying shows as done after its commit, and a night hint points to D01. Keep «Перейти до ранку» in reach on every tab without scrolling to the end. Files: src/ui/{SkillTab,NightScreen}.tsx, src/app/session.ts, src/content/story.ts, src/styles/main.css, tests/unit/session.test.ts. Done when: unit tests cover a double tap, a failed commit and its retry; at 667×320 nodes and buttons are at least 44 px at the smallest zoom, the details cover no node that is needed to close them, and long text scrolls inside.
  - [x] [worker] Show the guest book and play the whole slice: tab «Книга», a short message for a new fact, then the Roadmap §5 demo from an empty slot. Files: src/ui/{BookTab,NightScreen}.tsx, src/app/session.ts, src/content/guests.ts (lines), src/styles/main.css, tests/unit/session.test.ts, tests/e2e/skills.spec.ts, docs/Device_Testing.md, loop/PROGRESS.md. Done when: skills.spec passes in Chromium and WebKit: from the evening of Day 1 it reads F03 as locked and why, buys D01, zooms and scrolls the map at 667×320, starts Day 2, serves a guest, and finds the first fact in the book the next night and after a reload (Q17, Q28). Add phone steps for the map and a two-day playtest under Needs owner.
- [ ] T21 Offline cache/manifest (contract: TR §5.4 «T21»)
  - [x] [worker] Make the game open without a network: the build plugin that writes `sw.js`, the manifest with our own icons, registration from the title, «Офлайн готово» only after the whole list is cached, and a clear message when the first load was cut short. Files: vite.config.ts, scripts/{service-worker.js,sw-plugin.ts}, public/ (manifest, icons), index.html, src/platform/offline.ts, src/ui/StartButtons.tsx, src/app/App.tsx, playwright.config.ts, tests/unit/offline.test.ts, tests/e2e/offline.spec.ts, README.md. Done when: offline.spec, in Chromium and WebKit, waits for «Офлайн готово», stops its own server, reloads, continues the save and starts a new game with no request leaving the origin; a file that fails to download leaves the status off and the game playable (Q22). If WebKit cannot run workers in Playwright, say so in the spec and add the check under Needs owner.
  - [x] [worker] Prepare the worker for safe updates: explicit activation message, retain old caches, and serve old cached assets to another tab after a new worker claims it. Files: scripts/service-worker.js, tests/unit/offline.test.ts. Done when: unit tests cover waiting for explicit activation, old chunks, the new navigation shell and an interrupted install.
  - [x] [worker] Finish safe updates: a waiting version is offered only on the title, in the evening and at night, and the tap saves, activates and reloads; the previous version's files stay cached for another tab. Files: src/platform/offline.ts, src/ui/{UpdateNote,DayReport,NightScreen,StartButtons}.tsx, src/app/{session,App.tsx}, tests/unit/offline.test.ts, tests/e2e/offline.spec.ts, docs/Device_Testing.md, loop/PROGRESS.md. Done when: offline.spec serves a second build during a day and sees no reload and no offer until the evening, then the new version with the same save after the tap; an update cut off halfway leaves the old version working offline, and a failed save cancels the update (Q23 partial). Add phone steps, including the iPhone Home Screen and airplane mode, under Needs owner.

## R3: 0.1

- [ ] T22 0.1 content: recipes, guests, items, 13 nodes, seven days
- [ ] T23 First passive worker (cleaner/dishwasher via D11)
- [ ] T24 Save hardening
- [ ] T28 Art/audio pass
- [ ] T33 Headless 30/100-day simulations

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

## Needs owner

- T21 update (needs HTTPS hosting): on both phones follow `docs/Device_Testing.md` §7 «Безпечне оновлення», including airplane mode and the iPhone Home Screen. Checked so far only in Playwright Chromium and WebKit on the desktop against localhost; no physical device check has been run.

- T21 offline: needs HTTPS hosting (see below). Then on both phones: open the game, wait for «Офлайн готово», turn on airplane mode, reload, continue and start a new game; on iPhone also from the Home Screen icon, and say whether the icon and name look right. Checked so far only in Playwright Chromium and WebKit on the desktop against localhost; no physical device check has been run.

- T20 two-day playtest: on both phones, follow `docs/Device_Testing.md` §7 «Карта навичок і два дні з книгою», including map finger scrolling and the iPhone Home Screen; report whether another day feels appealing. No physical device check has been run.

- T20 skill map: on both phones, open «Навички» at night, drag the map with a finger, try + and −, tap nodes and learn «Цікаві спостереження»; scroll the long text beside the map and check that «Перейти до ранку» stays easy to hit on every tab. No physical device check has been run.

- T19 first two minutes: on both phones, follow `docs/Device_Testing.md` §7 «Перші дві хвилини»: from «Нова гра» play only by the hints, time the first payment (aim: within 90 s of «Відкрити»), say whether the heroes' lines are easy to read and in nobody's way, and whether the night card makes clear what to buy and why. No physical device check has been run.

- T19 names: on both phones, check that the station signs can be read in focus and in «Огляд», the two-line «Повернення посуду» too. No physical device check has been run.

- T19 roles: on both phones, tap the other hero's work in focus and in «Огляд»: nobody should walk, «Це робота …» and «Перемкнути» should be easy to read and hit, and the red frame on the tapped station easy to tell from the yellow one. Play two or three orders and say whether switching feels like the point of the game or like a chore. No physical device check has been run.

- T19 hints: on both phones, start a new game and follow the hint card through the first order: it should cover no button or station you need, its two buttons should be easy to hit, the outlined station easy to spot, and the hint list on the pause screen should scroll with a finger. No physical device check has been run.

- T19 experience: on both phones, check the level message during a day (also together with «Оплачено») and the «Досвід» block of the evening report at landscape size. No physical device check has been run.

- T17 night demo: on both phones, follow `docs/Device_Testing.md` §7 «Ніч, закупівля та дошка меню», including iPhone Home Screen. No physical device check has been run.

- T17 chalkboard: on both phones, check the board, crossed-out dishes, entrance tap and turn-away notices. No physical device check has been run.

- T17 night tabs: on both phones, check stock and basket, buying equipment, menu changes, scrolling and touch targets at landscape size, including iPhone Home Screen. No physical device check has been run.

- T16 full real-time Day 1 and change of day: follow `docs/Device_Testing.md` §7 on both phones, including iPhone Home Screen. No physical device check has been run.

- T16 demand and clock HUD: on both phones, check the day, clock and «Відкрити» control through early opening and the next morning. No physical device check has been run.

- T16 evening report and night: on both phones, check the figures, scrolling and both next-phase buttons at landscape size; no physical device check has been run.

- T14 Q05/Q07/Q10 kitchen: follow the toast, payment, washing and table-clearing steps in `docs/Device_Testing.md` §7 on both phones (also iPhone Home Screen). No physical device check has been run.

- T13 Q07/Q11 on both phones: tap «Грати», seat a guest, take the order, cook with Лев (a toast is assembled at the counter first), plate at the counter, pass the food to Міра, serve, reload with payment pending, resume and collect payment; tap the desk again and reload to confirm cash increased only once. No physical device check has been run.

- T13 order HUD: on both phones, with two orders, food in both heroes' hands and the Home Screen note open on iPhone, check that tickets, «Відмовити», «Викинути» and the notice are easy to hit, the ticket list scrolls with a finger when there are three, and the camera shift when an order is taken is comfortable. No physical device check has been run.

- T13 guest notices: on both phones, view the kitchen while guests want to order or pay and while patience falls below a quarter; check the notice and its reasons, then switch to the dining room and overview. No physical device check has been run.

- T04: hardware gate pending. Run the preview on iPhone 14 Plus and Pixel 10 Pro after T09, record versions and profile results, then confirm the renderer. WebGL is provisional.
- T03: on both phones, check with the dev panel that real draws stay near 60 and 30 (see TR §6.1, 60 Hz note).
- T31: follow `docs/Device_Testing.md` on both phones (profile runs, 30 min normal and stress runs for Q24, 5 min hidden, 20 lock cycles) and fill in the empty results; this also covers the T03 and T04 checks.
- T08: check safe areas, rotation, touch and browser chrome on both phones; no physical device test has been run. Also tap «Грати» on each: Pixel Chrome should go fullscreen and landscape with no note; iPhone Safari should show the Home Screen note (none when opened from the Home Screen); leave fullscreen and confirm the game still takes taps.
- T09: after wiring, verify Q02/Q27 on both phones with a 5 min interruption and 20 lock cycles. Check frozen tick, draws and explicit resume. Also: notification shade, app switcher, Safari back/forward (BFCache), leaving fullscreen and turning the phone 180° each pause and «Продовжити» works after each; starting with «Грати» (upright too) shows no pause. Also tap «Пауза» and «Продовжити» on both: the static frame stays on screen, stations ignore taps while paused, and «Назад» then «Продовжити» works.
- T06: on both phones (also from the Home Screen app), check that «Експортувати копію» on the «Не вдалося зберегти» screen saves a readable file. A full disk is hard to force on a phone; the screen is covered by injected faults in desktop Chromium and WebKit only.
- T06: Q11/Q12 on both phones: follow `docs/Device_Testing.md` §7 (reload, fast leave/re-entry, closing the browser after a save, 3 forced restarts between autosaves; iPhone also from the Home Screen app) and fill in its table. Covered so far only by Playwright Chromium and WebKit on the desktop.
- T07: on both phones, tap overlapping targets under zoom and check that the active hero walks to the selected target and feet track the path. Also pause, lock and reload mid-walk: the hero stays put and finishes the same route after «Продовжити». No physical device test has been run.
- T10: check kitchen, dining and overview framing, portrait switches, resize and reduced motion on both phones; tap stations at both zooms and during a switch, and in overview tap the other zone (a prompt appears, nobody walks); no physical device check has been run.
- T10: on both phones, inspect portrait status during departure and arrival and check the compact notice and controls with safe-area insets; no physical device check has been run.
- T10 Q03 on both phones: walk hero 1 to the pass and hero 2 to the cash desk, then order a long walk for each. Tap the two portraits alternately 20 times as fast as you can: exactly one stays highlighted, the camera ends on that hero's zone and neither hero stops or jumps. Repeat, tapping a station right after the last switch: only the highlighted hero goes to the station you saw under your finger. Then tap «Огляд», reload and tap «Продовжити» on the title: the game waits paused in overview with both heroes where they were (a walk may repeat its last seconds); «Продовжити» again finishes the walks. No physical device check has been run.
- T11: on both phones, tap a piece of counter work through on the panel (cook a dish, then plate it; Device_Testing §7) (quick repeated taps must not zoom the page or select text), use «Хай робить сам» and «Скасувати», and check that no tap on the card moves a hero. On iPhone Safari also check the card beside the Home Screen note. No physical device check has been run.
- T11 Q04/Q05 on both phones: start a swipe and interrupt it with a system-edge gesture, a second finger, rotation and pause; confirm no extra stroke and the pad still works. Swipe half of the counter work, switch portraits, send hero 2 on a walk, return and finish; check progress survives and completion happens once. Also try tap fallback. No physical device test has been run.
- T12: on both phones, tap the stove to load, try again too early, leave and return to take the eggs off; also let them burn and discard them. Check that the stage shapes, colours and messages are clear. No physical device check has been run.
- T12 alerts and Q11 on both phones: put the eggs on with hero 1 and switch to hero 2; an alert should appear when ready, turn urgent, then report them burnt, and hide on hero 1 and in «Огляд». Check that it covers no control. Lock the phone while the eggs are ready, wait, unlock: the stage is unchanged until «Продовжити». Reload mid-heating: the game returns paused and the eggs are ready after only the time that was left. No physical device check has been run.
- T32 phone guide additions: on both phones, fill §7 rows for reload mid-walk, mid-work and mid-heating, system-edge swipe, two fingers on the pad and portrait switch during counter work. No physical device check has been run.
- T32: on both phones, play the Roadmap §4 demo script once on a toast (assemble half, switch, send hero 2, return and finish, heat, lock for a minute, reload mid-walk and mid-plating). No physical device check has been run.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

- T14 kitchen scene: on both phones, check that the plate and cup counts on the signs are legible in the kitchen view and «Огляд», that dirty tables stand out, and that the dish, foam and cloth show which station is being worked. No physical device check has been run.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21): postponed by the owner.

## Handoff

- T21 slices are all ticked; the parent ticket is the planner's. `UpdateNote` offers a waiting build on the title, evening and night; `offline.update(save)` saves, activates, reloads.
- A worker taking over keeps the last cache that was in charge (marked `used-version`) and drops older ones.
- `offline.spec` builds its second version from a copy of `dist/` (`nextBuild`); it passes in Chromium and WebKit.
- Sound and phone checks remain postponed; renderer choice is provisional.
