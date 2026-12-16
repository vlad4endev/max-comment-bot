const pending = new Map<string, Promise<unknown>>()

/**
 * Одновременные вызовы с одним ключом делят один промис. Результат не кэшируется:
 * после завершения следующий вызов выполнится заново.
 */
export function dedupeInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const running = pending.get(key)
  if (running) {
    return running as Promise<T>
  }
  const task = (async () => {
    try {
      return await fn()
    } finally {
      pending.delete(key)
    }
  })()
  pending.set(key, task)
  return task
}
