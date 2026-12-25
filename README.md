# Little Bistro

Затишна single-player restaurant RPG / tycoon для мобільного вебу. Батько-шеф і донька-рестораторка ведуть маленьке сімейне бістро: вдень — активний сервіс, вночі — стратегія й розвиток.

**Статус:** R1 готовий у коді, далі R2. Graybox має ходьбу двох героїв, ручне й пасивне нарізання, нагрівання яєць, паузу та збереження; гості й замовлення ще не реалізовані. На реальних телефонах не перевірено.

## Команди

Потрібен Node.js >= 22.18 (`validate:content` запускає TypeScript напряму).

```bash
npm ci                                     # залежності за lockfile
npx playwright install chromium webkit     # браузери для E2E, один раз на машині
npm run dev                                # dev-сервер
npm run build                              # production-збірка в dist/
npm run build:harness                      # тестова збірка в dist-harness/
npm run preview                            # переглянути зібране
npm run preview:phone                      # harness для телефона в локальній мережі
npm run typecheck                          # перевірка типів
npm test                                   # unit-тести (Vitest), без watch
npm run validate:content                   # перевірка контенту (розкладка ресторану)
npm run check                              # typecheck + test + validate:content + build
npm run test:e2e                           # Playwright: Chromium і WebKit, touch, 844x390
```

`test:e2e` збирає обидві версії та піднімає preview на `127.0.0.1:4317` (звичайна збірка для smoke) і `127.0.0.1:4318` (harness для інших тестів); обидва порти мають бути вільними. Лише harness відкриває `window.__bistro` з режимом і commit збірки (або `unknown`, якщо git недоступний). У harness `?fps=30|60` задає ліміт реальних кадрів, а `?size=960x540|1280x720` — розмір canvas (типово 60 і 960x540); звичайна збірка ці параметри ігнорує. Trace і screenshot упалого тесту лежать у `test-results/`. Стартовий екран harness дає вибрати renderer, розмір, ліміт, сцену й тривалість запису кнопками (`?run=<хвилини>`, до 60) і показує результат з експортом. Тести в браузерах на комп'ютері не замінюють перевірку на iPhone чи Pixel: як її провести — [docs/Device_Testing.md](docs/Device_Testing.md).

## Документи

Три файли в `docs/` — джерело правди для проєкту.

| Документ | Відповідає на питання | Головний у питаннях |
|---|---|---|
| [GDD](docs/Little_Bistro_GDD.md) | Що це за гра і за якими правилами працює | Поведінка гри, баланс, контент |
| [Roadmap](docs/Little_Bistro_Roadmap.md) | У якому порядку доставляємо | Склад релізів, exit gates |
| [Technical Requirements & Tasks](docs/Little_Bistro_Technical_Requirements_and_Tasks.md) | Як реалізувати й перевірити | Архітектура, задачі T01–T36, перевірки Q01–Q30 |

Якщо документи суперечать один одному, діє той, що головний у цьому питанні. Розбіжність виправити в усіх трьох тим самим комітом.

**Порядок читання для агента:** рядок свого етапу в Roadmap → ticket у TR §9 → розділи GDD з таблиці трасування (TR §9).

## Agent loop

Claude і Codex по черзі виконують роботу з [loop/PROGRESS.md](loop/PROGRESS.md), по одному кроку за хід. Завершені ходи діляться 50/50: наступний отримує той, хто загалом зробив менше, а за рівного рахунку — менше на цьому рівні. Якщо агент вичерпав ліміт, працює інший, а потім рахунок вирівнюється. Планувальник ділить задачі на кроки й перевіряє зроблене, виконавці будують.

| Рівень | Claude | Codex |
|---|---|---|
| Планування, перевірка, `[hard]` | Opus | Sol |
| `[worker]` | Sonnet | Terra |
| `[simple]` | Haiku | Luna |

Циклом керує одна інтерактивна сесія Claude Code на Opus. Запуск — сказати їй: «Follow loop/CONTROLLER.md».

```bash
loop/run.sh 20      # 20 ходів вручну; Ctrl-C зупиняє
loop/run.sh --help  # решта опцій
loop/run.sh --split # скільки ходів завершив кожен
loop/test.sh        # тести самого циклу
```

Моделі задано на початку [loop/run.sh](loop/run.sh).
