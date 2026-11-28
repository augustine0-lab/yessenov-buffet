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
* Бэкенд: Express в одном файле `server.ts`, запускается через `tsx` (в dev он же поднимает Vite
  как middleware, в production отдаёт `dist/`).
* Хранение: память процесса + JSON-файл `data/store.json` (создаётся автоматически, в git не попадает).
* ИИ: `@google/genai` (Gemini), без ключа работает демо-режим.
* Менеджер пакетов: `bun.lock` в репозитории, но `npm install` тоже работает.
* Тесты: встроенный `node:test`, интеграционные, поднимают настоящий сервер.

## Команды

```bash
npm install                  # или bun install
cp .env.example .env.local   # GEMINI_API_KEY (необязательно), ADMIN_PASSWORD
npm run dev                  # http://localhost:3000 (сервер + Vite)
npm test                     # 11 интеграционных тестов API, tests/api.test.ts
npm run lint                 # tsc --noEmit (проверка типов)
npm run build                # сборка в dist/
NODE_ENV=production npm start
```

* Админка: `http://localhost:3000/#/admin`, пароль по умолчанию `admin123` (переменная `ADMIN_PASSWORD`).
* Переменные окружения: `GEMINI_API_KEY`, `GEMINI_MODEL`, `ADMIN_PASSWORD`, `PORT` (3000), `DATA_DIR`
  (по умолчанию `./data`; тесты ставят временную папку).
* `.env`, `.env.local` и `data/` в `.gitignore`. Никогда не коммитьте ключи и пароли.

## Структура

```
server.ts                 весь API, хранилище, админ-авторизация, вызов Gemini
src/main.tsx              мини-роутер по hash: "#/admin" → AdminPanel, иначе App
src/App.tsx               главная страница, состояние корзины/заказов/мест/избранного
src/components/
  Header, MenuSection, DishDetailModal, DishReviews, CartDrawer, DeliveryTracker,
  SeatBookingSection, SeatMap3D, DishScanner, OpeningHours, SafeImage, AdminPanel
src/data/menu.ts          типы (MenuItem, Order, Review, PromoCode, DiningSeat…), стартовое меню,
                          getEffectiveDishPrice, константы лояльности и доставки
src/data/hours.ts         расписание работы (часовой пояс Asia/Aqtau)
src/i18n.ts, i18n/ru.ts   переводы
src/assets/images/        фото блюд (бандлятся Vite; копируются в dist/src/assets)
public/assets/menu/       фото напитков (/assets/menu/*.jpg)
public/assets/aistudio/   фото и HTML-справки, пришедшие из AI Studio
tests/api.test.ts         тесты API
```

## API (server.ts)

Публичные: `GET /api/menu`, `GET/POST /api/seats…` (book, leave, stay), `GET /api/ai-status`,
`POST /api/analyze-dish`, `POST /api/orders`, `POST /api/orders/lookup`, `GET /api/orders/:id`,
`POST /api/orders/:id/advance` (демо), отзывы `GET/POST /api/menu/:id/reviews`,
`POST /api/promo/validate`, `GET /api/loyalty`.
Админские (заголовок `Authorization: Bearer <token>`, middleware `requireAdmin`): `/api/admin/login|logout|check`,
`orders`, `menu` (CRUD), `orders/:id/status`, `promos` (CRUD), `reviews`, `stats`, `menu/:id/fresh-batch`.

## Соглашения и правила

* **Переводы.** Ключ в `t("…")` — казахская строка, значение — русская в `src/i18n/ru.ts`. Любой новый видимый текст
  пишем по-казахски в `t("…")` и сразу добавляем русский перевод. Переменные — `{name}`: `t("Табылды: {n}", { n })`.
  Если перевода нет, показывается казахский оригинал.
* **Данные и типы** общие для клиента и сервера лежат в `src/data/menu.ts` (сервер импортирует их с расширением `.ts`).
  Меняя модель, правьте типы там.
* **Хранилище.** Все обращения к данным собраны в функции `server.ts` (загрузка/сохранение `store.json`), чтобы
  замена на БД была локальной. При старте сервер дозаливает новые позиции seed-меню в существующий `store.json`;
  удалённые админом позиции помнит в `deletedMenuIds`.
* **Приватность.** Публичного списка заказов нет: клиент знает только номера из `localStorage`
  (ключи `silo-my-orders`, `silo-favorites`, `silo-lang`), телефон в ответах маскируется. Не добавляйте публичных
  эндпоинтов, которые отдают чужие заказы или телефоны.
* **Админка.** Пароль → случайный токен на 8 часов, лимит 5 попыток входа за 5 минут. Все новые `/api/admin/*`
  обязаны использовать `requireAdmin`.
* **Скидка за свежесть:** −30%, если до конца срока годности ≤ 45 минут (`getEffectiveDishPrice`). Баллы: 5% с выданного
  заказа, оплата баллами до 30% суммы (1 балл = 1 ₸).
* **Не трогайте** в `vite.config.ts` плагин `copy-unbundled-src-assets` и настройку HMR/watch (они нужны для AI Studio).
* Новое поведение API сопровождайте тестом в `tests/api.test.ts`; перед коммитом — `npm test` и `npm run lint`.
* Не коммитьте `data/`, `dist/`, `node_modules/`. Тестовые заказы и данные из `data/store.json` в репозиторий не попадают.
* Отвечая владельцу проекта, пишите по-русски.

## Известные ограничения

* Оплата — имитация (способ выбирается, платёж не проводится).
* Кнопка «следующий этап» в блоке заказа демонстрационная; реальные статусы меняет сотрудник в админке.
* Занятость столов хранится только в памяти и сбрасывается при перезапуске сервера.
* Расписание в `src/data/hours.ts` примерное (Пн–Пт 08:30–19:00, Сб 09:00–15:00, Вс выходной) — заменить на реальное.
* Один процесс сервера с JSON-файлом: несколько инстансов одновременно не поддерживаются.
* Админ-пароль по умолчанию `admin123` — для реального запуска обязательно сменить.

## Планы (идеи, что делать дальше)

1. Настоящая БД (SQLite или PostgreSQL) вместо `store.json`.
2. Реальная оплата (Kaspi) вместо имитации.
3. Вход студентов по университетской почте.
4. Push-уведомления («заказ готов», «свежая партия»).
5. Деплой на хостинг и настройка домена.
6. Заменить примерное расписание реальным; подготовить настоящие фото и цены меню.
7. Хранение занятости столов в БД, чтобы бронь переживала перезапуск.

## Контекст передачи

Проект ведёт команда из двух человек; репозиторий приватный на GitHub. Перед началом работы:
`git pull`, затем `npm install`. Работайте в отдельной ветке, делайте небольшие коммиты, перед защитой
проверьте демонстрационный сценарий из `ЗАЩИТА.md` (раздел 4).
