import type { Bot } from '@maxhub/max-bot-api'

import { config, getTelegramToken } from '../config'
import { logger } from './logger'
import { telegramAxios } from './telegramAxios'

/** Оператор, которому шлём алерты о сбоях переноса постов и комментариев. */
export const OPERATOR_ALERT_USER_ID = 86517651

const ALERT_COOLDOWN_MS = 10 * 60_000
const lastAlerts = new Map<string, number>()
const suppressedAlerts = new Map<string, { count: number; lastMessage: string }>()

let maxBotRef: Bot | null = null

export function setAdminAlertBot(bot: Bot): void {
  maxBotRef = bot
}

function operatorRecipientIds(): number[] {
  const ids = new Set<number>([OPERATOR_ALERT_USER_ID])
  if (Number.isInteger(config.ADMIN_CHAT_ID) && config.ADMIN_CHAT_ID !== 0) {
    ids.add(config.ADMIN_CHAT_ID)
  }
  return [...ids]
}

function formatAlertText(message: string, details?: Record<string, unknown>): string {
  const parts = [`🚨 МаксКоммент: ${message}`]
  if (details && Object.keys(details).length > 0) {
    parts.push(JSON.stringify(details, null, 2).slice(0, 500))
  }
  return parts.join('\n')
}

/** Текст про алерты, которые кулдаун не отправил. Пустая строка, если таких не было. */
export function describeSuppressedAlerts(count: number, lastMessage: string): string {
  if (!Number.isFinite(count) || count <= 0) {
    return ''
  }
  const last = lastMessage.replace(/\s+/g, ' ').trim().slice(0, 180)
  return `\n\nС прошлого оповещения ещё ${count}. Последнее: ${last}`
}

/**
 * MAX Bot API: 30 вызовов/сек. Пачка алертов при старте (bootstrap, dead-letter)
 * шла параллельно и ловила 429 «Too many requests» — поэтому доставки
 * сериализуем одной очередью и держим интервал между DM.
 */
const ALERT_SEND_MIN_INTERVAL_MS = 250
const ALERT_MAX_SEND_RETRIES = 3
const ALERT_429_RETRY_DELAY_MS = 1_100

/** Получатель, которому невозможно доставить (бот не может писать / неверный id):
 *  после серии отказов паузим его на час, иначе каждый алерт тонет в WARN-логах. */
const RECIPIENT_FAILS_BEFORE_PAUSE = 3
const RECIPIENT_PAUSE_MS = 60 * 60_000
const recipientFails = new Map<number, number>()
const recipientPausedUntil = new Map<number, number>()

let alertDeliveryTail: Promise<void> = Promise.resolve()
let lastMaxSendAt = 0

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function recordRecipientResult(userId: number, ok: boolean): void {
  if (ok) {
    recipientFails.delete(userId)
    recipientPausedUntil.delete(userId)
    return
  }
  const fails = (recipientFails.get(userId) ?? 0) + 1
  recipientFails.set(userId, fails)
  if (fails >= RECIPIENT_FAILS_BEFORE_PAUSE) {
    recipientPausedUntil.set(userId, Date.now() + RECIPIENT_PAUSE_MS)
    logger.warn('[alertService] доставить алерты получателю не удаётся — пауза на 1 час', {
      userId,
      consecutiveFailures: fails,
      hint: 'проверьте ADMIN_CHAT_ID: пользователь должен открыть бот в MAX (для MAX DM) или быть доступен боту в Telegram',
    })
  }
}

async function sendViaMax(userId: number, text: string): Promise<boolean> {
  const bot = maxBotRef
  if (!bot) {
    return false
  }
  for (let attempt = 1; attempt <= ALERT_MAX_SEND_RETRIES; attempt += 1) {
    const wait = ALERT_SEND_MIN_INTERVAL_MS - (Date.now() - lastMaxSendAt)
    if (wait > 0) {
      await sleep(wait)
    }
    lastMaxSendAt = Date.now()
    try {
      try {
        await bot.api.sendMessageToUser(userId, text)
        return true
      } catch {
        await bot.api.sendMessageToChat(userId, text)
        return true
      }
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0
      if (status === 429 && attempt < ALERT_MAX_SEND_RETRIES) {
        await sleep(ALERT_429_RETRY_DELAY_MS * attempt)
        continue
      }
      logger.warn('[alertService] MAX deliver failed', { userId, err })
      return false
    }
  }
  return false
}

async function sendViaTelegram(userId: number, text: string): Promise<boolean> {
  const tgBotToken = getTelegramToken()
  if (!tgBotToken) {
    return false
  }
  try {
    await telegramAxios.post(
      `https://api.telegram.org/bot${tgBotToken}/sendMessage`,
      { chat_id: userId, text },
      { timeout: 10_000 },
    )
    return true
  } catch (err: unknown) {
    logger.warn('[alertService] Telegram deliver failed', { userId, err })
    return false
  }
}

async function deliverToRecipient(userId: number, text: string): Promise<boolean> {
  if (await sendViaMax(userId, text)) {
    return true
  }
  return sendViaTelegram(userId, text)
}

export async function sendAdminAlert(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): Promise<void> {
  const now = Date.now()
  const lastSent = lastAlerts.get(code) ?? 0
  if (now - lastSent < ALERT_COOLDOWN_MS) {
    const prev = suppressedAlerts.get(code) ?? { count: 0, lastMessage: message }
    prev.count += 1
    prev.lastMessage = message
    suppressedAlerts.set(code, prev)
    return
  }
  lastAlerts.set(code, now)
  const suppressed = suppressedAlerts.get(code)
  suppressedAlerts.delete(code)

  const text = (
    formatAlertText(message, details) +
    (suppressed ? describeSuppressedAlerts(suppressed.count, suppressed.lastMessage) : '')
  ).slice(0, 3500)
  const recipients = operatorRecipientIds()

  const work = async (): Promise<void> => {
    let delivered = false
    for (const userId of recipients) {
      const pausedUntil = recipientPausedUntil.get(userId) ?? 0
      if (Date.now() < pausedUntil) {
        continue
      }
      const ok = await deliverToRecipient(userId, text)
      recordRecipientResult(userId, ok)
      if (ok) {
        delivered = true
      }
    }
    if (!delivered) {
      logger.warn('[alertService] alert not delivered to any recipient', {
        code,
        recipients,
        hasMaxBot: maxBotRef != null,
        hasTgToken: Boolean(getTelegramToken()),
      })
    }
  }

  alertDeliveryTail = alertDeliveryTail.then(work, work)
  await alertDeliveryTail
}
