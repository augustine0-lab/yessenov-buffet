# Деплой Yessenov Buffet в Firebase (Hosting + Cloud Run)

Проект разворачивается по гибридной схеме с единым доменом `https://<project-id>.web.app`:

- **Firebase Hosting (`dist/`)** — раздаёт статический фронтенд React, Service Worker (`sw.js`), 3D-зал, меню и локальные фотографии с глобального CDN.
- **Cloud Run (`yessenov-buffet-api`, регион `europe-west1`)** — запускает Express + SQLite API и SSE-поток, на которые Firebase Hosting проксирует все запросы `/api/**` согласно [`firebase.json`](firebase.json).

---

## Предварительные требования

1. Проект Firebase на тарифе **Blaze** (Cloud Run требует привязанный биллинг; при студенческом трафике проект укладывается в бесплатную квоту Google Cloud).
2. Включённые API в выбранном Google Cloud / Firebase проекте:
   ```bash
   gcloud services enable \
     run.googleapis.com \
     cloudbuild.googleapis.com \
     artifactregistry.googleapis.com \
     firebasehosting.googleapis.com \
     --project <YOUR_FIREBASE_PROJECT_ID>
   ```

---

## Способ 1 — Деплой вручную с компьютера

1. Укажите реальный ID проекта в [`.firebaserc`](.firebaserc) вместо `YOUR_FIREBASE_PROJECT_ID`.
2. Авторизуйтесь в CLI (если ещё не входили):
   ```bash
   gcloud auth login
   npx firebase-tools login
   ```
3. Задеплойте бэкенд в **Cloud Run** (первый раз передайте переменные окружения, например `ADMIN_PASSWORD` и при наличии `GEMINI_API_KEY`):
   ```bash
   gcloud run deploy yessenov-buffet-api \
     --source . \
     --project <YOUR_FIREBASE_PROJECT_ID> \
     --region europe-west1 \
     --platform managed \
     --allow-unauthenticated \
     --max-instances 1 \
     --memory 512Mi \
     --cpu 1 \
     --timeout 300 \
     --set-env-vars "NODE_ENV=production,DATA_DIR=/tmp/data,ADMIN_PASSWORD=your-strong-password"
   ```
   > При необходимости добавьте `GEMINI_API_KEY=...`, `KASPI_MERCHANT_NAME=...`, `KASPI_PAY_URL=...`, `TELEGRAM_BOT_TOKEN=...`, `TELEGRAM_CHAT_ID=...`, `TELEGRAM_BOT_USERNAME=...`.
4. Соберите продакшен-фронтенд и отправьте его в **Firebase Hosting**:
   ```bash
   npm run build
   npx firebase-tools deploy --only hosting --project <YOUR_FIREBASE_PROJECT_ID>
   ```

> Важно: сначала всегда должен существовать сервис Cloud Run `yessenov-buffet-api` в `europe-west1`, затем запускается `firebase deploy --only hosting`, так как [`firebase.json`](firebase.json) проверяет rewrite `/api/**`.

---

## Способ 2 — Автодеплой через GitHub Actions

В репозитории настроен workflow [`.github/workflows/firebase-deploy.yml`](.github/workflows/firebase-deploy.yml). Обычные push в `main` не падают без ключей — автодеплой включается отдельной переменной репозитория.

### 1. Создайте сервисный аккаунт в Google Cloud

Выдайте сервисному аккаунту следующие роли IAM в вашем проекте:
- **Cloud Run Admin** (`roles/run.admin`)
- **Cloud Build Editor** (`roles/cloudbuild.builds.editor`)
- **Artifact Registry Writer** (`roles/artifactregistry.writer`)
- **Service Account User** (`roles/iam.serviceAccountUser`)
- **Firebase Hosting Admin** (`roles/firebasehosting.admin`)
- **Storage Admin** (`roles/storage.admin` — для бакета сборки Cloud Build)

Скачайте JSON-ключ этого сервисного аккаунта.

### 2. Добавьте Secrets и Variables в GitHub

Откройте **Settings → Secrets and variables → Actions** в репозитории GitHub:

**Repository secrets:**
- `FIREBASE_PROJECT_ID` — ID вашего проекта Firebase.
- `GCP_SA_KEY` — содержимое JSON-ключа сервисного аккаунта целиком.
- `ADMIN_PASSWORD` *(опционально, но обязательно смените перед продакшеном)* — пароль для `#/admin` и `#/kds`.
- `GEMINI_API_KEY` *(опционально)* — ключ Google Gemini для фото-сканера и ИИ-подбора рациона.
- `KASPI_MERCHANT_NAME`, `KASPI_PAY_URL` *(опционально)* — реквизиты Kaspi QR.
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_BOT_USERNAME` *(опционально)* — уведомления в Telegram.

**Repository variables:**
- `FIREBASE_DEPLOY_ENABLED` = `true` (включает автоматический деплой при каждом push в `main`; до этого workflow можно запускать вручную кнопкой **Run workflow**).

---

## Особенность SQLite на Cloud Run

- В облачном контейнере база данных создаётся в эфемерной ФС (`/tmp/data/buffet.sqlite`), а флаг `--max-instances 1` гарантирует, что все запросы и SSE-подключения обслуживает один и тот же инстанс.
- При холодном рестарте или новом деплое инстанс инициализируется заново из сида меню (все 123 позиции, столы, промокоды).
- Для сохранения истории заказов между рестартами и деплоями в продакшене рекомендуется:
  - либо добавить `--min-instances 1` (инстанс не уходит в холодный сон между деплоями);
  - либо примонтировать **Cloud Storage FUSE** (`--add-volume` / `--add-volume-mount` в Cloud Run) на `/tmp/data` или перенести хранение в управляемую БД.
