# Phone testing

Step-by-step instructions for the owner: iPhone 14 Plus (Safari) and Pixel 10 Pro (Chrome). Requirements and targets: [TR §6](Little_Bistro_Technical_Requirements_and_Tasks.md#6-performance-energy-and-thermal-requirements). **No checks have been performed yet: all result fields are empty.**

The game is currently a graybox with walking, manual and passive kitchen work, cooking, saving and pausing. New game actions can be checked in §7. Sound is postponed.

## 1. Start on the computer

1. Put the computer and phone on the same Wi-Fi network (not a guest network).
2. Commit your changes: the commit hash goes into the results.
3. In the project directory:

   ```bash
   npm ci
   npm run preview:phone
   ```

4. The command prints lines such as `Network: http://192.168.…:4173/`. This is the phone's address.
5. The server runs while the terminal is open (stop it with Ctrl-C). While it runs, everyone on the network can access the game.
6. If the page does not open, check the network; the firewall must allow port 4173 (Ubuntu: `sudo ufw allow 4173/tcp`).

This is ordinary HTTP on the local network: it is not a PWA and has no offline support. The game sends nothing to the internet.

## 2. Prepare the phones

For both: remove the case, disconnect the charger, charge to 40–80%, use a room at 20–24 °C out of sunlight, set brightness to about 50%, turn off power saving, and keep sound and network settings the same across runs.

**iPhone (Safari):**

1. Settings → General → About: record the iOS version (also the Safari version).
2. Settings → Accessibility → Display & Text Size → Auto-Brightness: turn off.
3. Settings → Display & Brightness → Auto-Lock → **Never**. Otherwise the phone will sleep and interrupt the recording. Restore the setting after testing.
4. Settings → Battery: turn off Low Power Mode and record Battery Health.
5. Turn off orientation lock in Control Center.

**Pixel (Chrome):**

1. Settings → About phone: record the Android version; open `chrome://version` in Chrome and record its version.
2. Settings → Display: turn off Adaptive brightness; set Screen timeout to **30 minutes** (restore it after testing). Touch the screen every few minutes during the long run.
3. Settings → Display → Smooth Display: do not change it, but record its state (when enabled, the display reaches 120 Hz).
4. Settings → Battery: turn off Battery Saver.
5. Turn on Auto-rotate.

## 3. One recorded run

1. Open the `Network` address on the phone (Safari on iPhone, Chrome on Pixel). Enter the address only once; select options with the buttons.
2. Turn the phone to landscape.
3. On the start screen select «Рендерер», «Розмір», «Ліміт», «Сцена» («Звичайна · 10» or «Стрес · 20») and «Запис».
4. Tap «Грати». Recording starts with the first frame. Time on the results screen counts only time while the page is visible. If the fullscreen card appears, tap «Зрозуміло».
5. Do not tap «Назад» or reload the page: the recording will be lost. Occasionally tap stations and tables (this measures Input).
6. When the run ends, the game shows «Результат запису» automatically.
7. Tap **Export JSON** (iPhone: file in Files → Downloads; Pixel: Downloads; if Chrome warns about an insecure download, keep the file). Alternatively, tap «Копіювати JSON» and paste it into notes. If copying fails, select the text in the field below manually.
8. «Новий запис» returns to the start screen with the same selections.

**First run «Проба · 12 с»** on each phone and confirm that the file is saved.

In the JSON: `total` is the entire run, `minutes` is each minute, `interrupted` / `hiddenCount` / `hiddenMs` / `hiddenDraws` describe whether the page was hidden, and `callbacks` counts rAF calls. `tickMs`, `saveMs` and `audioActive` are still `null`: these are not yet in the game. `inputLatency…` is only an estimate (touch to next frame); also judge how it feels yourself.

During a run, «Діагностика» (the gear in the shift HUD) shows current counters. Keep the panel closed during thermal runs.

## 4. TR §6.3 protocol

No charging, USB or DevTools. Let the phone cool to approximately the same state before each run. Do not test in a refrigerator or deliberately heat it. **Stop immediately if the OS warns you or the phone is uncomfortable to hold.**

1. **Control, 30 minutes:** leave the static start screen open at the same brightness. Record battery change and how it feels.
2. **Profiles, 10 minutes each:** run every combination in the tables below on both phones using the «Звичайна» scene. Run the four 960×540 combinations first, then 1280×720.
3. **Stress, 10 minutes:** use «Стрес · 20» with the best profile.
4. **Selected profile, two 30-minute runs on each phone (Q24):** first «Звичайна · 10», then «Стрес · 20» after cooling. In each run, at 0, 5, 10, 20 and 30 minutes record battery charge, back surface temperature at the same point (using an IR thermometer if available), how it feels (cool / slightly warm / warm / hot), screen dimming, stutter and OS warnings. You may look at the phone, but do not hide the page.

Without an instrument, write “temperature: touch only”; do not invent degrees. Repeat a disputed result twice.

**Targets (provisional):**

| Cap | Average FPS | p50 | p95 | Frames >50 ms | Input p95 |
|---|---|---|---|---|---|
| 60 | ≥55 | ≤18 ms | ≤25 ms | <1% | ≤100 ms |
| 30 | ≥28 | ≤35 ms | ≤42 ms | <1% | ≤100 ms |

No regular freezes >100 ms. Over 30 minutes: no warnings or dimming, not “hot”; with an instrument, surface Δ ≤6 °C and temperature ≤38 °C; battery drop ≤5 percentage points and difference from control ≤3 percentage points.

Also check the counter: frames must not exceed the cap on a 120 Hz Pixel; on iPhone with the 60 cap, make sure FPS does not drop to about 55 (TR §6.1).

### iPhone 14 Plus

| Renderer | Size | Cap | FPS | p50 | p95 | >50 ms | Input p95 | Battery before/after | Heat | PASS/FAIL |
|---|---|---|---|---|---|---|---|---|---|---|
| WebGL | 960×540 | 60 | | | | | | | | |
| WebGL | 960×540 | 30 | | | | | | | | |
| Canvas | 960×540 | 60 | | | | | | | | |
| Canvas | 960×540 | 30 | | | | | | | | |
| WebGL | 1280×720 | 60 | | | | | | | | |
| WebGL | 1280×720 | 30 | | | | | | | | |
| Canvas | 1280×720 | 60 | | | | | | | | |
| Canvas | 1280×720 | 30 | | | | | | | | |

### Pixel 10 Pro

| Renderer | Size | Cap | FPS | p50 | p95 | >50 ms | Input p95 | Battery before/after | Heat | PASS/FAIL |
|---|---|---|---|---|---|---|---|---|---|---|
| WebGL | 960×540 | 60 | | | | | | | | |
| WebGL | 960×540 | 30 | | | | | | | | |
| Canvas | 960×540 | 60 | | | | | | | | |
| Canvas | 960×540 | 30 | | | | | | | | |
| WebGL | 1280×720 | 60 | | | | | | | | |
| WebGL | 1280×720 | 30 | | | | | | | | |
| Canvas | 1280×720 | 60 | | | | | | | | |
| Canvas | 1280×720 | 30 | | | | | | | | |

## 5. Hidden page, 5 minutes (both phones)

1. Select recording «1 хв», tap «Грати» and wait about 20 seconds. Record tick and draws in «Діагностика».
2. Minimize the browser (to the home screen) and wait 5 minutes.
3. On return, check that tick and figures are stationary and frames are no longer drawn. Tap «Продовжити»: tick and figures should move again without a jump or acceleration.
4. Wait for the result and export it. Expected: «Запис перерваний», `hiddenCount` 1, `hiddenMs` about 300000, `hiddenDraws` 0 or a few frames, about 60 seconds recorded.
5. If the page reloaded and the recording disappeared, record that result too.

Game time advances after 09:00; closing starts at 6000 service ticks, followed by evening. Start a new game for this test if you have reached that boundary.

| Phone | Page survived | Tick stopped / resumed | No jump | hiddenMs | hiddenDraws | PASS/FAIL |
|---|---|---|---|---|---|---|
| iPhone 14 Plus | | | | | | |
| Pixel 10 Pro | | | | | | |

## 6. 20 lock cycles (both phones)

1. Select recording «10 хв» and tap «Грати». Open «Діагностика», record «Об’єкти / текстури», and close the panel.
2. Repeat 20 times: record tick, lock the phone with its button, wait a few seconds and unlock it. Tick and frame should stay still until «Продовжити» is tapped; afterward tick should advance without a jump and a tap on a station should respond. Start a new game if necessary.
3. Record «Об’єкти / текстури» again: they should be unchanged. Wait for and export the result; expect `hiddenCount` 20 for one recording or 20 in total across several recordings; save every export.

| Phone | Objects/textures before → after | hiddenCount | Tick / resume each time | Tap works each time | Unexpected sound | PASS/FAIL |
|---|---|---|---|---|---|---|
| iPhone 14 Plus | | | | | | |
| Pixel 10 Pro | | | | | | |

This checks counters, not process memory; heap can be inspected separately using Web Inspector (Mac) or Chrome DevTools, not during a thermal run.

## 7. Saving: reload and browser closure (Q11/Q12, both phones)

The game saves every 20 ticks (2 seconds), and immediately on pause, minimizing or «Назад». Without pausing, at most about 20 ticks can be lost. Walking, counter work and heating are checked separately below.

Select «Без запису». Tick is visible in «Діагностика». Start each separate scenario with «Нова гра»; closing starts at 6000 service ticks. Between steps do not change the computer's address or the mode (tab or Home Screen app), and do not clear browser data, or the save will be different. On iPhone test Safari and the Home Screen app separately.

After each return expect «Продовжити» on the start screen (not «Грати»), followed by the «Пауза» screen; tick stays still for 30 seconds; after «Продовжити» it advances without a jump.

1. **Reload.** Wait until tick exceeds 100, note the tick and reload the page. If you had to leave fullscreen or the game paused, record the paused tick: exactly that tick must be restored. Otherwise the restored tick must be no more than 25 ticks below the observed value (allowing for reading time).
2. **Quick exit.** Tap «Пауза», record tick, then tap «Назад» and immediately «Продовжити», five times in a row. Each time tick is the same as before «Назад».
3. **Close immediately after saving.** Tap «Пауза», record tick, wait 2 seconds, swipe the browser away from the app list and reopen it. Exactly that tick should be restored.
4. **Interruption between autosaves, three times.** While playing, without pausing, force-restart the phone (iPhone: press volume up, volume down, then hold the side button until the logo; Pixel: hold the power button until restart). Note the last tick seen. The restored tick must be no more than 25 ticks below it. If a system menu appeared before shutdown, the game may have saved on pause: note this.

Any save error screen or «Грати» instead of «Продовжити» is FAIL.

### Additional actions and restoration

For each row start with «Нова гра», then perform the specified action. Lev works only in the kitchen, Mira only in the hall. The kitchen works only for an order: wait for the first guest (around 09:01), select Mira, tap the guest's table while they are ordering and watch the ticket. Select Lev for kitchen work. Toast is assembled at the counter first; tea and eggs go straight to the stove. To get manual counter work with any dish, cook it, remove it from the stove and tap the counter. There is no actual chopping: the board only responds «Нічого нарізати». Use the browser's system Reload command. After reload tap «Продовжити» on the start screen, then «Продовжити» on pause. Tick must stay still until resume; the action must be preserved or have no extra progress.

1. **Reload mid-walk:** tap a hero portrait, then a station in that hero's current zone away from their position. When «У дорозі» appears on the portrait, reload before arrival.
2. **Reload mid-work:** start counter work, make one swipe on «Торкайся, щоб збирати», and reload during «Збирає».
3. **Reload mid-heating:** tap the stove, wait for «… на плиті» and reload before it is ready.
4. **System-edge swipe:** during manual counter work, start a swipe on the pad and interrupt it with a system gesture from the screen edge. The page must not go back and the unfinished gesture must add no progress; the pad must work again afterward.
5. **Two fingers:** during manual counter work, touch the pad with one finger, then another; release both. One gesture must not add extra progress or a portion, and the pad remains usable.
6. **Portrait switch during work:** during manual counter work, tap the other hero's portrait, then return to the first. Progress is preserved, an unfinished swipe is not counted, and the manual pad is available on return.

| Phone / mode | Mid-walk reload | Mid-work reload | Mid-heating reload | System-edge swipe | Two fingers | Portrait switch | PASS/FAIL |
|---|---|---|---|---|---|---|---|
| iPhone 14 Plus, Safari | | | | | | | |
| iPhone 14 Plus, Home Screen | | | | | | | |
| Pixel 10 Pro, Chrome | | | | | | | |

| Phone / mode | 1. Tick before/after | 2. Tick ×5 | 3. Tick before/after | 4. Tick before/after ×3 | No jump | PASS/FAIL |
|---|---|---|---|---|---|---|
| iPhone 14 Plus, Safari | | | | | | |
| iPhone 14 Plus, Home Screen | | | | | | |
| Pixel 10 Pro, Chrome | | | | | | |

### Kitchen: toast and dishes (Q05/Q07/Q10)

On each phone start a new game and use Hero 2 to take a toast order. With Hero 1, do about half the counter work manually, tap «Хай робить сам» and wait for completion. Cook the toast on the stove, plate it and put it on the serving counter. With Hero 2, collect it, serve it and take payment. Check the cash total and that the portion was assembled only once. Wait for the dishes to return or use Hero 2 to clear a dirty table; use Hero 1 to tap the sink and wash the plate, then Hero 2 to clear another dirty table. Check the clean and dirty dish counters and that a guest can sit at the cleared table. If the guest did not leave dishes on the table, repeat with the next guest.

| Phone / mode | Half manual / rest automatic | Payment | Washing / clearing | PASS/FAIL |
|---|---|---|---|---|
| iPhone 14 Plus, Safari | | | | |
| iPhone 14 Plus, Home Screen | | | | |
| Pixel 10 Pro, Chrome | | | | |

### Full day and screen transitions (Q01/Q15/Q16/Q27)

On each phone start a new game without recording and play without opening early. Time active play: morning and service together last 660 seconds, followed by up to 60 seconds of closing while the last guests leave. Exclude pause time during system interruptions. Record time, number served and cash.

In the evening report check revenue, expenses, result and cash; reload, restore the game and check the same report and amount. Quickly tap «До ночі» twice. Reload at night, restore the game and quickly tap «Перейти до ранку» twice: only Day 2 should begin, without a repeated charge. On both strategy screens check in «Діагностика» that tick and draws are stationary; next morning they move again without a jump. Record the result; repeat separately on iPhone from Home Screen.

| Phone / mode | Active time to closing / evening | Report and reload | Double taps / Day 2 | Tick and draws | PASS/FAIL |
|---|---|---|---|---|---|
| iPhone 14 Plus, Safari | | | | | |
| iPhone 14 Plus, Home Screen | | | | | |
| Pixel 10 Pro, Chrome | | | | | |

### Night, shopping and menu board (Q08/Q19)

On each phone start a new game, play Day 1 and tap «До ночі» (on iPhone repeat separately from Home Screen).

1. **Report.** Check revenue, expenses and cash; scroll the report with a finger.
2. **Shop.** Buy «Дошка»: the button changes to «Куплено» and cash drops by 250 ₴ once, including after a quick double tap.
3. **Stock.** Scroll to the end of the list, add with «+» and remove with «−». «Назад» must not cover any button. Buy little enough for at least one dish to run out on Day 2 (remaining stock from Day 1 also counts). Reload: cash, stock and «Куплено» are preserved.
4. **Menu.** Remove and restore a dish.
5. **Day 2.** Tap «Перейти до ранку», «Відкрити», and serve guests with both heroes until a dish runs out. Select the second hero and tap the entrance: the daughter writes the board, with unavailable dishes crossed out. Check that the board is visible and does not hide guests at tables or in the queue, including in «Огляд». Reload: the board is unchanged.
6. **Next guest** orders only what remains. When nothing remains and the board has been rewritten, the guest leaves with «Гість прочитав дошку · доступних страв немає», and the report includes «Пішли після дошки меню».

| Phone / mode | Report | Purchases and reload | Back and taps | Board and reload | Guest and reason | PASS/FAIL |
|---|---|---|---|---|---|---|
| iPhone 14 Plus, Safari | | | | | | |
| iPhone 14 Plus, Home Screen | | | | | | |
| Pixel 10 Pro, Chrome | | | | | | |

### First two minutes (T19, Q25)

On each phone start «Нова гра» and do only what the hint card says; time from «Відкрити» to the first guest's payment (target: under 90 seconds).

1. **Morning.** Read through the comic. Is it clear who does what and what the 900 ₴ will be used for? After the last panel, check whether «Відкрити» is visible.
2. **First guest.** The card guides you through heroes and stations to payment; the station under the arrow is easy to find. At the counter and sink try both tapping the panel and «Хай робить сам». A second short conversation follows payment.
3. **Evening and night.** Wait for the day to end: skip the evening comic and reread it on pause. Tap «До ночі»: the card leads to «Магазин», outlining the tab and then the purchase button. Buy the suggested item.
4. **Reload.** Reload after payment, in the report and at night: no comic or conversation already seen repeats. There is a new short conversation the next morning.

| Phone / mode | Time to payment | Without outside help | Dialogue readable and unobtrusive | Night purchase | PASS/FAIL |
|---|---|---|---|---|---|
| iPhone 14 Plus, Safari | | | | | |
| iPhone 14 Plus, Home Screen | | | | | |
| Pixel 10 Pro, Chrome | | | | | |

### Skill map and two days with the book (T20, Q17/Q28)

On each phone start a new game; repeat on iPhone from Home Screen. Serve and take payment from a guest on Day 1, check the report and buy an item or food at night. Open «Книга»: it explains that «Цікаві спостереження» is required. In «Навички» find «Не перша моя сковорідка» and read why it is locked; drag the map with a finger, zoom in and out, and check node size and text scrolling. Learn «Цікаві спостереження» and check that the transition to morning is available on every tab.

Start Day 2, serve a guest with both heroes and watch for the short message about a new observation. The next night open «Книга»: check the line, visit count, fact, day, observation count and unknown facts. Reload and check the same entry. Note whether you want to play another day.

| Phone / mode | Map, text and buttons | Two days and fact | Reload | Impression | PASS/FAIL |
|---|---|---|---|---|---|
| iPhone 14 Plus, Safari | | | | | |
| iPhone 14 Plus, Home Screen | | | | | |
| Pixel 10 Pro, Chrome | | | | | |

### Safe update (T21, Q23)

HTTPS hosting and two builds are required: an old one and a new one. On both phones (also from the Home Screen icon on iPhone):

1. Open the old version, wait for «Офлайн готово» and start a day.
2. While the day is in progress, place the new build on the same origin. The game must not reload or offer anything.
3. Play through to evening: «Оновити гру» appears beneath the report heading (the new version downloads first, so this may take a few seconds). Tap it and check that the game reloads, «Продовжити» leads to the same evening with the same cash, and the prompt disappears.
4. For subsequent builds repeat at night (the button is near «Перейти до ранку» and does not obstruct it) and on the title screen after reloading.
5. Before updating, open the old version in a second tab; update the first; in the second tap «Продовжити» or «Грати»: the kitchen should open.
6. Place another build, open the game and turn on airplane mode during loading (or immediately after opening the evening report). Close and reopen the game in airplane mode: the old version works and the save remains. Turn the network on: the prompt appears on the evening or title screen.
7. In airplane mode check the updated version: reload, «Продовжити», new game.

Record models, OS and browser versions, and results. Physical checks have not yet been performed.

## 8. Evidence template

Use a copy for each important run. Save JSON and photos in `docs/evidence/`.

```text
Build/commit:             Device/OS/browser:
Mode/resolution:          Fixture/day/seed:
Ambient/brightness/charge/network:
Duration:                 FPS avg / p50 / p95 / >50ms:
Input p95:                Tick p95 / save p95:
Battery start/end:        Static-control battery delta:
Surface T0/T5/T10/T20/T30 (method):
Observed heat / dimming / warnings / stutter:
Lifecycle checks:         Evidence path (JSON/trace/photos):
Result PASS/FAIL/BLOCKED:  Changes / retest required:
```

## Decision

- Renderer (WebGL / Canvas):
- Default cap and size:
- Date and commit:
