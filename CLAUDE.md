# CLAUDE.md — Буфет Yessenov University

Этот файл Claude Code читает автоматически. Здесь — контекст проекта, правила и планы.
Подробности для людей: `README.md` (возможности, запуск) и `ЗАЩИТА.md` (шпаргалка для защиты).

## О проекте

Учебный курсовой проект по веб-разработке: сайт буфета Yessenov University (2 этаж: CANTEEN,
URBO coffee, YoGood). Студент смотрит меню, видит свежесть выпечки и свободные столы,
оформляет предзаказ и следит за ним. Сотрудник управляет меню, заказами, промокодами и отзывами
через админ-панель `#/admin`. Есть ИИ-распознавание блюда по фото (Gemini) и 3D-схема зала.

Владелец проекта пишет по-русски. Интерфейс сайта двуязычный: казахский (исходный) и русский.

## Стек

* Фронтенд: React 19 + TypeScript + Vite 8 + Tailwind CSS 4, анимации `motion`, иконки `lucide-react`,
  3D-схема зала на `three` (`SeatMap3D.tsx`).
* Бэкенд: Express (модульная структура `server/` + точка входа `server.ts`), запускается через
  `tsx` (в dev он же поднимает Vite как middleware, в production отдаёт `dist/`).
* Хранение: встроенный SQLite (`node:sqlite`, файл `data/buffet.sqlite` в WAL-режиме; в git не попадает).
  Хранит меню, заказы, свежие партии, отзывы, промокоды, баллы, бронь столов и админ-сессии;
  при первом запуске автоматически мигрирует legacy `data/store.json`, если он присутствует.
* ИИ: `@google/genai` (Gemini) — анализ фото блюда и подбор рациона по бюджету/КБЖУ, без ключа
  работает умный/демо-режим.
* Менеджер пакетов: `bun.lock` в репозитории, но `npm install` тоже работает.
* Тесты: встроенный `node:test`, интеграционные, поднимают настоящий сервер.
* CI: GitHub Actions (`.github/workflows/ci.yml`) на Node 22 (`lint`, `test`, `build`).

## Команды

```bash
npm install                  # или bun install
cp .env.example .env.local   # GEMINI_API_KEY (необязательно), ADMIN_PASSWORD
npm run dev                  # http://localhost:3000 (сервер + Vite)
npm test                     # интеграционные тесты API, tests/api.test.ts
npm run lint                 # tsc --noEmit (проверка типов)
npm run build                # сборка в dist/
NODE_ENV=production npm start
```

* Админка: `http://localhost:3000/#/admin`, пароль по умолчанию `admin123` (переменная `ADMIN_PASSWORD`).
* Экран кухни/бариста (KDS): `http://localhost:3000/#/kitchen` (под тем же паролем).
* Табло выдачи заказов (для зала): `http://localhost:3000/#/board` (без персональных данных).
* Переменные окружения: `GEMINI_API_KEY`, `GEMINI_MODEL`, `ADMIN_PASSWORD`, `PORT` (3000), `DATA_DIR`
  (по умолчанию `./data`; тесты ставят временную папку).
* `.env`, `.env.local` и `data/` в `.gitignore`. Никогда не коммитьте ключи и пароли.

## Структура

```
server.ts                 точка входа, запуск сервера и Vite/static
server/
  db.ts                   инициализация SQLite (node:sqlite), seed и миграция store.json
  store.ts                репозиторий BuffetStore (транзакции, столы, заказы, сессии)
  events.ts               SSE-поток /api/events и публичное табло /api/board
  auth.ts                 админ-логин, лимит попыток и middleware requireAdmin
  ai.ts                   Gemini vision (/api/analyze-dish) и подбор рациона (/api/meal-planner)
  app.ts                  сборка Express-приложения
  routes/public.ts        публичные эндпоинты и /api/health
  routes/admin.ts         защищённые /api/admin/* эндпоинты
src/main.tsx              мини-роутер по hash: "#/admin", "#/board", "#/kitchen", иначе App
src/App.tsx               главная страница, SSE-синхронизация, корзина/заказы/места/избранное
src/lib/sse.ts            клиентский EventSource-подписчик на /api/events
src/components/
  Header, SeatBookingSection, SeatMap3D, DishScanner, MealPlanner, MenuSection,
  DishDetailModal, DishReviews, CartDrawer, DeliveryTracker, OpeningHours, SafeImage,
  AdminPanel, KitchenDisplay, PickupBoard
src/data/menu.ts          типы, стартовое меню, комбо STUDENT_COMBOS, calculateComboSavings,
                          getEffectiveDishPrice, константы лояльности и доставки
src/data/hours.ts         расписание работы и слоты перемен (часовой пояс Asia/Aqtau)
src/i18n.ts, i18n/ru.ts   переводы
src/assets/images/        фото блюд (бандлятся Vite; копируются в dist/src/assets)
public/assets/menu/       фото напитков (/assets/menu/*.jpg)
public/assets/aistudio/   фото залов и досок меню
tests/api.test.ts         интеграционные тесты API и SQLite
```

