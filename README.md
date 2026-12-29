# Little Bistro

A cozy single-player restaurant RPG / tycoon for the mobile web. A chef father and a restaurateur daughter run a small family bistro: active service by day, strategy and growth by night. The game's language is Ukrainian, so text in «guillemets» below is what the player sees.

**Status:** release candidate. The owner’s first playtest led to changes in guest demand, kitchen controls and the daytime «Бістро» view. The seven-day and late-game playtests, phone checks, hosting choice and sound are still pending. WebGL remains provisional.

## What is in the game

- **Lev** cooks in the kitchen; **Mira** takes orders, serves dishes and takes payment. You can switch between the heroes, but one cannot do the other's work: this is intentional.
- **12 dishes** (from toast and fried eggs to pizza, pasta, salad and pancakes), prices, costs, expiry dates, prep, containers and recipe mastery.
- **Guests:** several types, regulars, a critic, and a guest book with facts you discover yourself.
- **Team:** Taras (cleans and washes up), Sofiia (waiter), Ostap (cook) and Olia (kitchen assistant) with wages, training and priorities; a dishwasher and an electronic queue.
- **Evening and night:** a day report and 30 days of history, night purchasing from several suppliers, the menu board and auto-stop-list, a shop, shifts from 4 to 15 hours and early closing.
- **City:** districts, news, events, weather, a guest forecast, and breakdowns with repairs.
- **Building and looks:** a larger hall, a terrace (closed in rain and frost), station modifications, decor, wall and floor colors, the bistro's name.
- **Skills:** a tree of 31 nodes for both heroes with shared nodes, hidden perks, search, a zoomable map and respec.
- **Family:** a culinary laboratory (4 successful family dishes), a family book with export to a file, and a big choice: «Сімейні традиції» (Family Traditions), «Кухня майбутнього» (Kitchen of the Future) or «Місце для своїх» (A Place for Our Own).
- **Story** told in comics: the starting money, the first evening, the helper, the family dish, the week and the month; new mechanics get short explanations.

## Running it

You need Node.js >= 22.18 (`validate:content` runs TypeScript directly). Local HTTPS in the WebKit tests needs `openssl` on the PATH.

```bash
npm ci                                     # dependencies from the lockfile
npm run dev                                # development server
npm run build && npm run preview           # production build in dist/ and preview
```

The game starts from the «Грати» (Play) screen. `preview:phone` serves the harness to a phone on the local network. For testing, `?shift=1` or `?shift=2` in the address gives a 1 h or 2 h shift (2 or 4 real minutes) from a new game or the next morning, in `npm run dev` and the harness build only.

## Game copy

The game is saved only in this browser. Clearing the browser data deletes it, so save a copy from time to time.

- **Save:** on pause and on the start screen, «Зберегти копію» (Save a copy). The file downloads to the device. If saving fails, the error screen also offers «Експортувати копію» (Export a copy).
- **Restore:** on the start screen, «Відкрити копію» (Open a copy) and pick the file. The copy replaces the current game only after confirmation. If the current game is incompatible with the copy, it is kept as a backup.
- A file that is not a game copy, or is damaged, cannot be opened; nothing changes in that case.

## iPhone without fullscreen

Safari on iPhone does not let a page go fullscreen. The game runs in the visible area, and after «Грати» a note appears: «Повний горизонтальний екран недоступний. Спробуйте додати гру на головний екран.» (Full landscape screen is unavailable. Try adding the game to the Home Screen.) To remove Safari's limitation, share the page and choose "Add to Home Screen", then open the game from that icon. When the game is opened from the Home Screen, there is no note. On Android Chrome the game tries to switch to fullscreen and landscape; this has not been checked on a phone.

## Graphics

On pause, tap «Графіка» (Graphics):

- **Frame rate:** 30 or 60 frames/s (default 60). Choose 30 if the phone gets hot or stutters.
- **Camera motion:** «Як у системі» (follow the system), «Менше руху» (less motion) or «Звичайний» (normal).
- **«Непрозорі панелі» (opaque panels):** panels without transparency. Performance in this mode has not yet been compared on phones.

## Known limitations

- **No sound.** The project owner postponed effects and music.
- **The skill tree has 31 nodes.** The Roadmap's interim target of 80–120 nodes is not reached; it is not a release condition.
- **Phones are not checked.** The checks on iPhone 14 Plus and Pixel 10 Pro are listed in [docs/Phone_Checks.md](docs/Phone_Checks.md); automated tests in desktop browsers do not replace them.
- **The WebGL renderer is provisional.** The final choice depends on testing on devices (T04).
- **Hosting is not chosen** (T21). Offline mode and updates work only over HTTPS or on `localhost`.
- **Old saves do not open.** Support for old saves starts with release 0.1 (TR §4.2). A save of an incompatible version can only be saved as a copy.
- **Heat and battery** have not been measured on devices. FPS, touch response, startup time, save time and memory from TR §6.1 are not measured on phones either; there are only desktop measurements of the simulation step (p95 up to 0.02 ms against a 3 ms budget) and of the `dist` size (2.3 MB, 0.66 MB gzip against a 5 MB budget).
- **After the app closes suddenly** the last seconds of play may be lost: autosave runs every 2 s of game time. Payments, purchases and phase changes are saved immediately.
- **Acceptance is not closed** (TR §8): the "phone" rows are not checked, and the owner's 7-day playtest (Q25) and late-game assessment (Q29) have not been done.
- **Late-game balance** has been checked only by bots. Hire Sofiia and Olia after «Більша зала» (Larger Hall): before that their wages eat up the cash (GDD §15).

