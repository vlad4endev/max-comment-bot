# Интеграция через API v1

Внешний REST API бота: аналитика, автопостинг, логи, каналы, цепочки переноса и журнал ошибок. Рабочие методы закрыты ключом. Документация в рантайме: `GET /api/v1/docs`, схема OpenAPI: `GET /api/v1/openapi.json`.

## 1. Включение

### Вариант A — ключ в `.env`

```env
PUBLIC_API_KEY=mcb_длинный_случайный_секрет
# необязательно:
# PUBLIC_API_SCOPES=analytics:read,channels:read,logs:read,errors:read,system:read,autopost:read,autopost:write,errors:write
# PUBLIC_API_CORS_ORIGINS=https://crm.example.com
```

Перезапустите процесс после изменения `.env`.

Ключ из окружения по умолчанию получает все области доступа. `PUBLIC_API_SCOPES` сужает список.

### Вариант B — ключи из админки

1. Войдите в панель: `POST /api/admin/panel-login`.
2. Создайте ключ: `POST /api/admin/api-keys`.
3. Сохраните поле `key` из ответа — повторно оно не показывается.
4. Список: `GET /api/admin/api-keys`. Отзыв: `DELETE /api/admin/api-keys/:id`.

Ключ из админки по умолчанию получает только области чтения. Чтобы разрешить запись, передайте `scopes` явно.

Пока нет ни `PUBLIC_API_KEY`, ни активного ключа в хранилище, рабочие методы отвечают `503 api_disabled`.

## 2. Вызов

Базовый путь: `/api/v1`.

Передайте ключ одним из заголовков:

```http
Authorization: Bearer mcb_...
X-Api-Key: mcb_...
```

Пример:

```bash
export BASE=https://bot.example.com
export KEY="$PUBLIC_API_KEY"

curl -sS -H "Authorization: Bearer $KEY" "$BASE/api/v1/me"
curl -sS -H "X-Api-Key: $KEY" "$BASE/api/v1/analytics/dashboard?days=7"
```

Каждый ответ содержит `X-Request-Id`. Свой идентификатор можно передать тем же заголовком.

Лимит: 120 запросов в минуту. При превышении — HTTP 429 и `Retry-After`.

## 3. Области доступа

| Область | Методы |
| --- | --- |
| `system:read` | `/me`, `/health`, `/health/ready`, `/status` |
| `analytics:read` | `/analytics/*` |
| `channels:read` | `/channels`, `/channels/:chatId`, `/channels/telegram`, `/chains/telegram`, `/chains/vk` |
| `logs:read` | `/logs`, `/logs/chains`, `/logs/chains/:chainId`, `/logs/activity` |
| `errors:read` | `/errors`, `/errors/incidents`, `/errors/dead-letters`, `/errors/comment-sync` |
| `errors:write` | подтверждение инцидентов, повтор и закрытие dead-letter |
| `autopost:read` | чтение автопостов, статистики, каналов публикации |
| `autopost:write` | создание, правка, пауза, публикация, удаление автопостов |

Недостаточно прав → `403` с `"error": "insufficient_scope"`.

## 4. Формат ошибок

```json
{
  "error": "unauthorized",
  "message": "Неверный или отозванный ключ API.",
  "request_id": "2c0b…"
}
```

| HTTP | `error` | Смысл |
| --- | --- | --- |
| 400 | `invalid_*` | Некорректный параметр |
| 401 | `unauthorized` | Нет ключа или ключ отозван |
| 403 | `insufficient_scope` | Ключу не хватает области |
| 404 | `not_found` | Нет маршрута или сущности |
| 429 | текст лимитера | Слишком много запросов |
| 500 | `internal_error` | Сбой обработчика |
| 503 | `api_disabled` / `not_ready` | API не настроен или система не готова |

Маршруты автопостинга сохраняют формат админки (`{ "error": "…" }` или `{ "ok": true, "post": {…} }`).

## 5. Аналитика

### `GET /api/v1/analytics/summary`

Краткие счётчики: каналы, подписчики бота, комментарии, посты, бейджи меню.

### `GET /api/v1/analytics/dashboard?days=7`

`days`: `7`, `30` или `0` (всё время). В ответе:

- `totals` — каналы, посты, комментарии, ответы, уникальные авторы;
- `funnel` — подписчики бота, notify, комментаторы, пользователи Mini App;
- `effectiveness` — оценка, reply rate, engagement, текстовые выводы;
- `timeseries` — ряд по дням;
- `channels` — разбивка по каналам.

### Остальные сводки

- `GET /api/v1/analytics/telegram` — каналы Telegram и последние пересылки.
- `GET /api/v1/analytics/integrations` — интеграции и потоки. Превью токена MAX не отдаётся.
- `GET /api/v1/analytics/autoposts` — статистика автопостов и состояние планировщика.

## 6. Каналы

### `GET /api/v1/channels`

Список каналов MAX: `chat_id`, `title`, `status` (`active` / `pending`), счётчики постов, комментариев и неотвеченных.

### `GET /api/v1/channels/:chatId`

Карточка канала, настройки (`settings`), до 20 последних комментариев и связанные цепочки Telegram без токена бота.

### `GET /api/v1/channels/telegram`

Снимок каналов из Telegram-интеграции: id, название, username, тип, `botIsAdmin`.

### Цепочки

- `GET /api/v1/chains/telegram` — связки TG→MAX. Вместо `bot_token` поле `has_bot_token`.
- `GET /api/v1/chains/vk` — связки VK. Вместо `vk_token` поле `has_vk_token`.

## 7. Логи

### `GET /api/v1/logs`

Параметры: `level=INFO|WARN|ERROR|DEBUG`, `filter` (подстрока), `limit` (до 500).

