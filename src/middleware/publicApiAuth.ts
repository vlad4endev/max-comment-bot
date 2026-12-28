import { randomUUID } from 'node:crypto'

import type express from 'express'

import {
  hasPublicApiScope,
  isPublicApiConfigured,
  verifyPublicApiKey,
  type PublicApiAuthContext,
  type PublicApiScope,
} from '../services/publicApiKeyStore'

export interface PublicApiRequest extends express.Request {
  publicApi?: PublicApiAuthContext
  requestId?: string
}

export function attachPublicApiRequestId(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const incoming = req.get('x-request-id')?.trim()
  const requestId =
    incoming && incoming.length <= 80 && /^[A-Za-z0-9._:-]+$/.test(incoming)
      ? incoming
      : randomUUID()
  ;(req as PublicApiRequest).requestId = requestId
  res.setHeader('X-Request-Id', requestId)
  next()
}

export function readPublicApiKeyFromRequest(req: express.Request): string | null {
  const headerKey = req.get('x-api-key')?.trim()
  if (headerKey) {
    return headerKey
  }
  const auth = req.get('authorization')?.trim() ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(auth)
  return match?.[1]?.trim() || null
}

export function sendPublicApiError(
  req: express.Request,
  res: express.Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const requestId = (req as PublicApiRequest).requestId
  res.status(status).json({
    error: code,
    message,
    request_id: requestId ?? null,
    ...(details !== undefined ? { details } : {}),
  })
}

export function requirePublicApiAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  if (!isPublicApiConfigured()) {
    sendPublicApiError(
      req,
      res,
      503,
      'api_disabled',
      'Внешний API выключен: задайте PUBLIC_API_KEY или создайте ключ в админке.',
    )
    return
  }
  const raw = readPublicApiKeyFromRequest(req)
  if (!raw) {
    sendPublicApiError(
      req,
      res,
      401,
      'unauthorized',
      'Нужен ключ: заголовок Authorization: Bearer <ключ> или X-Api-Key.',
    )
    return
  }
  const ctx = verifyPublicApiKey(raw)
  if (!ctx) {
    sendPublicApiError(req, res, 401, 'unauthorized', 'Неверный или отозванный ключ API.')
    return
  }
  ;(req as PublicApiRequest).publicApi = ctx
  next()
}

export function requirePublicApiScope(scope: PublicApiScope): express.RequestHandler {
  return (req, res, next) => {
    const ctx = (req as PublicApiRequest).publicApi
    if (!ctx) {
      sendPublicApiError(req, res, 401, 'unauthorized', 'Нужна аутентификация API.')
      return
    }
    if (!hasPublicApiScope(ctx, scope)) {
      sendPublicApiError(req, res, 403, 'insufficient_scope', `Нужна область доступа ${scope}.`, {
        required: scope,
        scopes: ctx.scopes,
      })
      return
    }
    next()
  }
}
