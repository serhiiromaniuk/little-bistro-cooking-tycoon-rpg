# Little Bistro: plan after the owner's first playtest (approved 27.12.2026)

Checked against commit `b0787f6` (same game code as `dd3a42e`). *Measured* means the project's own bots (`tests/unit/simulation.ts`), run on a copy outside the repo. A bot is not a playtest: it leaves all work passive and decides every 0.5 s or every 3 s.

## Summary

1. **Sections:** a section appears when it becomes usable. The same sections open by day, read-only, with the game paused.
2. **Guests:** the rating will really drive the flow. Today tables cap demand and the rating barely matters. This is a wrong rule, not weak presentation.
3. **Cooking:** the player already chooses the step and can reorder orders, but the screen shows neither. Make the order, Lev's step and the dish in the pan visible now. Test a place to set food aside as a prototype before it becomes a rule.
4. **Kitchen objects:** the counter gets a clearer name, and an idle tap says what a place is for.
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
| «Будівництво» | The till has once reached 1500 ₴ (the cheapest project), or Day 7 is over |
| «Лабораторія» | J01 learned, as now |

- «Зміна» stays open from the start: the 4 h shift is the player's main way to lower the pressure. «Персонал» links to it.
- The 1500 ₴ mark is saved the moment the till reaches it, even if the money is spent before the night.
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

**Now.** The wanted dish over a waiting guest; a coin over one who wants to pay; the real sum with the tip at the till, only once it is saved; stars or a short reason over a leaving guest, at the entrance for a full door (that guest has no figure). The other hero's most urgent signal on the portrait; the rest stays one tap away. One line: «Сьогодні: 5 обслужено · 1 пішло».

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

**Replaced by [Playtest 2](Playtest2.md) §3 and §4:** products and ware are carried, and the shelf is part of the kitchen from Day 1. What follows was the reason on the first playtest.

**Rejected then:** carrying each product and plate by hand. A dish already takes 2–4 station taps plus the pass, table and till, for two heroes on a phone. GDD §1 rules out superhuman speed and §4 sets one tap for one action. Plates stay a counted resource.

### 7. «Стійка» and «Видача» (new comment)

**What they do.** The counter is Lev's worktop: he assembles, mixes and finally plates there. The pass is a shelf between kitchen and hall with 3 places: Lev puts down only plated food, Mira takes it. The logic is sound and carries the Lev/Mira split, so it stays. The words fail:

- «Стійка» also means a bar counter, where one would hand food over. The lab and the skill F01 already call the same object «стільниця». The board's sign is «Нарізання», an action among nouns.
- An idle tap answers «Немає що готувати», not what the place is for. The fridge and the ware return do nothing on a tap and do not say so.

**Decision: clear names and words on an idle tap.** The signs with a second line are replaced by [Playtest 2](Playtest2.md) §5: a name shows for 2 s on arrival. «Холодильник» is now part of «Продукти», where taking starts every recipe, and the ware return is the rack.

| Object | Name | Idle tap says |
|---|---|---|
| Board | «Дошка» | «Тут нарізають. Зараз нічого різати» |
| Counter | «Стільниця» | «Тут збирають страву й викладають на тарілку» |
| Stove | «Плита» | «Тут готують гаряче» |
| Pass | «Видача» | «Сюди Лев ставить готове, звідси забирає Міра» |
| Sink | «Мийка» | «Тут миють брудний посуд» |

The board keeps its choice of what to cut ahead.

## (b) GDD edits

| Section | Old rule | New rule |
|---|---|---|
| §3 "Strategy screens" | The clock is stopped | Add: also when «Бістро» is opened by day; the player returns to the same moment |
| §4 "Starting map" | "sink, counter, pass" | Counter = «Стільниця». An idle tap explains the place |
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

## (c) Tickets

TR §9 lists T39–T44. The working rules are in [Built_Contracts.md](Built_Contracts.md). The owner decides whether to keep the shelf after trying both modes.

## (d) Questions for the owner

Work continues on the defaults.

1. **How hard should a bad rating hit?** Default: at R 30 (about 2.2 ★) a bit over half the guests of R 65 (3.6 ★), and none of the extra guests from rooms and staff; about 4–5 good days to recover.
2. **Should looking around by day stop the game?** Default: yes, like every other strategy screen.
3. **Is choosing the order from numbered tickets enough, or do you want to put food aside too?** Default: tickets now; the prototype decides the rest after you have played both.
