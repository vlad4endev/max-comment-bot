# Чеклист теста синхронизации комментариев

## Предварительные условия

- [ ] Миграция применена: `npx ts-node scripts/apply-comment-sync-migration.ts`
- [ ] В выводе скрипта все пункты с ✅
- [ ] Выбран тестовый chain с `forward_posts: true`
- [ ] У TG-канала привязана Discussion Group (linked chat)
- [ ] Бот добавлен в Discussion Group с правами читать сообщения
- [ ] `forward_comments: true` включён на тестовом chain (см. раздел «Конфиг chain»)

## Конфиг chain

Цепочки TG → MAX хранятся в `data/admin-panel-state.json` (`tg_chains[]`).

Ключевые поля `TgChainRecord`:

| Поле | Тип | Для теста |
|------|-----|-----------|
| `active` | boolean | `true` |
| `forward_posts` | boolean | `true` |
| `forward_comments` | boolean | **`true`** |
| `add_comments_button` | boolean | `true` (чтобы пост попал в miniapp) |
| `max_chat_id` | number | ID канала Max |
| `tg_channel_id` / `tg_username` | string | TG-канал источник |

Включить `forward_comments` через админку:

```http
PATCH /admin/tg-chains/:id
Content-Type: application/json

{ "forward_comments": true }
```

Или вручную в `data/admin-panel-state.json` для нужного chain.

---

## Тест 1: Telegram → Max miniapp

### Шаги

1. Опубликовать пост в TG-канале
2. Дождаться пересылки в Max (обычно < 30 сек)
3. В логах найти:

```
[tgChain] forwarded
```

4. Проверить маппинг в БД (`post_comment_mapping` с `max_mid`)
5. В Discussion Group TG появится авто-репост поста
6. В логах найти:

```
[tgCommentSync] linked discussion post
```

7. Написать комментарий-реплай на авто-репост в Discussion Group
8. В логах найти:

```
[tgCommentSync] synced TG comment to miniapp
```

9. Открыть miniapp под постом в Max
10. **Ожидаемый результат:** комментарий из TG виден в miniapp

### SQL

```sql
SELECT * FROM post_comment_mapping ORDER BY id DESC LIMIT 5;

SELECT comment_id, source, tg_comment_id, synced, text
FROM comments
WHERE source = 'telegram'
ORDER BY created_at DESC LIMIT 5;
```

---

## Тест 2: Max miniapp → Telegram тред

### Шаги

1. Открыть miniapp под тем же постом в Max
2. Администратор отвечает на комментарий из Теста 1
3. В логах найти:

```
[telegramThreadReplySync] delivered admin reply to TG thread
```

4. **Ожидаемый результат:** в Discussion Group ответ вида:

```
👤 Администратор: {текст}
```

как реплай на комментарий пользователя

### SQL

```sql
SELECT comment_id, source, tg_comment_id, tg_thread_reply_id, synced, text
FROM comments
WHERE tg_thread_reply_id IS NOT NULL
ORDER BY created_at DESC LIMIT 5;
```

---

## Тест 3: Защита от петель

### Шаги

1. Написать комментарий в TG-треде
2. Убедиться, что он появился в miniapp (Тест 1)
3. Подождать 30 секунд
4. **Ожидаемый результат:** в TG **нет** второго такого же комментария от бота

### Логи

Не должно быть повторного:

```
[tgCommentSync] synced TG comment to miniapp
```

с тем же `tgCommentId`.

---

## Тест 4: Fallback polling (15 сек)

### Шаги

1. Остановить приложение на 2 минуты
2. Пока остановлено — администратор отвечает в miniapp
3. Запустить приложение снова
4. Подождать до 15 секунд
5. **Ожидаемый результат:** ответ появился в TG-треде (dogоняющий sync через `startMaxCommentSync`)

---

## Возможные проблемы

| Симптом | Причина | Решение |
|---------|---------|---------|
| Комментарий не в miniapp | Бот не в Discussion Group | Добавить бота в группу |
| `post_comment_mapping` пустой | Пост не переслан / нет `max_mid` | Проверить `[tgChain] forwarded` |
| `tg_thread_msg_id` пустой | Авто-репост не пришёл | Проверить linked chat и права бота |
| `forward_comments` выключен | Chain не слушает discussion | `PATCH forward_comments: true` |
| Дубли | Guard не сработал | Проверить `commentSyncGuard` / префикс `👤 Администратор:` |
| Ответ админа не в TG | Нет `tg_thread_msg_id` | Дождаться авто-репоста или новый пост после миграции |
| Пост не в miniapp | Нет кнопки комментариев | `add_comments_button: true` на chain |

---

## Автотест: chat-scoped id и аренда отправки

Скрипт `scripts/test-comment-sync-scope.ts` создаёт изолированную БД в `data/` рядом с собой,
поэтому запускайте его **на копии проекта**, не на боевом каталоге:

