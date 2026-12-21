const LIMIT_MS = 3 * 60 * 60 * 1000

export type AutoClose = { action: 'keep' } | { action: 'discard' } | { action: 'finish'; at: string }

/** RN-10: qué hacer con un entrenamiento que quedó abierto. */
export function autoClose(startedAt: string, completedAt: string[], now: Date): AutoClose {
  const last = completedAt.toSorted().at(-1)
  if (now.getTime() - Date.parse(last ?? startedAt) < LIMIT_MS) return { action: 'keep' }
  return last ? { action: 'finish', at: last } : { action: 'discard' }
}