## API (server/)

Публичные: `GET /api/health`, `GET /api/events` (SSE), `GET /api/board`, `GET /api/menu`,
`GET/POST /api/seats…` (book, leave, stay), `GET /api/ai-status`, `POST /api/analyze-dish`,
`POST /api/meal-planner`, `POST /api/orders`, `POST /api/orders/lookup`, `GET /api/orders/:id`,
`POST /api/orders/:id/advance` (демо), отзывы `GET/POST /api/menu/:id/reviews`,
`POST /api/promo/validate`, `GET /api/loyalty`.
Админские (заголовок `Authorization: Bearer <token>`, middleware `requireAdmin`): `/api/admin/login|logout|check`,
`orders`, `menu` (CRUD), `orders/:id/status`, `promos` (CRUD), `reviews`, `stats`, `menu/:id/fresh-batch`.

## Соглашения и правила

* **Переводы.** Ключ в `t("…")` — казахская строка, значение — русская в `src/i18n/ru.ts`. Любой новый видимый текст
  пишем по-казахски в `t("…")` и сразу добавляем русский перевод. Переменные — `{name}`: `t("Табылды: {n}", { n })`.
  Если перевода нет, показывается казахский оригинал.
* **Данные и типы** общие для клиента и сервера лежат в `src/data/menu.ts` и `src/data/hours.ts` (сервер импортирует их с расширением `.ts`).
  Меняя модель, правьте типы там.
* **Хранилище.** Все обращения к БД собраны в `server/db.ts` и `server/store.ts` (`BuffetStore`). При старте сервер дозаливает новые
  позиции seed-меню в существующую БД; удалённые админом позиции помнит в таблице `deleted_menu_ids`.
* **Приватность.** Публичного списка заказов нет: клиент знает только номера из `localStorage`
  (ключи `silo-my-orders`, `silo-favorites`, `silo-lang`), телефон в ответах маскируется. `/api/board` и `/api/events`
  никогда не отдают персональные данные (имена, телефоны, адреса, состав, суммы). Не добавляйте публичных
  эндпоинтов, которые отдают чужие заказы или телефоны.
* **Админка.** Пароль → случайный токен на 8 часов (в БД хранится SHA-256 хеш), лимит 5 попыток входа за 5 минут. Все новые `/api/admin/*`
  обязаны использовать `requireAdmin`.
* **Скидка за свежесть:** −30%, если до конца срока годности ≤ 45 минут (`getEffectiveDishPrice`). Баллы: 5% с выданного
  заказа, оплата баллами до 30% суммы (1 балл = 1 ₸).
* **Не трогайте** в `vite.config.ts` плагин `copy-unbundled-src-assets` и настройку HMR/watch (они нужны для AI Studio).
* Новое поведение API сопровождайте тестом в `tests/api.test.ts`; перед коммитом — `npm test` и `npm run lint`.
* Не коммитьте `data/`, `dist/`, `node_modules/`. Тестовые заказы и данные из `data/buffet.sqlite` в репозиторий не попадают.
* Отвечая владельцу проекта, пишите по-русски.

## Известные ограничения

* Оплата — имитация (способ выбирается, платёж не проводится).
* Кнопка «следующий этап» в блоке заказа демонстрационная; реальные статусы меняет сотрудник в админке или на `#/kitchen`.
* Расписание в `src/data/hours.ts` примерное (Пн–Пт 08:30–19:00, Сб 09:00–15:00, Вс выходной) — заменить на реальное.
* Один процесс сервера с SQLite (`buffet.sqlite`): несколько одновременных инстансов на разных нодах не поддерживаются.
* Админ-пароль по умолчанию `admin123` — для реального запуска обязательно сменить.

## Планы (идеи, что делать дальше)

1. Реальная оплата (Kaspi QR) вместо имитации.
2. Вход студентов по университетской почте / Telegram-бот уведомлений.
3. PWA-оболочка и web push-уведомления.
4. Деплой на хостинг и настройка домена.
5. Заменить примерное расписание реальным; подготовить настоящие фото и цены меню.
6. Поддержка нескольких точек питания кампуса (Этап 4).

## Контекст передачи

Проект ведёт команда из двух человек; репозиторий на GitHub. Перед началом работы:
`git pull`, затем `npm install`. Проверьте демонстрационный сценарий из `ЗАЩИТА.md`.
