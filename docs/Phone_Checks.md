# Phone checks

What the owner still has to try on the iPhone 14 Plus and the Pixel 10 Pro, newest first. None of it has been done on a real phone; the owner postponed it. Steps are in [Device_Testing.md](Device_Testing.md). Agents add one short line per finished feature under this text and need not read the rest.

- T48 till: on both phones check the payer, table 2 number and Mira during payment in both halls.
- T54 approach validation: no visual or device behavior changed; kitchen layout phone checks remain pending.
- T45 full-screen room: on both phones check that the room fills the screen in both zones, that it does not jump about during a shift with orders open, and compare «Чіткість: Висока» with «Економна» for sharpness, smoothness and heat.
- T45 sheets: on both phones inspect the 3× station edges, rail and cane, and the first visit: how long until the first morning, and «Офлайн готово» in the pause menu.
- T34: on both phones check the dialogue about opening the hall and terrace in the morning bulletin, that the tables are available, and the Day 30 comic.
- T35 tickets: on both phones check that a ticket's table, dish and next step read whole with two orders and a long dish name; only desktop browsers were checked.
- T34: on both phones compare the critic and Ostap together in the hall after the atlas fix. Phone checks pending.
- T35 README: on both phones check the iPhone Home Screen note after «Грати» (and none from the Home Screen icon), and that «Зберегти копію» and «Відкрити копію» work on the start screen.
- T34 R5: on both phones run 30 minutes of a 15-hour shift with the hired team and note heat and smoothness; only desktop core step time was measured.
- T34: on both phones check that the history shows tasting costs under «Списано» after a night in the laboratory.
- T28 controls: on both phones check both landscape directions, safe edges, pause with four comics, night loan and hint, fullscreen note, skill map, touch targets and scrolling; compare opaque mode and performance.
- T22 stove swap: on both phones chop for the next soup while one is cooking, then tap the stove when it is ready and check that it is clear that the two changed places.
- T22 first week: on both phones play Days 2–7 and check that the scenes are not in the way, the choices under the evening report are easy to hit after scrolling and open the right night tab, and the week report reads well.
- T22 night loan: on both phones reach a night with under 200 ₴ and little stock, check that the offer above the tabs reads well beside a hint card and still leaves the list usable, borrow, and say whether the terms and the debt line are clear.
- T22 equipment sale: on both phones buy something at night, sell it back and check that «Продати за …» under a bought item is easy to hit but not hit by accident while scrolling (it sells at once, for half), that the longer rows still scroll well and that the evening report's «Минула ніч» block reads well.
- T22 electronic queue: on both phones buy «Електронна черга» at night (after D11), check the long shop row and that in service a seated guest's ticket appears by itself and is noticeable enough; say whether losing the greeting away from the door feels fair.
- T22 D11 queue: on both phones learn «Я не можу розірватися», start clearing a table, tap «+ дошка» (or «+ стіл N») and cancel with «Далі: … ✕»; check that the buttons beside «Огляд» are easy to hit, do not crowd the task pad and stay clear of the home indicator.
- T22 D06: on both phones learn «Я все порахувала», buy equipment at night and check that the spending block in «Магазин» and «Запаси» reads well and leaves enough of the list in view.
- T22 D04: on both phones learn «Чесна розмова», let a guest wait and tap «Попередити» on the ticket; check that the ticket stays readable with three parts in the row (also with two tickets), that the button is easy to hit beside «Відмовити» and that the room beside the wider column is comfortable.
- T22 timing and input: on both phones time a student meal (20 s) and a grandma meal (30 s), then double-tap «Перейти до ранку» and check that service still waits for «Відкрити».
- T22 D02 book: on both phones open the order breakdown, scroll its visits and check readability and touch targets.
- T22 dishwasher: on both phones learn F14, buy the dishwasher and start a batch at the sink; check the control and the remaining manual washing.
- T22 second burner: on both phones buy it at night and cook two dishes; check both targets, stage signs and hall alerts, including taps when the stations overlap.
- T22 decor and knife: on both phones buy the plant, lamp, record player and (after «Точна рука») the professional knife at night; check the longer shop rows and their figures, and in the morning that the three decorations and the knife can be made out in the room. Buying two items in quick succession: say whether a tap is ever ignored.
- T46 marks: on both phones cook on both burners with the knife bought and three dishes on the pass; check that the knife, the pan tags, the two-line table list by the pass and the dirty count over the sink can be read and are understood.
- T22 pancakes: on both phones learn «Кулінарні спогади», buy the breakfast book and its ingredients, add pancakes («млинці») to the menu, then mix, fry and serve them; check the shop prerequisite, menu and mixing pad at landscape size.
- T22 F02 and F04: on both phones learn «На око» and check that a short swipe counts while assembling but not while chopping; with «Вогонь — мій друг» check that the early warning (message, outlined triangle, notice in the hall) is noticeable, and that the skill map with its new nodes scrolls well.
- T22 prices: on both phones, change a night price and check the menu controls, margin, board and ticket at landscape size.
- T22 guest types: on both phones, play Day 2 or later and check that the office guest, the couple and the gourmet are told apart in the room (the tables hide part of a seated guest), and that the menu's new «Теги» line and the five entries of the book scroll well.
- T22 pasta, soup, hot sandwich: on both phones add each at night, buy its ingredients and cook it through; check the three graybox pictures, the night menu's longer rows and the chalkboard with six or seven dishes.
- T22 salad: on both phones, add «Овочевий салат» on Night 1, buy its three ingredients, then on Day 2 cut it at the board and finish it at the counter; check the cutting pad, the salad picture and the four-line chalkboard.
- T22 ingredients: on both phones check the expanded night stock list and basket controls.
- T18: on both phones, compare the HUD stars with the evening report and the next morning. Check the greeting smile and the advice after a refusal and a paid meal.
- T21 update (needs HTTPS hosting): on both phones follow `docs/Device_Testing.md` §7 "Safe update", including airplane mode and the iPhone Home Screen. Checked in desktop Playwright with Chromium on localhost and WebKit on loopback HTTPS.
- T21 offline: needs HTTPS hosting (see below). Then on both phones: open the game, wait for «Офлайн готово», turn on airplane mode, reload, continue and start a new game; on iPhone also from the Home Screen icon, and say whether the icon and name look right. Checked in desktop Playwright with Chromium on localhost and WebKit on loopback HTTPS.
- T20 two-day playtest: on both phones, follow `docs/Device_Testing.md` §7 "Skill map and two days with the book", including map finger scrolling and the iPhone Home Screen; report whether another day feels appealing.
- T20 skill map: on both phones, open «Навички» at night, drag the map with a finger, try + and −, tap nodes and learn «Цікаві спостереження»; scroll the long text beside the map and check that «Перейти до ранку» stays easy to hit on every tab.
- T19 first two minutes: on both phones, follow `docs/Device_Testing.md` §7 "First two minutes": from «Нова гра» play only by the hints, time the first payment (aim: within 90 s of «Відкрити»), check the first-payment dialogue and whether the night card makes clear what to buy and why.
- T19 roles: on both phones, tap the other hero's work in focus and in «Огляд»: nobody should walk, «Це робота …» and «Перемкнути» should be easy to read and hit, and the red frame on the tapped station easy to tell from the yellow one. Play two or three orders and say whether switching feels like the point of the game or like a chore.
- T19 hints: on both phones, start a new game and follow the hint card through the first order: it should cover no button or station you need, its two buttons should be easy to hit, the hinted station easy to spot, and the hint list on the pause screen should scroll with a finger.
- T19 experience: on both phones, check the level message during a day (also together with «Оплачено») and the «Досвід» block of the evening report at landscape size.
- T17 night demo: on both phones, follow `docs/Device_Testing.md` §7 "Night, shopping and menu board", including iPhone Home Screen.
- T17 chalkboard: on both phones, check the board, crossed-out dishes, entrance tap and turn-away notices.
- T17 night tabs: on both phones, check stock and basket, buying equipment, menu changes, scrolling and touch targets at landscape size, including iPhone Home Screen.
- T16 full real-time Day 1 and change of day: follow `docs/Device_Testing.md` §7 on both phones, including iPhone Home Screen.
- T16 demand and clock HUD: on both phones, check the day, clock and «Відкрити» control through early opening and the next morning.
- T16 evening report and night: on both phones, check the figures, scrolling and both next-phase buttons at landscape size; no physical device check has been run.
- T14 Q05/Q07/Q10 kitchen: follow the toast, payment, washing and table-clearing steps in `docs/Device_Testing.md` §7 on both phones (also iPhone Home Screen).
- T13 Q07/Q11 on both phones: tap «Грати», seat a guest, take the order, cook with Lev (a toast is assembled at the counter first), plate at the counter, pass the food to Mira, serve, reload with payment pending, resume and collect payment; tap the desk again and reload to confirm cash increased only once.
- T13 order HUD: on both phones, with two orders, food in both heroes' hands and the Home Screen note open on iPhone, check that tickets, «Відмовити», «Викинути» and the notice are easy to hit, the ticket list scrolls with a finger when there are three, and the camera shift when an order is taken is comfortable.
- T13 guest notices: on both phones, view the kitchen while guests want to order or pay and while patience falls below a quarter; check the notice and its reasons, then switch to the dining room and overview.
- T04: hardware gate pending. Run the preview on iPhone 14 Plus and Pixel 10 Pro after T09, record versions and profile results, then confirm the renderer. WebGL is provisional.
- T03: on both phones, check with the dev panel that real draws stay near 60 and 30 (see TR §6.1, 60 Hz note).
- T31: follow `docs/Device_Testing.md` on both phones (profile runs, 30 min normal and stress runs for Q24, 5 min hidden, 20 lock cycles) and fill in the empty results; this also covers the T03 and T04 checks.
- T08: check safe areas, rotation, touch and browser chrome on both phones; no physical device test has been run. Also tap «Грати» on each: Pixel Chrome should go fullscreen and landscape with no note; iPhone Safari should show the Home Screen note (none when opened from the Home Screen); leave fullscreen and confirm the game still takes taps.
- T09: after wiring, verify Q02/Q27 on both phones with a 5 min interruption and 20 lock cycles. Check frozen tick, draws and explicit resume. Also: notification shade, app switcher, Safari back/forward (BFCache), leaving fullscreen and turning the phone 180° each pause and «Продовжити» works after each; starting with «Грати» (upright too) shows no pause. Also tap «Пауза» and «Продовжити» on both: the static frame stays on screen, stations ignore taps while paused, and «Назад» then «Продовжити» works.
- T06: on both phones (also from the Home Screen app), check that «Експортувати копію» on the «Не вдалося зберегти» screen saves a readable file. A full disk is hard to force on a phone; the screen is covered by injected faults in desktop Chromium and WebKit only.
- T06: Q11/Q12 on both phones: follow `docs/Device_Testing.md` §7 (reload, fast leave/re-entry, closing the browser after a save, 3 forced restarts between autosaves; iPhone also from the Home Screen app) and fill in its table. Covered so far only by Playwright Chromium and WebKit on the desktop.
- T07: on both phones, tap overlapping targets under zoom and check that the active hero walks to the selected target and feet track the path. Also pause, lock and reload mid-walk: the hero stays put and finishes the same route after «Продовжити».
- T10: check kitchen, dining and overview framing, portrait switches, resize and reduced motion on both phones; tap stations at both zooms and during a switch, and in overview tap the other zone (a prompt appears, nobody walks); no physical device check has been run.
- T10: on both phones, inspect portrait status during departure and arrival and check the compact notice and controls with safe-area insets; no physical device check has been run.
- T10 Q03 on both phones: walk hero 1 to the pass and hero 2 to the cash desk, then order a long walk for each. Tap the two portraits alternately 20 times as fast as you can: exactly one stays highlighted, the camera ends on that hero's zone and neither hero stops or jumps. Repeat, tapping a station right after the last switch: only the highlighted hero goes to the station you saw under your finger. Then tap «Огляд», reload and tap «Продовжити» on the title: the game waits paused in overview with both heroes where they were (a walk may repeat its last seconds); «Продовжити» again finishes the walks.
- T11: on both phones, tap a piece of counter work through on the panel (cook a dish, then plate it; Device_Testing §7) (quick repeated taps must not zoom the page or select text), use «Хай робить сам» and «Скасувати», and check that no tap on the card moves a hero. On iPhone Safari also check the card beside the Home Screen note.
- T11 Q04/Q05 on both phones: start a swipe and interrupt it with a system-edge gesture, a second finger, rotation and pause; confirm no extra stroke and the pad still works. Swipe half of the counter work, switch portraits, send hero 2 on a walk, return and finish; check progress survives and completion happens once. Also try tap fallback.
- T12: on both phones, tap the stove to load, try again too early, leave and return to take the eggs off; also let them burn and discard them. Check that the stage shapes, colours and messages are clear.
- T12 alerts and Q11 on both phones: put the eggs on with hero 1 and switch to hero 2; an alert should appear when ready, turn urgent, then report them burnt, and hide on hero 1 and in «Огляд». Check that it covers no control. Lock the phone while the eggs are ready, wait, unlock: the stage is unchanged until «Продовжити». Reload mid-heating: the game returns paused and the eggs are ready after only the time that was left.
- T32 phone guide additions: on both phones, fill §7 rows for reload mid-walk, mid-work and mid-heating, system-edge swipe, two fingers on the pad and portrait switch during counter work.
- T32: on both phones, play the Roadmap §4 demo script once on a toast (assemble half, switch, send hero 2, return and finish, heat, lock for a minute, reload mid-walk and mid-plating).
- T14 kitchen scene: on both phones, check that clean and dirty stacks are told apart in the kitchen view and «Огляд», that dirty tables stand out, and that the dish, foam and cloth show which station is being worked.
- T23: on both phones, check that the helper's name and job over his head can be read, that he is told apart from Lev and Mira, and that «Персонал» scrolls to its buttons.
- T24: on both phones (Safari tab and Home Screen app), «Зберегти копію» must end in a file that «Відкрити копію» can pick, also after moving it to the other phone.
- T37: after wiring, check all four comics and their touch controls on both phones; only desktop 667×320 screenshots have been inspected.

