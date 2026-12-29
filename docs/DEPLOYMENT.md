# Деплой Jewish History Quest в интернет (Docker · VPS · Cloudflare)

Платформа **Jewish History Quest** состоит из:
1. **Полнофункционального веб-приложения** (`web/`: Next.js 15 App Router + серверная проверка ответов + Quiz Night Live + коллекция карточек + личный кабинет + админ-панель + SQLite WAL `jhq.db`).
2. **Статического демо Jewish History Quiz** на GitHub Pages (`https://tsurevd.github.io/jewish-history-quest/`): `STATIC_DEMO=1 npm run build:pages` в `web/` собирает HTML/CSS/JS и компактную JSON-базу личностей без сервера, `/admin` и Cloudflare D1. Публикация — workflow `.github/workflows/deploy-pages.yml`. Продакшен Cloudflare Workers + D1 не меняется.

Для полноценной публикации серверной платформы (со всеми **1 200 личностями**, **3 600 загадками**, **8 режимами игры**, мультиплеерными комнатами **Quiz Night** и сохранением прогресса) подготовлены три готовых сценария развёртывания.

---

## Быстрая проверка готовности перед деплоем

Все артефакты находятся в корне репозитория:
- `Dockerfile` — многостадийная сборка на базе `node:22-bookworm-slim` с нативной компиляцией `better-sqlite3`, запуском от непривилегированного пользователя `node`, встроенным `HEALTHCHECK` (`/api/health`) и автоинициализацией верифицированных партий данных.
- `docker-compose.yml` — продакшн-стек с постоянным томом `jhq_data` (`/data/jhq.db` в режиме WAL) и двумя подключаемыми профилями публикации: `cloudflare` и `caddy`.
- `deploy/docker-entrypoint.sh` — при первом старте на чистом томе автоматически импортирует и публикует все подтверждённые партии (`verification_status === "Подтверждено"`), а при последующих обновлениях синхронизирует схемы и новые пакеты без сброса пользовательских данных.
- `deploy/Caddyfile` — конфигурация обратного прокси с автоматическим Let's Encrypt TLS (HTTP/2 + HTTP/3), сжатием `zstd/gzip`, заголовками безопасности и `immutable`-кэшированием иллюстраций `/api/media/*`.
- `deploy/vps-deploy.sh` — скрипт обновления в одну команду с атомарным онлайн-бэкапом SQLite перед пересборкой.

---

## Сценарий А (Рекомендуемый): Docker + Cloudflare Tunnel (без открытия портов и белого IP)

Позволяет опубликовать платформу на вашем домене в Cloudflare с защитой от DDoS, CDN-кэшированием WebP-иллюстраций и автоматическим HTTPS **даже без открытых портов `80/443`** (на любом VPS или домашнем сервере).

1. Откройте [Cloudflare Zero Trust Dashboard](https://one.dash.cloudflare.com/) → **Networks → Tunnels → Create a tunnel** (`Cloudflared`).
2. Скопируйте выданный токен туннеля (`eyJhIjoi...`).
3. В вкладке **Public Hostname** туннеля укажите ваш домен (например, `quest.example.com`) и целевой сервис:
   - **Type**: `HTTP`
   - **URL**: `web:3000`
4. На сервере клонируйте репозиторий, создайте `.env` и запустите стек:

```bash
git clone https://github.com/TsurevD/jewish-history-quest.git
cd jewish-history-quest
cp .env.example .env
# Добавьте CLOUDFLARE_TUNNEL_TOKEN=<ваш_токен> в .env
chmod +x deploy/vps-deploy.sh
./deploy/vps-deploy.sh cloudflare
```

---

## Сценарий Б: VPS (Ubuntu / Debian) + Docker Compose + Caddy Auto-HTTPS (+ Cloudflare CDN)

Подходит для любого облачного VPS (Hetzner, DigitalOcean, Timeweb, Selectel, AWS Lightsail, Oracle Cloud) с публичным IPv4/IPv6 и открытыми портами `80` и `443`.

1. Направьте `A`/`AAAA`-запись вашего домена (`quest.example.com`) на IP вашего VPS.
   - Если используете проксирование Cloudflare (оранжевое облако), включите в Cloudflare **SSL/TLS → Overview → Full (strict)**.
2. На VPS выполните:

```bash
git clone https://github.com/TsurevD/jewish-history-quest.git
cd jewish-history-quest
cp .env.example .env
# Укажите ваш домен в .env:
# JHQ_DOMAIN=quest.example.com
chmod +x deploy/vps-deploy.sh
./deploy/vps-deploy.sh caddy
```

3. Проверьте статус здоровья платформы:

```bash
curl -s https://quest.example.com/api/health | jq
```

Ожидаемый ответ:
```json
{
  "status": "ok",
  "platform": "Jewish History Quest",
  "stats": {
    "publishedPersons": 1200,
    "publishedRiddles": 3600,
    "readyVisuals": 263,
    "quizPacks": 2
  }
}
```

---

## Рекомендуемые правила кэширования в Cloudflare

В разделе **Cloudflare → Caching → Cache Rules** можно добавить одно правило для мгновенной отдачи архивных иллюстраций с ближайшего узла CDN:
- **If**: `URI Path` starts with `/api/media/` OR `URI Path` starts with `/_next/static/`
- **Then**: `Eligible for cache`, Edge TTL = `1 month`.
*(Игровые эндпоинты `/api/game/*`, `/api/quiz-night/*`, `/api/auth/*` и динамические страницы автоматически отдают `no-store` / динамические заголовки и не кэшируются на CDN).*

---

## Резервное копирование и обслуживание SQLite (`WAL`)

База данных хранится в Docker-томе `jhq_data` по пути `/data/jhq.db`.

- **Ручной горячий бэкап без остановки сервера**:
  ```bash
  docker exec jhq-web sqlite3 /data/jhq.db ".backup '/data/backups/manual-$(date -u +%Y%m%d).db'"
  docker cp jhq-web:/data/backups/. ./backups/
  ```
- **Бэкап из веб-интерфейса**: авторизуйтесь под учётной записью администратора (`/profile` → `/admin`) и нажмите **«Создать резервную копию БД»** (`POST /api/admin/backup`).
- **Пароль администратора в продакшне**: перед запуском обязательно задайте собственный `JHQ_ADMIN_PASSWORD` (и при желании `JHQ_ADMIN_EMAIL`) в `.env` — при старте контейнера хэш администратора автоматически синхронизируется с переменной окружения.
