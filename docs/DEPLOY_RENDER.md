# Запуск полного сайта на Render (постоянный адрес без вашего компьютера)

Сейчас полный сайт работает на вашем компьютере через Cloudflare Quick Tunnel: он доступен, только пока
компьютер включён, а после перезапуска адрес меняется. Render даёт постоянный адрес вида
`https://jewish-history-quest.onrender.com` (если имя занято, Render добавит к нему суффикс).

Всё нужное уже лежит в репозитории: `render.yaml` (Blueprint), `Dockerfile`, `.dockerignore`,
`deploy/docker-entrypoint.sh`. Аккаунт и вход в Render нужны от вас.

## Что сделать (≈10 минут, бесплатно)

1. Откройте ссылку: <https://render.com/deploy?repo=https://github.com/TsurevD/jewish-history-quest>
2. Войдите в Render через **GitHub** (аккаунт `TsurevD`) и разрешите Render доступ к репозиторию
   `jewish-history-quest`. Если Render попросит привязать карту, это его требование; тариф останется Free.
3. Render покажет Blueprint `jewish-history-quest` (план **Free**). Нажмите **Deploy Blueprint**.
4. Первая сборка Docker-образа занимает 5–15 минут. Когда статус станет **Live**, откройте адрес сервиса.
5. Пароль администратора Render сгенерирует сам: **Dashboard → jewish-history-quest → Environment →
   `JHQ_ADMIN_PASSWORD`** (логин `admin@jhq.local`). Можно заменить на свой. В репозиторий пароль не попадает.
6. Пришлите адрес сервиса. После этого старый адрес GitHub Pages станет перенаправлять на Render:
   для этого достаточно записать адрес в `deploy/public-url.txt` и отправить коммит в `main`.

## Пока Render не запущен: сайт с компьютера обновляется сам

`deploy/site-host.ps1` поднимает production-сервер на :3000 (если он не запущен), запускает Cloudflare
Quick Tunnel, берёт его новый адрес `*.trycloudflare.com` и, если адрес изменился, отправляет в `main`
коммит, который меняет только `deploy/public-url.txt`. После этого GitHub Pages
(<https://tsurevd.github.io/jewish-history-quest/>) через 1–2 минуты перенаправляет на новый адрес.
Остальные файлы в рабочей копии скрипт не трогает: коммит собирается во временном индексе поверх `origin/main`.

- Включить автозапуск при входе в Windows (без прав администратора, ярлык в папке «Автозагрузка»):
  `powershell -NoProfile -ExecutionPolicy Bypass -File deploy\install-autostart.ps1`.
  При входе запускается `site-host.ps1 -Watch`: он раз в минуту проверяет сервер и туннель, перезапускает
  их, если они упали, и публикует новый адрес.
- Запустить вручную один раз: `powershell -NoProfile -ExecutionPolicy Bypass -File deploy\site-host.ps1`
  (с `-ForceNewTunnel` туннель пересоздаётся принудительно).
- Отключить автозапуск: `deploy\install-autostart.ps1 -Uninstall`.
- Логи, копия `cloudflared.exe` и состояние лежат вне репозитория: `%LOCALAPPDATA%\JewishHistoryQuest`.
- Если в `deploy/public-url.txt` записан постоянный адрес (не `trycloudflare.com`, например Render),
  скрипт его не перезаписывает. После запуска Render автозапуск можно отключить.

## Ограничения бесплатного тарифа

- После ~15 минут без посетителей сервис засыпает. Первое открытие после этого занимает около минуты.
- Диск не сохраняется. При каждом перезапуске или новой сборке база создаётся заново из проверенных
  данных (`data/`), поэтому аккаунты игроков, прогресс и таблица лидеров **не сохраняются**. Чтобы они
  сохранялись, нужен платный тариф с постоянным диском (Render Disk), примонтированным в `/data`.
- 512 МБ памяти.
- `autoDeploy: true`: каждый push в `main` пересобирает сайт.

## Свой домен (необязательно)

Если подключите свой домен (Settings → Custom Domains), добавьте переменную `SITE_URL=https://ваш-домен`,
чтобы канонические ссылки и sitemap указывали на него. Без неё адрес берётся из запроса.

Раньше в `render.yaml` был прописан `SITE_URL: https://jewishquiz.gtags.link`, но такого DNS-имени сейчас
не существует, и все канонические ссылки, sitemap и ссылки «поделиться» вели бы на нерабочий адрес. Поэтому
значение убрано. Если этот домен ваш, сначала подключите его в Render (CNAME `jewishquiz` → адрес
`*.onrender.com`), а потом задайте `SITE_URL` в Environment.