- T37 wiring: check the pause-screen comic list and replay on both phones; the 667×320 desktop screenshot was inspected, no phone test was run.
- T37 patience card: check placement and touch controls on both phones; only a desktop 667×320 screenshot was inspected.
- T37 work, prices, rating and board cards: check placement and touch controls on both phones; the board card was inspected at 667×320 on desktop only.
- T37 machine, queued work, warning and helper cards: check text and touch controls on both phones; not tested on phones.

- T28 comics: inspect all four strips and their controls on both phones; desktop screenshots only, no phone test has been run.
- T28 room art: inspect both focus views and overview and tap stations on both phones; no phone test has been run.
- T28 character art: check all people and guest bubbles at overview scale on both phones; no phone test has been run.
- T28 skill map: check node readability, pan, zoom and details on both phones; only desktop screenshots were inspected.
- T28 graphics: check 30/60 FPS, motion and opaque controls on both phones; desktop browser tests only, no device check has been run.
- T25 expiry: check the dates and the warning in «Запаси» and the «Прострочені продукти» card on both phones; inspected at 667×320 on desktop only.
- T25: the four Italian dishes are told apart in the hands, on the pass and on a table, and a board with all 12 dishes is readable.
- T25 prep: on both phones check that the board's chooser, the containers on the wall above the shelf and «Є порція» on tickets are readable and cover no control; inspected at 667×320 on desktop only.
- T25 «Останні дні»: on both phones check that the chart reads, a day in the 30-day view can be picked by a tap and the button scrolls the panel into view; inspected at 667×320 on desktop only.
- T26 D05: on both phones tap the clock in service; check that both prices read without scrolling, that «Зачинити раніше» is not hit by accident and that the «Повна посадка» sign is noticed at the door from Mira’s side.
- T26 shift length: on both phones check the four lengths in «Зміна», the seven night tabs on one row, «⏳» and «Перерва» on Lev’s portrait and the price on the F12 node; inspected at 667×320 on desktop only.
- T26 cook: check his label, queued kitchen work and «Персонал» teaching controls on both phones; desktop browser screenshots only.

