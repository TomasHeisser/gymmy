export interface Rest {
  secondsLeft: number
  /** De 0 a 1. */
  progress: number
}

const HIDE_AFTER_MS = 10 * 60 * 1000

/**
 * Estado del descanso a partir de la hora de fin. iOS pausa la app en segundo
 * plano, así que contar segundos daría mal al volver; restar horas, no.
 */
export function restAt(startedAt: string | null, endsAt: string | null, now: number): Rest | null {
  if (!startedAt || !endsAt) return null
  const start = Date.parse(startedAt)
  const end = Date.parse(endsAt)
  if (now > end + HIDE_AFTER_MS) return null
  return {
    secondsLeft: Math.max(0, Math.ceil((end - now) / 1000)),
    progress: Math.min(1, Math.max(0, (now - start) / (end - start))),
  }
}
