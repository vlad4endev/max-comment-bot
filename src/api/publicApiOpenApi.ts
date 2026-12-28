import { PUBLIC_API_SCOPES } from '../services/publicApiKeyStore'

const errorSchema = {
  type: 'object',
  properties: {
    error: { type: 'string' },
    message: { type: 'string' },
    request_id: { type: ['string', 'null'] },
    details: {},
  },
}

function jsonResponse(description: string) {
  return {
    description,
    content: { 'application/json': { schema: { type: 'object' } } },
  }
}

function securedGet(summary: string, scope: string, params?: unknown[]) {
  return {
    get: {
      summary,
      security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
      'x-scope': scope,
      parameters: params,
      responses: {
        '200': jsonResponse('OK'),
        '401': { description: 'Нет ключа или ключ неверный', content: { 'application/json': { schema: errorSchema } } },
        '403': { description: 'Недостаточно прав', content: { 'application/json': { schema: errorSchema } } },
      },
    },
  }
}

export function buildPublicApiOpenApi(): Record<string, unknown> {
  return {
    openapi: '3.0.3',
    info: {
      title: 'MAX Comment Bot Public API',
      version: '1.0.0',
      description:
        'Внешний REST API для аналитики, автопостинга, логов, каналов и журнала ошибок. Документация: /api/v1/docs',
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer' },
        apiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
      },
    },
    paths: {
      '/': {
        get: {
          summary: 'Каталог API (без ключа)',
          security: [],
          responses: { '200': jsonResponse('Каталог') },
        },
      },
      '/docs': {
        get: {
          summary: 'HTML-документация',
          security: [],
          responses: { '200': { description: 'HTML' } },
        },
      },
      '/openapi.json': {
        get: {
          summary: 'OpenAPI 3 спецификация',
          security: [],
          responses: { '200': jsonResponse('OpenAPI') },
        },
      },
      '/me': securedGet('Сведения о текущем ключе', 'system:read'),
      '/health': securedGet('Состояние процесса', 'system:read'),
      '/health/ready': securedGet('Готовность для пользователей', 'system:read'),
      '/status': securedGet('Статус платформ MAX / Telegram / VK', 'system:read'),
      '/analytics/summary': securedGet('Краткая сводка', 'analytics:read'),
      '/analytics/dashboard': securedGet('Дашборд комментариев и каналов', 'analytics:read', [
        { name: 'days', in: 'query', schema: { type: 'integer', enum: [7, 30, 0] } },
      ]),
      '/analytics/telegram': securedGet('Сводка Telegram-интеграции', 'analytics:read'),
      '/analytics/integrations': securedGet('Сводка интеграций и потоков', 'analytics:read'),
      '/analytics/autoposts': securedGet('Статистика автопостинга', 'analytics:read'),
      '/channels': securedGet('Каналы MAX', 'channels:read'),
      '/channels/{chatId}': securedGet('Карточка канала MAX', 'channels:read', [
        { name: 'chatId', in: 'path', required: true, schema: { type: 'integer' } },
      ]),
      '/channels/telegram': securedGet('Каналы Telegram из интеграции', 'channels:read'),
      '/chains/telegram': securedGet('Цепочки TG→MAX без токенов', 'channels:read'),
      '/chains/vk': securedGet('Цепочки VK без токенов', 'channels:read'),
      '/logs': securedGet('Хвост runtime-логов', 'logs:read', [
        { name: 'level', in: 'query', schema: { type: 'string', enum: ['INFO', 'WARN', 'ERROR', 'DEBUG'] } },
        { name: 'filter', in: 'query', schema: { type: 'string' } },
        { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 500 } },
      ]),
      '/logs/chains': securedGet('Здоровье цепочек переноса', 'logs:read'),
      '/logs/chains/{chainId}': securedGet('Ошибки конкретной цепочки', 'logs:read', [
        { name: 'chainId', in: 'path', required: true, schema: { type: 'string' } },
      ]),
      '/logs/activity': securedGet('Журнал действий админки', 'logs:read', [
        { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 50 } },
      ]),
      '/errors': securedGet('Сводка ошибок системы', 'errors:read'),
      '/errors/incidents': securedGet('Инциденты пользователей и API', 'errors:read', [
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['open', 'acked', 'all'] } },
        { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 200 } },
      ]),
      '/errors/incidents/{id}/ack': {
        post: {
          summary: 'Закрыть инцидент',
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          'x-scope': 'errors:write',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': jsonResponse('OK') },
        },
      },
      '/errors/dead-letters': securedGet('Недоставленные комментарии и посты', 'errors:read', [
        { name: 'chain_id', in: 'query', schema: { type: 'string' } },
        { name: 'kind', in: 'query', schema: { type: 'string', enum: ['dead', 'skipped'] } },
        { name: 'include_resolved', in: 'query', schema: { type: 'boolean' } },
        { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 500 } },
      ]),
      '/errors/dead-letters/{id}/retry': {
        post: {
          summary: 'Повторить dead-letter',
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          'x-scope': 'errors:write',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': jsonResponse('OK') },
        },
      },
      '/errors/dead-letters/{id}/resolve': {
        post: {
          summary: 'Пометить dead-letter решённым',
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          'x-scope': 'errors:write',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': jsonResponse('OK') },
        },
      },
      '/errors/comment-sync': securedGet('Диагностика синхронизации комментариев', 'errors:read', [
        { name: 'chain_id', in: 'query', schema: { type: 'string' } },
      ]),
      '/autoposts': {
        ...securedGet('Список автопостов', 'autopost:read', [
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'channelId', in: 'query', schema: { type: 'string' } },
          { name: 'scheduleType', in: 'query', schema: { type: 'string', enum: ['once', 'recurring'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ]),
        post: {
          summary: 'Создать автопост (JSON или multipart)',
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          'x-scope': 'autopost:write',
          responses: { '200': jsonResponse('Создан') },
        },
      },
      '/autoposts/stats': securedGet('Статистика автопостов', 'autopost:read'),
      '/autoposts/scheduler': securedGet('Состояние планировщика', 'autopost:read'),
      '/autoposts/channels': securedGet('Каналы, доступные для автопостинга', 'autopost:read'),
      '/autoposts/{id}': securedGet('Один автопост', 'autopost:read', [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ]),
      '/autoposts/{id}/log': securedGet('Журнал публикаций автопоста', 'autopost:read', [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ]),
    },
    'x-scopes': PUBLIC_API_SCOPES,
  }
}