- T26 waiter: check Sofiia's appearance and order-taking label on both phones; only an enlarged desktop sprite screenshot was inspected.
- T26 waiter delivery: check on a real phone when available; not yet tested.
- T26 assistant: check Olia's appearance and washing label on both phones; offline sprite rendering only.

- T26: Check Olia’s night preparation controls and container errands on a real phone; pending owner.

- T26 D12: check worker levels and priority controls on both phones; desktop screenshot only.
- T26 containers: check the shop text, payment message and tip in the evening report on both phones. Desktop report screenshot only.

- T27 hall: check the larger room, table signs and touch targets on both phones; inspected at 667×320 on desktop only.
- T27 «Будівництво»: on both phones check that the eight night tabs are comfortable to tap, the smaller labels read well and the tables stay clear of controls in the larger hall.
- T36 district bulletin: check forecast, effects and morning headlines on both phones; inspected only at desktop phone-sized viewport.
- T36 suppliers: on both phones check that the three supplier cards in «Запаси» read well and are comfortable to tap; desktop screenshot only.

- T36 breakdowns: on both phones check the bulletin, the broken-station sign in focus and overview, and the «Ремонт» button and panel; untested on real phones.
- T27/T36: check the left morning bulletin scroll and table taps in the larger hall on both phones.
- T29 D08 «Районний радар»: on both phones check that the hour-by-type table under «Зміна» reads well; inspected only at 667×320 in the desktop browser.