## Version and changes

No release number has been assigned yet: `package.json` has version `0.0.0`. A build can be identified by the version in `dist/sw.js` (it changes together with the content), and the harness shows the commit.

- **0.0.0**: renderer selection, comparison of WebGL and Canvas.
- **0.0.1**: technical prototype with two heroes, movement, manual and passive work, pause and restore.
- **0.0.2**: first full day with orders, food, serving, payment, report and a new day.
- **0.1**: first complete seven-day game with content, economy, guests, menu board, 13 skill nodes, the first helper and saving as a copy.
- **0.2**: management, with training, mise en place, expiry dates, building, districts, suppliers, breakdowns and the full skill tree without J01.
- **0.3–0.9**: content depth, with the family laboratory, critic and regulars, shifts up to 15 hours, decor, terrace, the big shared choices and the story after the first week.
- **1.0 (candidate, not released)**: no new mechanics. What remains is checks on iPhone and Pixel (including heat), the owner's playtest and the choice of hosting.

## Commands

```bash
npm run build:harness                      # test build in dist-harness/
npm run preview:phone                      # harness for a phone on the local network
npm run typecheck                          # type checking
npm test                                   # unit tests (Vitest), no watch
npm run validate:content                   # content check: layout, IDs, reachability
npm run test:sim                           # long bot runs, 10–20 minutes, not part of check
npm run check                              # typecheck + test + validate:content + build
npm run test:e2e                           # Playwright: Chromium and WebKit, touch, 844x390
npx playwright install chromium webkit    # browsers for E2E, once per machine
```

`test:e2e` builds both versions and starts previews on `127.0.0.1:4317` (normal build, for smoke) and `127.0.0.1:4318` (harness, for the other tests); both ports must be free. Only the harness exposes `window.__bistro` with the build mode and commit (or `unknown` if git is unavailable). In the harness `?fps=30|60` sets the cap on real frames and `?size=960x540|1280x720` the canvas size (default 60 and 960x540); the normal build ignores these parameters. Screenshots of a failed test are in `test-results/`; rerun its spec with `--trace on` for a trace. The harness start screen has buttons to choose the renderer, size, cap, scene and recording length (`?run=<minutes>`, up to 60) and shows the result with export. A test of game rules alone runs in Chromium only: the list in `playwright.config.ts` for a whole spec, the `oneEngine` tag for one test. Tests in desktop browsers do not replace a check on iPhone or Pixel; see [docs/Device_Testing.md](docs/Device_Testing.md) for how to run one.

## Offline

`npm run build` writes `dist/sw.js` with a list of all built files and a version derived from their content ([scripts/sw-plugin.ts](scripts/sw-plugin.ts)). The normal build registers it from the start screen and shows «Офлайн готово» (Offline ready) when the whole list is cached; after that the game opens without a network. It needs HTTPS or `localhost`: there is no offline mode in `npm run dev` or over HTTP on a local network. The manifest and icons are in `public/` (their source, and the title picture's, is `art/title.py`).

## Documents

Three documents in `docs/` are the source of truth for the project.

| Document | Answers the question | Has the final say on |
|---|---|---|
| [GDD](docs/Little_Bistro_GDD.md) | What the game is and by what rules it works | Game behavior, balance, content |
| [Roadmap](docs/Little_Bistro_Roadmap.md) | In what order we deliver | Release contents, exit gates |
| [Technical Requirements & Tasks](docs/Little_Bistro_Technical_Requirements_and_Tasks.md) | How to implement and verify it | Architecture, tasks T01–T38, checks Q01–Q30 |

If the documents contradict each other, the one with the final say on that matter wins. Fix the discrepancy in all three in the same commit.

**Reading order for an agent:** your stage's row in the Roadmap → the ticket in TR §9 → the GDD sections from the traceability table (TR §9).

Physical checks on phones are tracked in [docs/Phone_Checks.md](docs/Phone_Checks.md) and [docs/Device_Testing.md](docs/Device_Testing.md).

## Agent loop

Claude and Codex take turns doing the work from [loop/PROGRESS.md](loop/PROGRESS.md), one step per turn. The agents alternate 50/50: the next turn goes to the one that did not take the previous one. If an agent has used up its limit, the other one works, and then they alternate again without catching up. 2 hours before the 5-hour limit resets, or 3 hours before the weekly one does, an agent that has used less than 80% takes one more independent step in parallel in its own copy of the project, and below 50% two (Claude: three) (`loop/run.sh --usage` shows the limits). The planner splits tasks into steps and reviews what was done; the workers build.

| Level | Claude | Codex |
|---|---|---|
| Planning, review, `[hard]` | Opus | Sol |
| `[worker]` | Sonnet | Terra |
| `[simple]` | Haiku | Luna |

The loop is controlled by one interactive Claude Code session on Opus. To start it, tell the session: "Follow loop/CONTROLLER.md".

```bash
loop/run.sh 20      # 20 turns by hand; Ctrl-C stops
loop/run.sh --help  # other options
loop/run.sh --split # how many turns each one finished
loop/test.sh        # tests of the loop itself
```

The models are set at the top of [loop/run.sh](loop/run.sh).
