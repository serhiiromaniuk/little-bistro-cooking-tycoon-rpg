# Little Bistro: plan after the owner's first playtest (approved 27.12.2026)

Checked against commit `b0787f6` (same game code as `dd3a42e`). *Measured* means the project's own bots (`tests/unit/simulation.ts`), run on a copy outside the repo. A bot is not a playtest: it leaves all work passive and decides every 0.5 s or every 3 s.

## Summary

1. **Sections:** a section appears when it becomes usable. The same sections open by day, read-only, with the game paused.
2. **Guests:** the rating will really drive the flow. Today tables cap demand and the rating barely matters. This is a wrong rule, not weak presentation.
3. **Cooking:** the player already chooses the step and can reorder orders, but the screen shows neither. Make the order, Lev's step and the dish in the pan visible now. Test a place to set food aside as a prototype before it becomes a rule.
4. **Kitchen objects:** the counter gets a clearer name, and every station says what it does.
5. **Feel:** show needs, results and the other hero's trouble first. Lunch pairs and seating guests by hand wait until the owner has played this.
6. **Testing:** a developer option for a 1 h or 2 h shift comes first.

## (a) Findings and decisions

### 1. The guest book is shown before it is learned

**Today.** The night always shows nine tabs; only «Лабораторія» waits for its skill (`src/ui/NightScreen.tsx:73`). «Книга» without D01 holds one line naming the skill (`src/ui/BookTab.tsx:10`). The GDD is silent, so this is a missing rule.

**Decision.** Hide a section until the player can use it. One that was not there on the first night is then marked «Нове» until it is first opened, only once per run. The skill tree and the shop still show what lies ahead.

| Section | Appears (TUNE) |
|---|---|
| «Меню», «Запаси», «Магазин», «Герої» (now «Навички»), «Декор», «Зміна» | First night |
| «Книга» | D01 learned |
| «Персонал» | D11 or F10 learned |
| «Будівництво» | The till has once reached 1800 ₴ (the cheapest project), or Day 7 is over |
| «Лабораторія» | J01 learned, as now |

- «Зміна» stays open from the start: the 4 h shift is the player's main way to lower the pressure. «Персонал» links to it.
- The 1800 ₴ mark is saved the moment the till reaches it, even if the money is spent before the night.
- If a respec hides the open section, the screen moves to «Герої» at once. Evening advice never leads to a hidden section; «Найняти: Тарас» leads to the skill D11.

**New dishes.** Today only the small words «новий рецепт» in «Меню» announce one (`src/ui/MenuTab.tsx:18`). Weak presentation. Decision: a card at the top of the night before the dish's first day, «Новий рецепт: Овочевий салат».

- «Додати в меню й до кошика» adds the dish, puts the missing products for 4 portions (TUNE) into the basket and opens «Запаси», where the player confirms the purchase.
- What is missing, per product = 4 portions of **every** dish accepted this way tonight, added up, minus once each: stock usable tomorrow, deliveries due by morning, the basket. Salad and tomato pasta together need 8 tomatoes and 8 oil, in either card order. The accepted dishes are saved with the announced ones, so a reload keeps the sum right.
- The basket is filled once, after the menu is saved, also when the save succeeds only on a retry.
- «Не зараз» removes the card for good; the mark on «Меню» stays until it is opened. Each dish is announced once, also one from a book or the lab. Selling the book or removing the dish does not announce it again.

### 2. People and rating

**Today.** Demand is `2.0 * (0.5 + R/130) * menu * wave * attraction`, capped twice at 1.8 guests per table per hour (`src/core/demand.ts`, `src/core/forecast.ts:32`). The rating moves 15% towards the day's mean review. The door line has three places; the next guest leaves without a review.

- **Few queues without new tables.** The cap follows tables, so fame above it is lost silently.
- **A bad rating hardly hurts.** Rooms and staff multiply demand whatever the rating.
- **Part is presentation.** By day nothing tells why a guest left the line or the door.

**Decision.** The rating decides how many come; tables and speed decide how many are served.