Ответ: `entries[]` с полями `ts`, `level`, `message`, `extra`, `raw` и сводка `stats`.

### Цепочки переноса

- `GET /api/v1/logs/chains` — здоровье всех цепочек, очереди, последние события.
- `GET /api/v1/logs/chains/:chainId` — ошибки, очереди постов/комментариев и открытые dead-letter одной цепочки.

### `GET /api/v1/logs/activity?limit=15`

Последние события админ-журнала.

## 8. Ошибки системы

### `GET /api/v1/errors`

Одна сводка для мониторинга:

- `ready` — можно ли пользоваться Mini App (`ok`, `reasons`);
- `incidents` — открытые пользовательские сбои;
- `dead_letters` — недоставленные комментарии и посты;
- `chains` — здоровье переноса.

### Инциденты

`GET /api/v1/errors/incidents?status=open|acked|all&limit=50`

Поля: `source` (`miniapp` / `api` / `bot`), `route`, `user_message`, `raw_error`, `hit_count`, время первого и последнего появления.

Закрыть: `POST /api/v1/errors/incidents/:id/ack` с областью `errors:write`.

### Dead-letter

`GET /api/v1/errors/dead-letters?chain_id=&kind=dead|skipped&include_resolved=true&limit=100`

Внутренний `payload` скрыт: в нём может быть токен. Есть флаг `has_payload`.

- `POST /api/v1/errors/dead-letters/:id/retry` — вернуть в очередь.
- `POST /api/v1/errors/dead-letters/:id/resolve` — закрыть без повтора.

### Диагностика синхронизации

`GET /api/v1/errors/comment-sync?chain_id=`

По каждой цепочке: тред обсуждений, права бота, дыры маппинга, очередь MAX→TG, список проблем и рекомендации.

## 9. Автопостинг

Префикс: `/api/v1/autoposts`. Чтение требует `autopost:read`, изменение — `autopost:write`.

| Метод | Путь | Действие |
| --- | --- | --- |
| GET | `/autoposts` | Список. Фильтры: `status`, `channelId`, `scheduleType`, `search`, `tag`, `from`, `to` |
| GET | `/autoposts/stats` | Счётчики и планировщик |
| GET | `/autoposts/scheduler` | Состояние планировщика |
| GET | `/autoposts/channels` | Каналы Telegram и MAX, куда бот может публиковать |
| GET | `/autoposts/:id` | Карточка |
| GET | `/autoposts/:id/log` | Журнал публикаций |
| POST | `/autoposts` | Создать |
| PATCH | `/autoposts/:id` | Изменить |
| PATCH | `/autoposts/:id/pause` | Пауза |
| PATCH | `/autoposts/:id/resume` | Снова в расписание |
| POST | `/autoposts/:id/publish-now` | Опубликовать сейчас |
| DELETE | `/autoposts/:id` | Удалить |

Создание разового поста:

```bash
curl -sS -X POST "$BASE/api/v1/autoposts" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "target_channel_id": "-1001234567890",
    "channel_title": "Новости",
    "platform": "telegram",
    "text": "Пост из CRM",
    "schedule_type": "once",
    "scheduled_local": "2026-12-29T12:30",
    "timezone": "Europe/Moscow"
  }'
```

Серия:

```json
{
  "target_channel_id": "-1001234567890",
  "platform": "max",
  "text": "Ежедневный пост",
  "schedule_type": "recurring",
  "scheduled_local": "2026-12-29T09:00",
  "timezone": "Europe/Moscow",
  "weekdays": [1, 2, 3, 4, 5],
  "daily_times": ["09:00", "18:00"]
}
```

Медиа: `multipart/form-data`, поле файлов `media` (до 10 файлов). Текстовые поля те же, массивы можно передать JSON-строкой.

## 10. Система

- `GET /api/v1/me` — id ключа, имя, источник (`env` / `store`), области.
- `GET /api/v1/health` — uptime и память.
- `GET /api/v1/health/ready` — готовность для пользователей; HTTP 503, если людям сейчас плохо.
- `GET /api/v1/status` — MAX, Telegram, VK без токенов.

Публичные проверки процесса по-прежнему доступны без ключа: `GET /health`, `GET /health/ready`, `GET /health/telegram`.

## 11. Клиенты

JavaScript (только сервер):

```js
async function api(path) {
  const res = await fetch(`${process.env.BOT_BASE}/api/v1${path}`, {
    headers: { Authorization: `Bearer ${process.env.PUBLIC_API_KEY}` },
  })
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data.message || data.error || res.statusText)
  }
  return data
}

const dashboard = await api('/analytics/dashboard?days=30')
const errors = await api('/errors')
```

Python:

```python
import os
import requests

session = requests.Session()
session.headers['Authorization'] = f"Bearer {os.environ['PUBLIC_API_KEY']}"
base = os.environ['BOT_BASE'].rstrip('/') + '/api/v1'

channels = session.get(f'{base}/channels', timeout=20)
channels.raise_for_status()
print(channels.json())
```

## 12. Безопасность

- Ключ храните на сервере интеграции. Не кладите его в Mini App и фронтенд.
- Выдавайте минимальные области. Для витрины аналитики достаточно `analytics:read` и `channels:read`.
- API не возвращает токены Telegram, VK, MAX, ключи ИИ и пароль админки.
- Файл `data/public-api-keys.json` хранит только хеши ключей. Не коммитьте его.
- Отзовите ключ сразу, если он попал в логи или репозиторий.
- Для браузерного клиента задайте точный список `PUBLIC_API_CORS_ORIGINS`.

## 13. Что не входит в v1

Этот API не заменяет Mini App и админ-панель. Через него нельзя войти пользователем канала, модерировать комментарии от имени администратора канала или менять токены интеграций. Для этого остаются `/miniapp`, `/admin` и `/admin/channel`.