- T29 auto-stop-list: check the list and informed departures on both phones; desktop browser only.
- T29 F06 substitutes: check the skill node, the swap line in a ticket and in the prep quote on both phones; inspected only at 667×320 in a desktop browser.

- T29 D09 fittings: check the six station cards and their buttons on the building tab on both phones; inspected only in a desktop browser.

- T29 D10 temporary repair: check the repair panel and countdown on both phones; desktop browser only.
- T29 J02: on the full skill map buy and give back «Сімейна справа»; both confirmations and the reasons that block a refund are readable.
- T29 Q28: on both phones pan the full map at minimum zoom and check the hidden branches after the first write-off and Day 8.
- T34 skill search: on both phones type a name with the keyboard up, check the page does not zoom or stay shifted, and follow the links to «Сімейна справа».

- T34 laboratory: check the trial, naming, and result on both phones; not yet tested.
- T34 family book: check that «Міра: зберегти книгу у файл» leaves a readable Ukrainian file on both phones, and that the four family dishes can be told from their base dishes in hands and on the pass.
- T34 late shifts: check the coverage warning, midnight clock and forecast on both phones; not yet tested.
- T34 freelancer and regular: on both phones tell the two new figures from the others at a table and read Marko's message and book card; not yet tested.
- T34 first-week comic: on both phones read the new second panel and its two small card labels; only a 667×320 desktop screenshot was inspected.
- T34 critic: on both phones tell the critic's figure from the others and read the evening column; only desktop screenshots were inspected.
- T34 decor: on both phones type a bistro name with the keyboard up, check the ten night tabs, and tell the eight pieces, the door sign and the four floor and wall colours apart in the hall; only desktop screenshots were inspected.
- T34 traditions: check the skill details and confirmation on both phones; only a desktop screenshot was inspected.
- T34 future kitchen: on both phones read the node's gain and upkeep in the confirmation and feel whether the quicker stations are noticeable; only a desktop screenshot was inspected.
- T34 «Місце для своїх» and the locked mutually exclusive skills: the phone check is postponed.
- T35 late game: check the night tabs on both phones; checked only in desktop browsers.
- T35: check the evening report and pause on both phones; checked only in desktop browsers.
- T35: on iPhone go through the night tabs with the fullscreen card and after closing it, open the lists and the name field (without page zoom); checked only in desktop browsers.

- T35: check 20 late-game transitions and offline continuation on both phones; checked only in desktop browsers.
- T35 Q matrix: on both phones go through the TR §8 rows marked “phone”; none has been checked.

- T35 Q28: check a full evening report with safe-area insets and the fullscreen card on both phones; browser checks only.

- T34: check the tip description and the evening report on both phones; only a 667×320 browser screenshot was inspected.
- T34 big choices: check that the description and confirmation of the three nodes and the «Чайові» row in the report fit; postponed.

- T34 terrace: on both phones check that the two outdoor tables are visible and comfortable to tap, that it is noticeable that the terrace is closed in rain, and that smoothness does not drop; only 667×320 browser screenshots were inspected.

- T38: phone checks remain pending; the device-testing instructions have been translated.

- T40: on both phones check that a line of five is readable beside the bistro name and menu board, and that the longer rating explanation fits its card; only one 844×390 browser screenshot of the line was inspected.

- T41 ticket priority and patience layout: real phone check pending.

- T41 order of work: on both phones check that the number tags over the stations and pans, the seconds in the stove sign, the pass label and a long step on Lev’s portrait are readable; only 844×390 and 667×320 browser screenshots were inspected.



- T41 room signals: real-phone visibility and patience-bar clearance remain unchecked; renderer choice remains provisional.

- T42 departure signs: check on both phones that the stars and reasons over leaving guests and at the entrance are readable and tell paid from lost in 3 s; only an 844×390 browser screenshot was inspected.

- T42 portrait signal and shift line: check on a real phone; automated 667×320 browser test only.
- T43: at night, check that «Нове» on a tab reads clearly and that the map under «Герої» is easy to reach by scrolling.
- T43 stock basket control: real-phone check pending; only an 844×390 browser screenshot was inspected.
- T43 new-recipe card: check on both phones that its two buttons are easy to tell apart and hit; only an 844×390 browser screenshot was inspected.
- T43 daytime Bistro: phone checks pending; only an 844×390 browser screenshot was inspected. Renderer choice remains provisional.
- T56 shelf: on both phones hit the shelf to put down and take back, and «Відкласти й зняти» at a ready pan; is the «Відкладено» tag readable? Browser checks only.
- Playtest 1 review: check the HUD row with «Бістро», the fullscreen notice and the first hint on both phones, including landscape insets.