```bash
cp -r src scripts tsconfig.json package.json /tmp/cs && ln -s "$PWD/node_modules" /tmp/cs/node_modules
cd /tmp/cs && BOT_TOKEN=x ADMIN_CHAT_ID=1 BOT_NICKNAME=b OWNER_USER_ID=1 WEBHOOK_SECRET=abcdef \
  npx ts-node scripts/test-comment-sync-scope.ts
```

Проверяет: миграцию легаси-БД, одинаковый `message_id` в разных чатах, идемпотентность
сохранения, изоляцию TG/VK и эксклюзивность аренды `comment_sync_lease`.

`scripts/test-telegram-lanes.ts` (БД не трогает) проверяет независимость полос rate limiter
по токенам и TTL-кэш:

```bash
BOT_TOKEN=x ADMIN_CHAT_ID=1 BOT_NICKNAME=b OWNER_USER_ID=1 WEBHOOK_SECRET=abcdef \
  npx ts-node scripts/test-telegram-lanes.ts
```

## Журнал dead-letter

Комментарии, которые не удалось перенести (`dead`) или пропущены осознанно (`skipped`: бронь другой
платформы, вложение без текста), пишутся в `comment_sync_dead_letter`. Админка:

- `GET  /admin/comment-sync/dead-letters?chain_id=&kind=dead|skipped&include_resolved=1`
- `POST /admin/comment-sync/dead-letters/:id/retry` — вернуть в очередь
- `POST /admin/comment-sync/dead-letters/retry-all` `{ "chain_id": "…" }`
- `POST /admin/comment-sync/dead-letters/:id/resolve` — закрыть вручную

`scripts/test-comment-dead-letter.ts` запускается на копии проекта так же, как тест scope.

## Состояние thread-привязки (`thread_status`)

Вместо sentinel `-1` в `tg_thread_msg_id` — поля `thread_status` (`stale` | `suspect`) и `thread_status_at`.
`stale` блокирует resolve на 24 ч, `suspect` (Telegram отверг id, refresh не удался) — на 10 мин; затем попытки
возобновляются. Проверка: `scripts/test-thread-status.ts` (запуск на копии проекта, как остальные БД-тесты).

## Правки и удаления комментариев

| Направление | Событие | Результат |
|-------------|---------|-----------|
| TG → MAX | правка комментария в группе обсуждения | текст комментария в miniapp обновляется (только для комментариев из Telegram); если комментарий ещё в очереди переноса — обновляется сообщение в очереди |
| TG → MAX | удаление в группе обсуждения (нужен MTProto-watcher) | копия из Telegram удаляется в miniapp, счётчик и кнопка обновляются; копии из MAX остаются |
| MAX → TG | админ правит комментарий в miniapp | `editMessageText` у TG-копии (маркер «забронирован в MAX» сохраняется) |
| MAX → TG | админ удаляет комментарий в miniapp | `deleteMessage` у TG-копии; при ошибке (нет прав) — запись `skipped` в журнале dead-letter |

Тест без сети: `scripts/test-comment-edit-delete.ts` (на копии проекта). Быстрее запускать с
`TS_NODE_TRANSPILE_ONLY=1`; скрипты завершаются через `process.exit(0)`.

## Регрессия purge/очереди MAX→TG

`scripts/test-comment-purge-album-mapping.ts` (на копии проекта, как остальные БД-тесты) проверяет:

- у альбома один `max_mid` с несколькими строками маппинга (у большинства кадров треда нет) —
  комментарий с рабочим тредом не списывается purge и не считается «застрявшим»;
- пост без единого рабочего треда списывается как раньше (сентинел + dead-letter);
- повтор из dead-letter сбрасывает бэкофф отправки (`comment_sync_backoff`);
- очередь `listCommentsPendingMaxToTelegramForChat` не зависит от знака `chat_id` (ABS);
- `markCommentUndeliverable` убирает пустой комментарий из очереди (не крутится вечно).

## Регрессия переноса постов TG→MAX

`scripts/test-forward-album-retry.ts` (на копии проекта) проверяет:

- альбом с 2+ файловыми вложениями делится на несколько сообщений MAX
  (MAX отвечает 400 «Must be only one file attachment in message», из-за этого
  в проде посты зависали в бесконечном ретрае);
- картинка или видео, пришедшие из Telegram как document (в том числе с именем UUID
  и без mime), публикуются как фото/видео и остаются в одной галерее, а не карточками «Скачать»;
- ролик (`video`, кружок, mp4-animation) загружается в MAX resumable-загрузкой и не подменяется
  постом из одной подписи, если CDN ответил XML `<retval>1</retval>`;
- задержка ретраев постов эскалируется: 6+ попыток — минута, 20+ — 15 минут,
  60+ — час (раньше — 30 секунд вечно, 60k+ попыток);
- после 80 попыток пост уходит в dead-letter, и «повторить» из админки
  возвращает его в очередь постов (не комментариев).
