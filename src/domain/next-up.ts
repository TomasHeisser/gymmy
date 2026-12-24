interface Progress {
  id: string
  sets: number
  /** Series efectivas hechas en el entrenamiento abierto. */
  done: number
  /** Fecha, si ya se hizo esta semana en otro entrenamiento. */
  doneOn: string | null
  supersetId: string | null
}

export const isDone = (e: Progress) => e.done >= e.sets
/** Hecho ahora o en otro entrenamiento de la semana. */
export const isCovered = (e: Progress) => isDone(e) || (e.done === 0 && e.doneOn !== null)

/** Lo que falta para completar la lista, separando lo que quedó por la mitad. */
export function countMissing(exercises: Progress[]): { started: number; untouched: number } {
  const missing = exercises.filter((e) => !isCovered(e))
  const started = missing.filter((e) => e.done > 0).length
  return { started, untouched: missing.length - started }
}

/**
 * El ejercicio que toca: el que quedó empezado o, si no hay, el primero sin
 * hacer. En una superserie, el que lleva menos series. `null` si no falta ninguno.
 */
export function findNextUp(exercises: Progress[]): string | null {
  const pending = exercises.filter((e) => !isCovered(e))
  const started = pending.find((e) => e.done > 0)
  if (!started) return pending[0]?.id ?? null
  if (started.supersetId === null) return started.id
  const block = pending.filter((e) => e.supersetId === started.supersetId)
  return block.reduce((a, b) => (b.done < a.done ? b : a)).id
}