- T45: check the 16 figures, hero taps and signs above heads on both phones. Browser checks only.
- T45 room: on both phones look at the kitchen, the hall with every wall and floor colour, and the terrace: are lamps, shelves and brick rich but calm, and do stations, food and people stand out? Browser checks only.
- T46 ware: read the plate and cup counts and tell clean from dirty stacks on the small phone. Browser checks only.
- T46 food: tell the 16 dishes apart on the pass, in hands and on a table on the small phone. Browser checks only.
- T45 motion: check Lev’s steps and the dish in either hand, the seated student and the 2.5× room on both phones. Browser checks only.

- Purchased knife art: real-phone visual check pending; renderer choice remains provisional.
- T46 hall decor: with everything bought, find the window, both wall lamps, the photos and each floor piece on the small phone. Browser checks only.

- Dishwasher placement: real phone check postponed; renderer choice remains provisional.
- T46 fittings: with each fitting in turn, tell which one is on its station on the small phone. Browser checks only.
- T46 purchases: check the books, availability display, ordering terminal and chairs on a real phone; renderer choice remains provisional.
- T46 signs and boxes: read the menu board, the bistro's name and the containers in «Огляд» on the small phone, and find the set-aside dish on the shelf. Browser checks only.
- T46 signals: on the small phone tell the pan stages, low patience, the next dish on the pass with its tables, and a refused tap from a chosen one. Browser checks only.
- T46 title and icons: on both phones add the game to the Home Screen and look at the pot in the round or square icon, then at the title beside its buttons. Browser checks only.
- T46 portraits: on both phones check that the faces beside Lev and Mira, in «Книга» and in «Персонал» are sharp and told apart, and that the bottom row still fits with «Перерва», «Викинути» and a lined up job; 667×320 and 844×390 browser screenshots only.
- T46 icons: on both phones see whether the pictures in stock, shop, menu and order rows can be told apart, the small ones in orders most of all. Browser checks only.
- T46 dishes: compare served dishes, woven mats, ware counts and the ready mark on both phones; browser pictures only, renderer provisional.
- T46 pass: with three dishes on the pass, tell all three apart and read the table tag beside it on the small phone. Browser checks only.
- T46 dish pictures: check the new-recipe cards and preparation chooser on both phones; browser checks only, renderer provisional.
- T46 marks: on both phones see whether the skill, hero-state and section pictures are told apart (24–28 px), and that the face badge and the «Нове» sticker read well. Browser checks only.
- T46 intro: check the signs, savings labels and tap targets on both phones. Browser checks only, renderer provisional.
- T46 comics: on both phones replay all six strips and read the signs on every rendered panel; only desktop browser screenshots have been inspected.
- T46 frame bounds: packed sheet geometry is checked automatically; phone rendering remains untested.
- T46 seeded rooms: check the three views, labels and grey-distinct states on both phones; desktop browser review only.
- T46 guest tags and compact conversation: check readability and the dirty count on both phones; browser checks only, renderer provisional.
- T47: check the 24 guest looks (backpacks, tall hats, headphones, pairs) and seated students on both phones. Desktop previews only, renderer provisional.
- T47 mixed rooms: inspect guest hems, accessories and faces on both phones; four desktop browser sizes only, renderer provisional.
- T48 Mira: check her walking, carrying and work poses on both phones; desktop strips and an 844×390 browser view only.
- T48 cues: check on both phones that the half-second write, talk and reach after a tap can be seen; desktop browser only.
- T48 staff: inspect their work and carried dishes on both phones; desktop browser views only, renderer provisional.
- T48 loading: on both phones check standing figures on a slow connection and a paused restore. Desktop browsers only, renderer provisional.
- T48 guests: on both phones check that eating, smiling and the plate on its way to the hatch can be seen in the full hall. Desktop browsers only, renderer provisional.
- T48 hall and bars: on both phones check the lamps' warm light over each wall colour (canvas blend modes) and the small patience bars in the line. Desktop browser only.
- T48 new guest clips: inspect office workers, freelancers, the regular and Oksana seated on both phones; desktop views only, renderer provisional.
- T54 kitchen places: on both phones check that the dry shelf, drainer, tea corner, shelf and dirty rack are told apart and can each be tapped (grey layout; final art is T60).
- T54, T59 touch and words: on both phones tap places with tickets open and Lev at the counter, tap a small place in «Огляд», and read the 2 s names and table numbers. Desktop browsers only, renderer provisional.
- T54 one person per cell: on a phone, with staff on the shift, check that people stepping aside looks natural and «Чекає місця» is clear.
- Chair side metadata preserves the existing seating layout; real-phone checks remain pending.
- T54 passing: on both phones, watch Mira and a couple cross on one line and check that it reads as passing side by side. Desktop Chromium and WebKit only.

