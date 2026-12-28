export function buildPublicApiDocsHtml(): string {
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>MAX Comment Bot — API v1</title>
  <style>
    :root { color-scheme: light dark; --bg:#0f1419; --card:#1a222c; --text:#e8eef4; --muted:#9aa8b5; --acc:#6cb6ff; --line:#2a3542; }
    body { margin:0; font:16px/1.55 system-ui,sans-serif; background:var(--bg); color:var(--text); }
    main { max-width:920px; margin:0 auto; padding:32px 20px 64px; }
    h1 { font-size:1.8rem; margin:0 0 8px; }
    h2 { margin-top:2rem; border-bottom:1px solid var(--line); padding-bottom:.3rem; }
    p, li { color:var(--text); }
    .muted { color:var(--muted); }
    a { color:var(--acc); }
    code, pre { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:.9em; }
    pre { background:var(--card); padding:12px 14px; overflow:auto; border-radius:10px; }
    table { width:100%; border-collapse:collapse; margin:12px 0 20px; }
    th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
    th { color:var(--muted); font-weight:600; }
    .card { background:var(--card); border-radius:12px; padding:16px 18px; margin:16px 0; }
  </style>
</head>
<body>
<main>
  <h1>Публичный API v1</h1>
  <p class="muted">Доступ к аналитике, автопостингу, логам, каналам и журналу ошибок бота. Машиночитаемая схема: <a href="/api/v1/openapi.json">/api/v1/openapi.json</a>.</p>

  <div class="card">
    <strong>Базовый URL:</strong> <code>https://&lt;ваш-домен&gt;/api/v1</code><br>
    <strong>Ключ:</strong> <code>Authorization: Bearer &lt;ключ&gt;</code> или <code>X-Api-Key: &lt;ключ&gt;</code>
  </div>

  <h2>Быстрый старт</h2>
  <ol>
    <li>Задайте <code>PUBLIC_API_KEY</code> в <code>.env</code> или создайте ключ через админ-API <code>POST /api/admin/api-keys</code>.</li>
    <li>Перезапустите бота, если меняли переменные окружения.</li>
    <li>Вызовите <code>GET /api/v1/me</code> с ключом и проверьте области доступа.</li>
  </ol>
  <pre>curl -sS -H "Authorization: Bearer $PUBLIC_API_KEY" \\
  https://bot.example.com/api/v1/analytics/dashboard?days=7</pre>

  <h2>Аутентификация и права</h2>
  <p>Без ключа доступны только каталог <code>/api/v1</code>, эта страница и OpenAPI. Все рабочие методы требуют ключ.</p>
  <table>
    <thead><tr><th>Область</th><th>Что открывает</th></tr></thead>
    <tbody>
      <tr><td><code>analytics:read</code></td><td>Сводки, дашборд, статистика автопостов и интеграций</td></tr>
      <tr><td><code>autopost:read</code></td><td>Список, карточка, журнал и каналы автопостинга</td></tr>
      <tr><td><code>autopost:write</code></td><td>Создание, правка, пауза, публикация и удаление автопостов</td></tr>
      <tr><td><code>logs:read</code></td><td>Runtime-логи, здоровье цепочек, активность админки</td></tr>
      <tr><td><code>channels:read</code></td><td>Каналы MAX, Telegram, цепочки TG/VK без токенов</td></tr>
      <tr><td><code>errors:read</code></td><td>Инциденты, dead-letter, диагностика синхронизации</td></tr>
      <tr><td><code>errors:write</code></td><td>Закрытие инцидентов, повтор и закрытие dead-letter</td></tr>
      <tr><td><code>system:read</code></td><td>Ключ, health, статус платформ</td></tr>
    </tbody>
  </table>
  <p>Ключ из <code>PUBLIC_API_KEY</code> по умолчанию получает все области. Список можно сузить через <code>PUBLIC_API_SCOPES</code>. Ключи из админки по умолчанию получают только чтение.</p>

  <h2>Создание ключа из админки</h2>
  <pre>curl -c cookies.txt -X POST https://bot.example.com/api/admin/panel-login \\
  -H "Content-Type: application/json" \\
  -d '{"username":"admin","password":"secret"}'

curl -b cookies.txt -X POST https://bot.example.com/api/admin/api-keys \\
  -H "Content-Type: application/json" \\
  -d '{"name":"crm","scopes":["analytics:read","channels:read","errors:read"]}'</pre>
  <p>Поле <code>key</code> в ответе показывается один раз. Сохраните его сразу. Отозвать: <code>DELETE /api/admin/api-keys/&lt;id&gt;</code>.</p>

  <h2>Ответы и ошибки</h2>
  <p>Успех — JSON объекта ресурса. Ошибка:</p>
  <pre>{
  "error": "unauthorized",
  "message": "Неверный или отозванный ключ API.",
  "request_id": "…"
}</pre>
  <table>
    <thead><tr><th>HTTP</th><th>Код</th><th>Когда</th></tr></thead>
    <tbody>
      <tr><td>401</td><td><code>unauthorized</code></td><td>Нет ключа или ключ неверный</td></tr>
      <tr><td>403</td><td><code>insufficient_scope</code></td><td>Ключу не хватает области</td></tr>
      <tr><td>404</td><td><code>not_found</code></td><td>Нет маршрута или сущности</td></tr>
      <tr><td>429</td><td>—</td><td>Больше 120 запросов в минуту</td></tr>
      <tr><td>503</td><td><code>api_disabled</code></td><td>API ещё не настроен</td></tr>
    </tbody>
  </table>
  <p>Каждый ответ содержит заголовок <code>X-Request-Id</code>. Можно передать свой идентификатор тем же заголовком.</p>

  <h2>Аналитика</h2>
  <table>
    <thead><tr><th>Метод</th><th>Назначение</th></tr></thead>
    <tbody>
      <tr><td><code>GET /analytics/summary</code></td><td>Каналы, подписчики бота, посты, комментарии</td></tr>
      <tr><td><code>GET /analytics/dashboard?days=7|30|0</code></td><td>Дашборд: воронка, эффективность, ряды, каналы. <code>0</code> — всё время</td></tr>
      <tr><td><code>GET /analytics/telegram</code></td><td>Каналы и пересылки Telegram</td></tr>
      <tr><td><code>GET /analytics/integrations</code></td><td>Сводка интеграций без превью токена</td></tr>
      <tr><td><code>GET /analytics/autoposts</code></td><td>Статистика автопостинга и планировщик</td></tr>
    </tbody>
  </table>

  <h2>Каналы и цепочки</h2>
  <table>
    <thead><tr><th>Метод</th><th>Назначение</th></tr></thead>
    <tbody>
      <tr><td><code>GET /channels</code></td><td>Каналы MAX: статус, посты, комментарии, без ответа</td></tr>
      <tr><td><code>GET /channels/:chatId</code></td><td>Карточка канала, настройки, последние комментарии, связанные TG-цепочки</td></tr>
      <tr><td><code>GET /channels/telegram</code></td><td>Каналы Telegram из интеграции</td></tr>
      <tr><td><code>GET /chains/telegram</code></td><td>Цепочки TG→MAX. Токен бота не отдаётся, есть флаг <code>has_bot_token</code></td></tr>
      <tr><td><code>GET /chains/vk</code></td><td>Цепочки VK. Токен не отдаётся, есть флаг <code>has_vk_token</code></td></tr>
    </tbody>
  </table>

  <h2>Логи</h2>
  <table>
    <thead><tr><th>Метод</th><th>Назначение</th></tr></thead>
    <tbody>
      <tr><td><code>GET /logs?level=ERROR&amp;filter=telegram&amp;limit=200</code></td><td>Хвост runtime-лога</td></tr>
      <tr><td><code>GET /logs/chains</code></td><td>Здоровье всех цепочек переноса</td></tr>
      <tr><td><code>GET /logs/chains/:chainId</code></td><td>Ошибки, очереди и dead-letter цепочки</td></tr>
      <tr><td><code>GET /logs/activity?limit=15</code></td><td>Последние действия админки</td></tr>
    </tbody>
  </table>

  <h2>Ошибки системы</h2>
  <table>
    <thead><tr><th>Метод</th><th>Назначение</th></tr></thead>
    <tbody>
      <tr><td><code>GET /errors</code></td><td>Сводка: готовность, инциденты, dead-letter, цепочки</td></tr>
      <tr><td><code>GET /errors/incidents?status=open|acked|all</code></td><td>Журнал сбоев Mini App, API и бота</td></tr>
      <tr><td><code>POST /errors/incidents/:id/ack</code></td><td>Закрыть инцидент (<code>errors:write</code>)</td></tr>
      <tr><td><code>GET /errors/dead-letters</code></td><td>Недоставленные комментарии и посты. Поле payload скрыто</td></tr>
      <tr><td><code>POST /errors/dead-letters/:id/retry</code></td><td>Повторить перенос</td></tr>
      <tr><td><code>POST /errors/dead-letters/:id/resolve</code></td><td>Пометить запись решённой</td></tr>
      <tr><td><code>GET /errors/comment-sync?chain_id=</code></td><td>Диагностика синхронизации комментариев</td></tr>
    </tbody>
  </table>

  <h2>Автопостинг</h2>
  <p>Те же операции, что в админке, на префиксе <code>/api/v1/autoposts</code>. Создание принимает JSON или <code>multipart/form-data</code> с файлами <code>media</code>.</p>
  <pre>curl -sS -X POST https://bot.example.com/api/v1/autoposts \\
  -H "Authorization: Bearer $PUBLIC_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "target_channel_id": "-100123",
    "platform": "telegram",
    "text": "Пост из внешней системы",
    "schedule_type": "once",
    "scheduled_local": "2026-12-29T12:30",
    "timezone": "Europe/Moscow"
  }'</pre>
  <table>
    <thead><tr><th>Метод</th><th>Назначение</th></tr></thead>
    <tbody>
      <tr><td><code>GET /autoposts</code></td><td>Список с фильтрами status, channelId, scheduleType, search, tag, from, to</td></tr>
      <tr><td><code>GET /autoposts/:id</code></td><td>Карточка</td></tr>
      <tr><td><code>GET /autoposts/:id/log</code></td><td>Журнал публикаций</td></tr>
      <tr><td><code>GET /autoposts/stats</code></td><td>Счётчики</td></tr>
      <tr><td><code>GET /autoposts/scheduler</code></td><td>Планировщик</td></tr>
      <tr><td><code>GET /autoposts/channels</code></td><td>Каналы, куда можно публиковать</td></tr>
      <tr><td><code>POST /autoposts</code></td><td>Создать</td></tr>
      <tr><td><code>PATCH /autoposts/:id</code></td><td>Изменить</td></tr>
      <tr><td><code>PATCH /autoposts/:id/pause</code></td><td>Пауза</td></tr>
      <tr><td><code>PATCH /autoposts/:id/resume</code></td><td>Возобновить</td></tr>
      <tr><td><code>POST /autoposts/:id/publish-now</code></td><td>Опубликовать сразу</td></tr>
      <tr><td><code>DELETE /autoposts/:id</code></td><td>Удалить</td></tr>
    </tbody>
  </table>

  <h2>Система</h2>
  <table>
    <thead><tr><th>Метод</th><th>Назначение</th></tr></thead>
    <tbody>
      <tr><td><code>GET /me</code></td><td>Текущий ключ и области</td></tr>
      <tr><td><code>GET /health</code></td><td>Uptime и память процесса</td></tr>
      <tr><td><code>GET /health/ready</code></td><td>Готовность для пользователей, 503 если людям сейчас плохо</td></tr>
      <tr><td><code>GET /status</code></td><td>MAX, Telegram, VK без секретов</td></tr>
    </tbody>
  </table>

  <h2>Примеры клиентов</h2>
  <pre>// JavaScript
const res = await fetch('https://bot.example.com/api/v1/errors', {
  headers: { Authorization: 'Bearer ' + process.env.PUBLIC_API_KEY }
})
const data = await res.json()
if (!res.ok) throw new Error(data.message || data.error)</pre>
  <pre># Python
import os, requests
r = requests.get(
    'https://bot.example.com/api/v1/channels',
    headers={'X-Api-Key': os.environ['PUBLIC_API_KEY']},
    timeout=20,
)
r.raise_for_status()
print(r.json())</pre>

  <h2>Безопасность</h2>
  <ul>
    <li>Храните ключ только на сервере интеграции, не в браузере Mini App.</li>
    <li>Выдавайте минимальный набор областей.</li>
    <li>Токены Telegram, VK и MAX через этот API не возвращаются.</li>
    <li>Для браузерных клиентов задайте <code>PUBLIC_API_CORS_ORIGINS</code>.</li>
    <li>Полное текстовое руководство лежит в репозитории: <code>docs/api-integration.md</code>.</li>
  </ul>
</main>
</body>
</html>`
}
