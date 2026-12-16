/**
 * Чистая оценка готовности: без БД и сети, чтобы её можно было проверить отдельно.
 * GET /health этим не пользуется и по-прежнему отвечает 200, пока процесс жив.
 */

export type ChainHealthLevel = 'ok' | 'attention' | 'critical'

export type ReadyInput = {
  uptimeSec: number
  chainHealth: ChainHealthLevel | null
  chainLabel: string | null
  telegramHasToken: boolean
  telegramApiOk: boolean
  /** 0 — проверка ещё не выполнялась, это не сбой. */
  telegramCheckedAtMs: number
  nowMs: number
}

export type ReadyVerdict = {
  ok: boolean
  reasons: string[]
  /** Цепочка в critical после стартовой паузы. Повторы этого флага можно алертить. */
  chainCritical: boolean
}

const STARTUP_GRACE_SEC = 120

export function evaluateReady(input: ReadyInput): ReadyVerdict {
  const reasons: string[] = []
  const startupGrace = input.uptimeSec < STARTUP_GRACE_SEC
  const chainCritical = !startupGrace && input.chainHealth === 'critical'
  if (chainCritical) {
    const label = input.chainLabel?.trim()
    reasons.push(label || 'Перенос постов не работает')
  }

  const telegramProbed = input.telegramCheckedAtMs > 0 && input.telegramCheckedAtMs <= input.nowMs
  if (telegramProbed && input.telegramHasToken && !input.telegramApiOk) {
    reasons.push('Telegram Bot API недоступен — перенос и миниприложение Telegram могут не работать')
  }

  return {
    ok: reasons.length === 0,
    reasons,
    chainCritical,
  }
}