- T54 crowds: inspect the full line, till and staff in all four rooms on both phones; desktop browser scenes only, renderer provisional.
- T54 crowd signals: on both phones check that the one till coin and the small stacked patience bars in a crowded hall read clearly. Desktop browsers only, renderer provisional.
- T48 gourmet, critic and Taras: inspect seated and eating clips on both phones; desktop checks only, renderer provisional.
- T48 couples: on both phones check that the two on a bench read as two people and the bench is noticed; desktop Chromium only, renderer provisional.
- T54 review: on both phones check the full queue, till and table 5 beside «Огляд» at landscape size. Desktop views only, renderer provisional.
- T55 ware on screen: on both phones check that each plate and cup on the rack and drainer, and the tub in a hero's hands, reads as clean or dirty; desktop Chromium only, renderer provisional.
- T56 pickup: on both phones check the ticket numbers at «Продукти» and «Чай» and tap both product models. Desktop Chromium screenshot only, renderer provisional.
- T56 pickup: check both sources, the trip between them and the next station on both phones. Chromium only so far.
- T56 bin and last cup: on both phones throw a load away (Lev walks to the bin by the shelf) and check that the bin and the hint mark on the rack or sink read. Desktop Chromium only, renderer provisional.
- T56 food pictures: on both phones follow eggs and tea and check that the raw tray, the kettle, the pan on the burner (also burnt) and the load in Lev's hands can be told apart. Desktop Chromium only, renderer provisional.
- T56 next place: on both phones carry each load and check that the places to take it are found without marks and that the first ticket's step is read without scrolling. Desktop 667×320 only, renderer provisional.
- T56 first day: on both phones play day 1 by the lesson cards alone and note any card that is unclear, late or needs scrolling (at 667×320 with a ticket only its first two lines show). Desktop Chromium only, renderer provisional.
- T56 reaction-time bot: real-phone day-one play and touch counts remain pending; renderer provisional.
- T56 tap areas: on both phones tap the middle of each station, table and the till, also with a hero standing beside it, and note taps that miss or land on a neighbour. Outlines are traced from the pictures; desktop Chromium only, renderer provisional.

- T57 food: check salad, pasta and soup stages and soup wording on both phones; desktop Chromium only, renderer provisional.
- T57 other six dishes: tell each stage of hot sandwich, pancakes, caprese, bruschetta, mushroom pasta and pizza apart on both phones (the pizza lid and bread stages are small); desktop only, renderer provisional.

- T57 prep: check shelf containers and quiet-service chooser on both phones; desktop browser only, renderer provisional.
- T57 night screens: read the recipe path on the card, menu and lab on both phones; desktop browsers only, renderer provisional.

- T57 later-day service: automated unit runs only; real phone play remains pending.
- T56–T57 review: on both phones check the tray under the pickup tag, two kettles, the pass and the bread at the counter. Desktop screenshots only, renderer provisional.

- T58 Olia: check her sink handoff and clean stacks on both phones; desktop Chromium only, renderer provisional.
- T58 Sofiia and Taras: on both phones take over Sofiia’s table by tap and read the «Тут уже працює Тарас» refusal; desktop browsers only, renderer provisional.
- T58 breakdowns with a load: on both phones check that the longer repair panel and the night note on the dishwasher fit; desktop browser only.
- T58 early closing: check the report on both phones; desktop Chromium only, renderer provisional.
- T59 calm marks: on both phones play a full hall and check that bars and pictures stay with their owners without jumping as people walk, and that places are found without frames. Desktop browsers only, renderer provisional.
- T59 shift HUD: check the corners, clock, +2 actions and repair visibility on both phones. Desktop Chromium and WebKit only, renderer provisional.
- T59 tickets: on both phones, with and without «Великий текст», check three cards and «+N» clear the portraits, and open, warn and refuse by thumb. Desktop Chromium only, renderer provisional.

- T59 places panel: on both phones cook and serve one order from the list by thumb and with VoiceOver/TalkBack; check row reach, scrolling and that focus stays on the row. Desktop Chromium only, renderer provisional.
- T59 ware portrait: check Mira’s status with dirty ware on both phones; unit tests only, renderer provisional.
- T59 hints: on both phones check the hint and refusal line at the top is readable, «✓» is easy to tap and the ringed portrait is noticed. Desktop Chromium only, renderer provisional.

- T59 portrait cues and bell: phone check postponed to the owner.
- T59 wider portraits and two-line cues: on both phones check that no cue under a name is cut with «Великий текст» and that the portraits do not crowd the actions. Desktop Chromium and WebKit only.

- T59 pause keyboard focus was checked in browser emulation; a real-phone check remains pending.

- T59 pause large text and safe edges: browser emulation only; check both phones, renderer provisional.

- T59 shift screen and panels: large text and safe edges were checked with 20 px insets set by hand in desktop Chromium and WebKit; on both phones check that tickets, portraits and actions do not overlap and every panel scrolls to its end.

- T59 pause, hints and comic replay: browser emulation only; check reading, scrolling and spoken names on both phones, renderer provisional.
- T60 wet run: check the three dishwasher states in grey and repaint the hall on both phones. Desktop browsers only, renderer provisional.
- T60 food stages: tell raw, ready and burnt eggs, toast and a still from a steaming kettle on both phones. Desktop Chromium only, renderer provisional.

- T60 food stages: desktop screenshots only; phone and renderer checks remain with the owner.
- T60 kitchen floor and pass: check that three dishes on the pass read apart and the floor props do not look like places to tap. Desktop Chromium only, renderer provisional.
- T60 hands: on both phones check that the tray, the poured kettle and pot and the dish on the counter read at a glance. Desktop Chromium only, renderer provisional.
- T59 review: on both phones check the three-order view with large text and the first payment hints over Mira. Desktop browsers only, renderer provisional.
- T60 ware in hands: on both phones check that the tub reads as carried, from behind too, and that single pieces can be seen going from the drainer to the stacks. Desktop Chromium only, renderer provisional.