| | Now | Proposed (TUNE) |
|---|---|---|
| Rating factor P(R) | 0.5 at 0, 1.0 at 65, 1.27 at 100 | Lines through 0→0.3, 50→0.7, 65→1.0, 80→1.25, 100→1.5 |
| Table cap | Two caps of 1.8 | None: the line and patience are the limit |
| Rooms and staff | `product` in full | `1 + gate*(product−1)`, `gate = clamp((R−40)/25, 0, 1)` |
| Daily step of the rating | 15% | 25% |
| Places in line at the start | 3 | 5 (the larger hall's two move here) |

Unchanged: weather closures, district effects, critic praise, J05's fewer guests, separate named visits.

Ordinary guests with only R changed (quiet 6 h day, no news, before the daily random spread):

| Bistro | R 30 now → new | R 65 | R 80 now → new |
|---|---|---|---|
| 2 tables, 3 dishes | 8.8 → 6.5 | 12.0 | 13.4 → 15.0 |
| Larger hall, 6 dishes | 15.5 → 7.6 | 21.2 | 23.7 → 26.5 |
| Hall, terrace, Sofiia, Olia, 8 dishes | 29.5 → 8.4 | 40.4 | 45.0 → 50.5 |

*Measured*, family play, two tables, seeds 7 / 19 / 31, Days 4–30. "Waiting" counts only guests in line while no table is free.

| | Every 0.5 s, now → new | Every 3 s, now → new |
|---|---|---|
| Guests a day | 15.5–16.5 → 19.0–20.3 | 15.4–16.4 → 18.3–19.3 |
| Paid a day | 15.3–16.1 → 16.8–17.8 | 13.7–14.5 → 14.3–14.7 |
| Shift with somebody waiting | 17–20% → 38–42% | 38–39% → 47–52% |
| Lost a day (mostly still unserved at closing, then food too late) | 0.3–0.5 → 2.2–2.9 | 1.7–1.9 → 4.0–4.6 |
| Rating on Day 30 | 83–84 → 82 | 81–82 → 76–79 |
| Rating forced to 30: open days back to 65 | 7 → 4 | 7–8 → 4 |

- **Self-correction is real but works through those who waited.** A full door gives no review; the pull comes from guests who left the line, got food late or were unserved at closing. A rating forced to 100 fell to about 80 within 5–14 open days in all six runs.
- **Recovery depends on service.** From R 30 with a steady mean review of 80 it takes 5 reviewed days, at 70 eight, at 65 it never arrives. That is intended.
- **It does not cure "too easy" alone.** Lev's idle time falls only from 56–60% to 51–59%, Mira's stays at 84–88%.

**Promises to reword.** The cards for Sofiia and Olia (`src/ui/StaffTab.tsx:72`), «Будівництво» (`src/ui/BuildTab.tsx:20`), the hall text («…та два місця в черзі»), the rating explanation (`src/content/story.ts:42`) and the D08 text promise gains whatever the rating. New wording: «за доброго рейтингу».

**Cost, honestly.** My first numbers (1.4 and 1.8 at R 80 and 100) broke the 2.5 team-to-family limit (2.52), so I lowered them. With the numbers above the ratio is 2.35 / 2.32 / 2.22, and the complete long run (45 checks) fails only 3:

- **J05 with full staff**: 91% and 88% on seeds 7 and 31, the floor is 92%. J05's own numbers need tuning.
- **Lev's share of the cooking** with a larger team, seed 7 at 3 s: 34.7%, the floor is 35%.
- **18 short unit tests also fail.** 14 seem to state the old rule or the old line length. Four need real work: the terrace pays back on Day 41 (limit 40), the loan run has a day with no payment, one 30-day run and one ten-day staff run.
- The loan case: the bot spends its last money two nights running, and more guests on Day 2 empty the stock. Then no dish can be cooked on Day 3. T40 must make sure a player gets out of this, not just move the test.

### 3. Nothing can be looked up by day

**Today.** GDD §12 allows only a quick order panel by day; hero levels appear only in the evening report. A rule to change, not a bug.

**Decision.** «Бістро» beside «Пауза» opens the sections in the morning, the shift and closing.

- **Clock stopped** by its own pause reason, never saved. Losing focus, rotating or a failed save adds the usual pause; after any of those, closing «Бістро» shows the normal pause, and the player resumes by hand even if the cause is already gone. Without an interruption, closing it resumes at once. «Відкрити» stays where it is.
- **Clearly read-only.** Title «Бістро · День 3 · перегляд», under it «Змінити можна вночі». No button that changes the game exists there, including next morning, loan, emergency supplies and update. The skill map, details and supplier cards still open.
- **Current.** The screen reads the live state, which stands still while it is open. `nightSnapshot` cannot be reused: it reads the copy of the last phase change, and a payment does not refresh that copy. So stock, mastery, experience and guest records would be old. Money is the exception: the till and every sum show only what is saved. «Бістро» cannot be opened while a phase change is being saved.
- **Today, not tomorrow.** The night tabs assume it is night: «Меню» would list tomorrow's recipe and «Запаси» counts tomorrow's stock. By day show today's recipes and usable stock, with deliveries listed separately.
- **«Герої» comes first:** level, experience, free points and learned skills with effects, then the map. «Магазин» starts with what is owned.

**Comments 1 and 3 conflict** only on the surface: day and night use one list of open sections. "Everything from the night" means everything already open.

### 4. The day feels wooden, then too easy

**Weak presentation, and one GDD rule not built.** What a guest wants after ordering is only text at the side. The other hero's trouble is folded into «Увага · 2», although GDD §12 puts it on the portrait. Payments and departures show nothing where they happen. After the hints are learned, no station is marked.

**Now.** The wanted dish over a waiting guest; a coin over one who wants to pay; the real sum with the tip at the till, only once it is saved; stars or a short reason over a leaving guest, at the entrance for a full door (that guest has no figure). The other hero's most urgent signal on the portrait; the rest stays one tap away. One line: «Сьогодні: 5 обслужено · 1 пішов».

**Deferred to the owner's next playtest: lunch pairs and Mira seating guests.** I agree with the review. At full rating and upgrades lunch already brings a guest about every 8 real seconds even with the lower numbers, and with more people waiting, neither may be needed. Also later: new gestures, HUD layout, the detailed tutorial, art and sound.

### 5. A short day for testing

**Today.** The shortest shift is 4 h, 8 real minutes. Day 1 has eight fixed arrivals whatever the length (`src/core/guests.ts`).

**Decision.** `?shift=1` or `?shift=2`: 2 or 4 real minutes, in `npm run dev` and the test build. `npm run dev` runs the normal game without the test start screen, so there the address is the only switch; the test build also gets a row «Зміна: звичайна / 1 год / 2 год» on its start screen. One gate, `__HARNESS__ || import.meta.env.DEV`, decides; it is false in a normal build, which ignores the option. Movement, patience, cooking and daily costs do not change.

- Every planned arrival, named visitors included, must fall before closing. The cut comes last, after the random spread of up to 199 ticks (Days 2–7) and the shifting of equal ticks. At R 65 with three dishes the second guest of a 1 h shift is due exactly at closing, tick 1200, so it is dropped.
- Day 1 thus keeps 2 guests in 1 h and 4 in 2 h; the first still orders tea.
- The length is exact: building works do not cut it further. It is saved with the day, so a reload keeps it; a changed option applies the next morning.

### 6. The order of cooking is unclear (new comment)

**What the code does.**

- **The player does choose the step:** a tap on a station is one step there. The station takes the first order in the list that can start with that step (`firstWanted` in `src/core/recipes.ts`) and silently skips any that cannot. That is the "character decided" the owner feels.
- **Reordering exists but is invisible.** The list runs in the order taken. Tapping a ticket moves it to the front (`PRIORITIZE_ORDER`), but only a screen reader is told. Nothing says the list is a priority. It decides only what the kitchen starts next. Food belongs to a dish, not a table: Mira takes the oldest dish on the pass that somebody waits for and may serve it at any table that ordered it.
- **The pan shows no dish**, only a coloured shape for its stage (`src/scene/BistroScene.ts:584`).
- **Work can be lost silently.** Tapping another station drops a half-done step; the products stay, the progress does not.
- **Nothing can be set aside.** The pass takes only plated food. With a cut pasta in hand and a soup on the single burner, Lev can wash, but cannot begin another dish for up to 30 s unless he throws the pasta away. When the soup is ready, one tap already swaps the two.

So: mostly weak presentation, plus one real gap.

**Now, no new mechanics.**

- Tickets are numbered 1, 2, 3 and carry a visible button «Першим», the guest's patience, and who is on it: «Лев нарізає», «На плиті». Served orders sit below without a number.
- Each station shows what Lev would do there now, with the order number. The core answers this with its own matching and station rules: food in his hands comes first, then the first order it can begin. With two teas ordered and one cup already on the way, it shows the second order. A station that would refuse him shows nothing.
- It is a preview, not a promise: Lev decides on arrival. If «Першим» or another event changes the choice while he walks, the picture and his portrait change at once. No extra selector is needed.
- «Першим» is about cooking only. The pass shows which dish Mira would take next; once she holds it, every table that ordered it is marked. A short text says so the first time: «Черга — для кухні. Міра спершу бере найдавніше з того, що ще чекають гості»; with nobody waiting for anything there, the pass shows the oldest dish with no table.
- The pan shows its dish beside the stage sign, and tapping a busy stove says what is cooking and how long is left.
- Lev's portrait says it in words: «Лев: збирає тост», «Лев: несе пасту до плити».
- Dropping a half-done step says so: «Нарізання кинуто, почни спочатку».
- The list never sorts itself. An impatient guest's ticket is marked; the player decides.

**Prototype before committing: one place to set food aside.** Lev may leave one dish that still has to go on the stove (TUNE) at the counter and take it back later. It is the smallest part of the Overcooked idea that solves a real block. It touches order matching, saves, hints and the bots, and may only add taps. *Measured*: bots are blocked this way for 0–0.1% of the shift, but they avoid it by design, so only a person can judge. Build it behind `?shelf=1`; keep it only if the owner uses it unprompted and says the order is clearer.

- **Put and take** are buttons under Lev's portrait beside «Викинути»: «Відкласти» while he holds such a dish and the place is free, «Забрати: Паста» while his hands are empty. He walks to the counter and it is checked again on arrival. A tap on the counter itself keeps its present meaning.
- **The question it must answer** is whether he gets useful work done *while* the soup heats, such as cutting a salad. The swap afterwards already works.
- **Without the flag** nothing new can be put down, but food already there stays in the save and can be taken or thrown away. At closing it is written off once, like food in hands.
- Either button drops Lev's task, like any other order. Throwing away the set-aside dish is «Забрати», then «Викинути».

**Rejected:** carrying each product and plate by hand. A dish already takes 2–4 station taps plus the pass, table and till, for two heroes on a phone. GDD §1 rules out superhuman speed and §4 sets one tap for one action. Plates stay a counted resource.

### 7. «Стійка» and «Видача» (new comment)

**What they do.** The counter is Lev's worktop: he assembles, mixes and finally plates there. The pass is a shelf between kitchen and hall with 3 places: Lev puts down only plated food, Mira takes it. The logic is sound and carries the Lev/Mira split, so it stays. The words fail:

- «Стійка» also means a bar counter, where one would hand food over. The lab and the skill F01 already call the same object «стільниця». The board's sign is «Нарізання», an action among nouns.
- An idle tap answers «Немає що готувати», not what the place is for. The fridge and the ware return do nothing on a tap and do not say so.

**Decision: names, a second line on the sign, and words on an idle tap. No new art, no new logic.**

| Object | Sign | Second line | Idle tap says |
|---|---|---|---|
| Board | «Дошка» | «нарізати» | «Тут нарізають. Зараз нічого різати» |
| Counter | «Стільниця» | «зібрати, викласти» | «Тут збирають страву й викладають на тарілку» |
| Stove | «Плита» | «готувати» | «Тут готують гаряче» |
| Pass | «Видача» | «Лев → Міра» | «Сюди Лев ставить готове, звідси забирає Міра» |
| Sink | «Мийка» | «помити» | «Тут миють брудний посуд» |
| Fridge | «Холодильник» | none | «Продукти беруться звідси самі» |
| Ware return | «Повернення посуду» | none | «Гості лишають тут посуд» |

Second lines hide in the overview if they do not fit. The board keeps its choice of what to cut ahead.

## (b) GDD edits

| Section | Old rule | New rule |
|---|---|---|
| §3 "Strategy screens" | The clock is stopped | Add: also when «Бістро» is opened by day; the player returns to the same moment |
| §4 "Starting map" | "sink, counter, pass" | Counter = «Стільниця». Each station's sign names its action; an idle tap explains the place |
| §4 "Tap-to-task" | Several options open a small selector | For orders: the station shows what the hero would do there now, taken from the numbered list; the choice is made on arrival, and «Першим» changes it until then. The list orders the kitchen, not serving. The selector stays for cutting ahead |
| §4 "One task" | Confirm only if resources would be lost | Add: dropping a half-done step is announced |
| §5 "Parallelism" | Nothing on setting food aside | Add as an open question: one place at the counter, only after a prototype |
| §5 "Menu" | Recipes are added at night | Add: a new recipe is announced once, the night before; one button adds it and fills the basket for 4 portions (TUNE) |
| §6 "Guest book" | Available on the night of Day 1 | Add: the section does not exist on any screen until D01 is learned |
| §6 "Life cycle" | No size of the line | 5 places (TUNE). A guest who finds them full leaves without a review and counts as lost |
| §7 "Rating step" | `0.85*R_old + 0.15*mean` | `0.75*R_old + 0.25*mean` (TUNE) |
| §7 "Flow", "Demand" | `(0.5 + R/130)`; 1.8 per table per hour | `P(R)` and the gate from (a) 2 (TUNE); no ceiling by tables |
| §7 "Effect" | Reputation changes gradually | Add: the evening says how the rating changes tomorrow's flow "with today's plans", apart from news and staff; numbers stay with D08 |
| §10 "Building" | Hall: 4 tables and two places in line | 4 tables only; extra guests come only with a good rating |
| §12 table, L1 | At most two bubbles | Every guest at a table or the till shows one sign of need. The limit applies to speech only |
| §12 "During a shift" | Report and shop only at night | Open sections can be viewed by day, read-only, paused |
| §12, new rules | None | Sections appear as in (a) 1. Tickets are numbered in cooking order. The pan shows its dish |
| §15 tables | Runs of 26–27.12.2026 | Replace after the balance gate |

§11 "Waves" does not change now.

## (c) Ticket plan: 10 build turns (the last is the prototype), plus one spare for balance

A planner's turn first closes T38, adds the section below to `loop/PROGRESS.md` and rows T39–T44 to TR §9, and opens at most eight slices; the rest follow at the next planning turn. Every slice that changes saved shape or meaning raises `SCHEMA_VERSION`, updates the strict validation, and tests a round trip and the refusal of an older save. Each slice fixes the browser tests it breaks and adds a short Ukrainian explanation where a new rule first matters.

```
## Playtest 1

- [ ] T39 A short day for testing
  - [ ] [worker] Add the developer shift `?shift=1|2` exactly as in GDD proposal (a) 5: saved with the day, applied at a new game or the next morning, no cut by works, every arrival before closing after the spread. The gate covers the dev server and the test build. New schema. Files: src/core/shift.ts, guests.ts, state.ts, src/platform/snapshot.ts, src/app/session.ts, App.tsx, src/ui/HarnessStart.tsx. Done when: unit tests cover both lengths, the first tea, the guest due at tick 1200, days with the spread and with named visitors, a reload during building works, a changed option, and unchanged speed and patience; one browser test reaches the evening with `?shift=1` in the test build, and one shows that the normal build ignores it.
- [ ] T40 The rating drives the guests (GDD §§6, 7, 10)
  - [ ] [worker] Replace the demand rule: P(R), the gate, no table caps, step 25%, five places in line and none from the hall. Arrivals and D08 keep one rule. Reword every card that promises guests. New schema for the queue cells. Repair the loan, terrace, weather and staff runs, tuning only TUNE numbers, J05's included. Files: src/core/demand.ts, forecast.ts, reviews.ts, guests.ts, src/content/layout.ts, projects.ts, story.ts, src/ui/StaffTab.tsx, BuildTab.tsx. Done when: identical saves differing only in R give the table in (a) 2; `npm run check` and the full `npm run test:sim` pass on all three seeds and both speeds with no looser limit. Record losses by reason, paid guests, waiting without a free table and both heroes' idle share.
  - [ ] [worker] Balance turn, only if the gate above still fails; otherwise delete this line.
- [ ] T41 Clear cooking (GDD §§4, 5, 12)
  - [ ] [worker] Show the order of work: numbered tickets with «Першим», patience and who is on it; the preview at each station, with its order number, and the next dish at the pass with the tables it suits, all as defined in (a) 6; the dish in the pan with time left; Lev's step in words; a message when a half-done step is dropped. One core function returns the candidate and its order from the existing matching and station rules, never a second rule. Files: src/core/orders.ts, recipes.ts, src/app/session.ts, src/scene/BistroScene.ts, src/ui/OrderTickets.tsx, Hud.tsx. Done when: unit tests show that the preview equals the action at the moment the core decides it, for three orders, a first order that cannot start there, two orders of one dish with one already being made, full hands, and «Першим» pressed while Lev walks; a browser test makes the third order first and sees the station change, then follows a dish from the pass to either matching table with hints off.
  - [ ] [worker] Explain the kitchen: names, second lines and idle texts from (a) 7; one name for the counter in hints, tickets, menu, lab, skills and refusals. In the room: the wanted dish, the coin, the payment after it is saved, and marks on stations with work for the active hero, also with hints off. Files: src/content/layout.ts, story.ts, skills.ts, src/scene/grayboxAtlas.ts, BistroScene.ts, src/app/session.ts, src/ui/. Done when: no player text says «стійка»; a browser test plays the first cup to payment with hints off; signs are readable at 667×320 and 844×390 in the zone views and nothing covers a patience bar.
- [ ] T42 A day that shows its results (GDD §§7, 12)
  - [ ] [worker] Show why guests leave: stars or a reason over them, a full door at the entrance, a paid guest unlike a lost one. The evening says how the rating changes tomorrow's flow with today's plans, apart from news and staff. Files: src/app/session.ts, src/scene/BistroScene.ts, src/ui/DayReport.tsx. Done when: unit tests cover every leave reason and the sentence; one browser test sees a guest turned away.
  - [ ] [worker] Put the other hero's most urgent signal on the portrait with word, shape and colour; the others stay one tap away. Add the shift line. Files: src/ui/Hud.tsx, notices.ts. Done when: a browser test sees a burning dish on Lev's portrait from the hall, still reaches a second notice, and the HUD fits 667×320.
- [ ] T43 Sections open as they are learned and can be viewed by day (GDD §12)
  - [ ] [worker] One core function returns the open sections by the table in (a) 1, with «Нове», the saved 1800 ₴ mark and focus after a respec. Turn «Навички» into «Герої» with level, experience, points and learned skills above the map. New schema. Files: src/core/story.ts, state.ts, src/platform/snapshot.ts, src/ui/NightScreen.tsx, SkillTab.tsx, StaffTab.tsx. Done when: unit tests cover each condition, money spent before the night and a respec of D01; a browser test learns D01 and finds «Книга» new.
  - [ ] [worker] Announce new recipes as in (a) 1. New schema for the announced dishes and those accepted tonight. Files: src/ui/NightScreen.tsx, MenuTab.tsx, StockTab.tsx, src/app/session.ts. Done when: unit tests cover salad and tomato pasta in both orders (8 tomatoes, 8 oil), stock and a delivery subtracted once, a reload between the cards, a failed save and its retry without a double fill, too little money, and a lab dish; a browser test takes the salad from the card to the next morning's menu.
  - [ ] [worker] Add «Бістро» by day as in (a) 3. Files: src/ui/NightScreen.tsx and its tabs, src/app/App.tsx, session.ts, src/core/pause.ts, src/ui/Hud.tsx. Done when: unit tests show that no tick passes, that after cooking, serving and a payment the stock, mastery, experience, guest book and saved till are today's, and that closing after focus was lost and returned still waits for the player; a browser test visits every section, finds no changing button, and survives rotation and a failed save.
- [ ] T44 Prototype: set one dish aside
  - [ ] [worker] Behind `?shelf=1`, in dev and test builds only: Lev leaves one dish bound for the stove at the counter and takes it back, with the buttons and rules in (a) 6; its order counts as being cooked. New schema. Files: src/core/recipes.ts, orders.ts, ledger.ts, state.ts, src/platform/snapshot.ts, src/app/session.ts, src/scene/BistroScene.ts, src/ui/Hud.tsx. Done when: unit tests show Lev cutting and plating a salad while the soup heats with the pasta set aside, a reload with and without the flag, a refused order, and one write-off at closing; with the flag off and the place empty nothing changes. Then stop: the owner plays with and without it.
```

If fewer turns are available, stop after any slice. Best value for the next playtest: T39, both T41 slices, T40, then the day view. T41 does not depend on T40 and may go first if the balance takes long. Lunch pairs and manual seating go to "Later" in `loop/PROGRESS.md`.

## (d) Questions for the owner

Work continues on the defaults.

1. **How hard should a bad rating hit?** Default: at R 30 (about 2.2 ★) a bit over half the guests of R 65 (3.6 ★), and none of the extra guests from rooms and staff; about 4–5 good days to recover.
2. **Should looking around by day stop the game?** Default: yes, like every other strategy screen.
3. **Is choosing the order from numbered tickets enough, or do you want to put food aside too?** Default: tickets now; the prototype decides the rest after you have played both.