- T60 selected pass dish: check its visibility beside Mira on a real phone; not tested on a device.
- T60 ware in every hand: on both phones check Mira's two-handed tub at a table and at the rack, and the plate a couple takes back on either side of the ten-type hall. Desktop browsers only, renderer provisional.

- T60 sink water: check the stream and droplets while washing on a real phone; not yet checked.

- T60 burner flame, steam and sizzle: check readability and motion on a real phone; not yet tested.

- T60 fridge door: check on a real phone that the open door and lit shelves read beside Lev during the one-second pickup; not yet tested.

- T60 hints and room marks: check faces, orders and patience beside notices on both phones; renderer remains provisional.
- T60 food stages and drainer: check readability and touch on both phones; desktop Chromium only.
- T60 containers and counter: on both phones check that each tub's dish reads without its name and the mixing bowl stands clear of the plates. Desktop Chromium only, renderer provisional.

- T60 cast motion: check feet and carried ware in both facings on real phones; not yet tested.
- T60 returning couples: verify plate placement on both phones; desktop Chromium only.
- T60: run «Стрес · 20» in a shift; its 4 staff and 16 guests now move, so see that the frame rate holds and nothing blinks when the guests change pictures.

- T60 stress timing and 20 scene changes: desktop Chromium measured; real-phone pacing and memory remain untested.
- T61: check the name above the door and «Тераса зачинена» beside table 7 on both phones. Desktop Chromium only, renderer provisional.
- T61 lane: on both phones check that the frame rate holds with the 1400×800 picture behind the room, in «Стрес · 20» too, and that names and numbers read over it. Desktop Chromium and WebKit only, renderer provisional.
- T61 seated fallbacks: check guests at both sides of tables on real phones; desktop Chromium and WebKit only, renderer provisional.
- T61 foundation: inspect the building edges on both phones; real-device checks remain pending.

- T61 ground footing: check both room sizes on a real phone; renderer choice remains provisional.
- T61 stone facing: inspect both room sizes on real phones; renderer choice remains provisional.
- T61 door and name: on both phones, look that the name reads with a full line and the leaf's swing is noticed; desktop engines only.
- Terrace sheet packing: real-phone rendering remains unchecked; the renderer choice is provisional.

- T61 room combinations: inspect the lane and expansions on real phones; renderer choice remains provisional.

- T61 hall lane patch: real phone checks remain pending; the renderer choice stays provisional.

- T61 terrace lane patch: real phone checks remain pending; the renderer choice stays provisional.

- T61 quiet movement: on both phones look that trees, smoke, laundry and the cloud's shadow are noticed only when looked for, and that the frame rate holds; desktop engines only.

- T61 cat visitor: check its size and movement on both phones; desktop inspection only.

- T61 sparrows: check their size and movement on both phones; real-device checks remain pending.

- T61 cyclist and basket neighbour: check their size and movement on both phones; real-device checks remain pending.

- T61 shutter: check its motion and visibility on both phones; real-device checks remain pending.

- T61 light and weather: on both phones check that the frame rate holds under the evening tint and in the rain, and that rain and frost are noticed; desktop engines only.

- T61 guest arrivals: check their lane route and visibility on both phones; desktop engines only.

- T61 guest departures: check their return route and pause on both phones; desktop engines only.

- T61 lane in economy: on both phones choose «Чіткість: Економна», switch heroes on a rainy day and look that nothing outside hangs still or pops; desktop engines only.

- T61 start transfer and full-cast frame pacing: verify startup and sustained performance on both phones; desktop measurements only.

- T61 frost outlines: check their visibility and restraint on both phones; only a desktop screenshot was inspected.

- T61 lane layouts: check door, signals and contrast on both phones; desktop stills only.
- T61 weather and evening light: inspect the lane on both phones; desktop stills only.
- T61 sunny and heat light: inspect morning and evening on both phones; desktop stills only.
- T61 four layouts at release sizes: verify the lane on both phones; desktop stills only.
- T61 frost and street motion: inspect on both phones; desktop automation and a still only.
- T61 departures: watch guests who give up walk down the lane on both phones, the terrace way too, and say whether their pace looks right; desktop Chromium and WebKit only.
- T62 days 1–3: try the counter after chopping and the stove after switching heroes on both phones. Some taps went unanswered in desktop Chromium.

- T62 late shifts: check repeated unanswered pass taps on both phones; desktop Chromium recovered with a different aim.
- T62 pictures: check the tea and fridge tags, the board beside a hot pan and the till after a minute away on both phones. Desktop Chromium only.
- T61–T62: compare the walk at both frame caps and the full cast on both phones. The desktop 120 Hz simulation missed its callback target on both engines.

- T63 panning: check drag and taps on both phones; only a desktop still was inspected.

- T63 pinch and wheel zoom: check pinch, finger changes and taps on both phones; only a desktop still was inspected.

- T63 focus return: check both portraits and interrupted gestures on both phones; desktop inspection only.
- T63 free view: check HUD changes and resizing on both phones; device checks remain pending.
- T63 visibility: pan until a stove or guest leaves the screen on both phones and check that the right portrait says so and stops on return; desktop browsers only.
- T63 signals: pan past the tea corner and entrance on both phones; desktop browsers only.
- T63 gestures: on both phones start a drag, a pinch and a system-edge swipe on a station, a guest and the other hero at the smallest and largest zoom: nothing may happen, and the next tap must work. Also drag while washing by hand. Playwright cannot move a finger in WebKit, so there the pointer events were made up; only Chromium got real touches.
- T63 smoothness: on both phones drag and pinch a full room in service and watch for stutter; only desktop browsers were measured (RL «T63 smoothness»).
- T63 and T48 WebKit Canvas: on the iPhone check the morning wash, the evening lamps and that the lane keeps to the room while panning and zooming, and measure the full cast and walk on both phones. Desktop only so far.

- Menu board wall placement: 844×390 browser checked; real phone not checked.

- Full-capacity sign beside a turning guest: desktop browser checked; real phones not checked.

- Doorway, table 7 and the name on its post: 844×390 and 667×320 browser checked; real phones not checked.
- T48 review: on both phones check the arrow with the dish over a waiting guest, the order tags over the fridge and the kettle, and that Lev is whole beside the sink; desktop browsers only.
- Gas flames, steam curls and the tap stream: check they read as fire, steam and water at phone size; desktop screenshots only.
- T50 night and «Бістро»: on both phones scroll the menu with large text and check the rail, safe edges and main action. Desktop browsers only.

- T50 menu and stock cards: check expanded details, long names and basket controls at both text sizes on phones; desktop browsers only.
- T50 shop, decor and building cards: real-phone check pending; automated small-screen checks only.

- Staff and shift cards: check touch, readability and focus on a real phone (pending).

- Full-capacity notice and table 1: check separation on both phones; desktop browser only.

- Menu strikeouts and prices: real-phone visual check pending.

- Long bistro name and menu separation: real-phone visual check pending.

- Full menu, strikeouts and automatic availability: real-phone visual check pending.

- Automatic display placement with a short menu: real-phone visual check pending.

- One-dish menu board and automatic display separation: real-phone visual check pending.

- Full-menu board bounds: real-phone visual check pending; automated browser checks only.

- Two- to four-dish board separation: real-phone visual check pending.

- Five-dish board and automatic display: real-phone visual check pending.

- Six-dish board and automatic display: real-phone readability and placement remain unchecked.

- Seven-dish board and automatic display: real-phone readability and placement remain unchecked.

- Eight-dish and full-menu boards: real-phone readability and placement remain unchecked.

- Stock hint on its closed card and add action: real-phone visibility remains unchecked.

- Shop hint and purchase or sale focus: real-phone behavior remains unchecked.

- Stock purchase focus and guided route: real-phone behavior remains unchecked.

- Menu price controls and keyboard focus: real-phone behavior remains unchecked.

- Skill navigation focus: real-phone behavior remains unchecked.

- Construction card status by day and night: real-phone behavior remains unchecked.

- Shift cards and staff selectors beside the fullscreen note: real-phone behavior remains unchecked.

- Night keyboard focus with folded cards: real-phone behavior remains unchecked.

- Stock hint with another ingredient in the basket: real-phone behavior remains unchecked.

- Keyboard focus after staff section links: real-phone behavior remains unchecked.

- Folded bulletin and first shop card at large text: real-phone visibility remains unchecked.

- Daytime rail and new-section stars beside the fullscreen note: real-phone behavior remains unchecked.

- Construction fitting cards: real-phone behavior remains unchecked.

- Guided stock purchase visibility and focus: real-phone behavior remains unchecked.

- Skill map at minimum zoom and large text: real-phone visibility remains unchecked.

- Skill confirmation scrolling and search beside the fullscreen note: real-phone behavior remains unchecked.

- T50 heroes and skill map: check portraits, routes and skill actions on a real phone; automated landscape checks only.

- T50 guest book and family lab: automated landscape checks only; real phone checks remain pending.

- T50 paper report: real-phone readability and touch remain unchecked.

- T50: check the title, copy recovery, save errors and offline notice at both text sizes on a phone.
- T50 pause, comic replay, fullscreen note and rotation at both text sizes await a real phone check.

- T50 night sections and opened cards at both text sizes still need real-phone checks.

- T50 night focus boundaries and fitting-card focus return still need real-phone checks.

- T50 night accessibility: real phone checks remain postponed; no device check was performed.

- T50 night Ukrainian text: automated browser checks only; real-phone reading remains unchecked.

- T50 night contrast and labels: on a phone, tap «Віддати» in «Герої» and check that the pressed button stays readable; VoiceOver names are unchecked.

- T50 night safe edges: only simulated 20 px insets; turn a notched phone both ways and open every night section.

- T50 skill confirmation and close focus: real-phone assistive technology checks remain postponed.

- T50 night keyboard order and hint focus return: phone assistive technology checks remain postponed.

- T50 pause, graphics and comics: real-phone accessibility and safe-edge checks remain pending.

- T50 title, copies and save errors: the real file chooser, screen reader and safe edges on a phone remain pending.

- T50 evening report and history selector: real-phone readability, touch and assistive technology remain unchecked.

- T50 weekly report and advice: real-phone readability, touch and assistive technology remain unchecked.

- T50 daily advice: real-phone readability, touch and assistive technology remain unchecked.

- T50 conditional advice and full report: real-phone readability, touch and assistive technology remain unchecked.

- T50 diagnostic report: real-phone readability, touch, export and assistive technology remain unchecked.

- T50 rotation: real-phone safe edges and portrait round trip remain unchecked.

- Patience explanation card: real-phone check pending; automated Chromium and WebKit layouts checked at four landscape sizes and both text scales.

- Explanation cards: real-phone check pending; automated Chromium and WebKit journeys pass at four landscape sizes and both text scales.

- Fullscreen note: real-phone readability, safe edges, touch and assistive technology remain unchecked.

- T50 refused fullscreen or orientation lock, and opening from the Home Screen: only simulated in desktop Chromium and WebKit; check on both phones.

- Daytime Bistro and full-day keyboard and tap journeys: real-phone touch, readability and assistive technology remain unchecked.
