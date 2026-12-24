import type { Prescription, SetValues } from './types'

/**
 * RN-04: peso sugerido si las dos primeras series efectivas llegaron al máximo
 * del rango con el mismo peso. Con reps por serie, si todas llegaron a la suya:
 * ahí cada serie puede tener otro peso, y el sugerido es el de la primera.
 * `null` si todavía no corresponde subir.
 */
export function suggestWeight(
  previous: SetValues[],
  plan: Prescription,
  stepKg: number,
): number | null {
  const targets = plan.repsBySet
  if (targets) {
    const working = previous.filter((s) => s.type === 'working')
    const base = working[0]?.weightKg
    const reached = targets.every((reps, i) => working[i]?.weightKg != null && (working[i].reps ?? 0) >= reps)
    return base != null && reached ? base + stepKg : null
  }
  const needed = Math.min(2, plan.sets)
  const first = previous.filter((s) => s.type === 'working').slice(0, needed)
  const weight = first[0]?.weightKg
  if (weight == null || first.length < needed) return null

  const reachedTop = first.every((s) => s.weightKg === weight && (s.reps ?? 0) >= plan.repsMax)
  return reachedTop ? weight + stepKg : null
}

interface OpenSet extends SetValues {
  completedAt: string | null
}

/** Peso que falta aceptar hoy. `null` si no hay sugerencia, ya se aplicó o ya se hizo una serie. */
export function pendingRaise(sets: OpenSet[], previous: SetValues[], plan: Prescription, stepKg: number): number | null {
  const working = sets.filter((s) => s.type === 'working')
  if (working.some((s) => s.completedAt !== null)) return null
  const suggestion = suggestWeight(previous, plan, stepKg)
  if (suggestion === null) return null
  // Con un peso por serie, las que van más livianas siempre están por debajo.
  const compared = plan.repsBySet ? working.slice(0, 1) : working
  return compared.some((s) => (s.weightKg ?? 0) < suggestion) ? suggestion : null
}

/** Qué mejoró una serie contra la misma de la última vez. Más peso cuenta aunque haya menos reps. */
export function improvement(before: Omit<SetValues, 'type'> | null | undefined, now: Omit<SetValues, 'type'>): { kg: number } | { reps: number } | null {
  if (before?.weightKg == null || before.reps == null || now.weightKg === null || now.reps === null) return null
  if (now.weightKg > before.weightKg) return { kg: now.weightKg - before.weightKg }
  return now.weightKg === before.weightKg && now.reps > before.reps ? { reps: now.reps - before.reps } : null
}

const UNUSUAL_RATIO = 2.5
const UNUSUAL_KG = 10

/**
 * Peso que parece mal escrito, como 1155 en vez de 115,5: está muy lejos de todos
 * los de la última vez. Devuelve el más cercano, para mostrarlo, o `null` si es normal.
 */
export function unusualFrom(weightKg: number | null, previousKg: (number | null)[]): number | null {
  // Entre ayuda y lastre, o sin peso, no hay una proporción que comparar.
  const comparable = previousKg.filter((kg) => kg !== null && weightKg !== null && kg * weightKg > 0) as number[]
  if (weightKg === null || comparable.length === 0) return null
  const closest = comparable.reduce((a, b) => (Math.abs(b - weightKg) < Math.abs(a - weightKg) ? b : a))
  const ratio = Math.abs(weightKg / closest)
  const isFar = Math.abs(weightKg - closest) >= UNUSUAL_KG && (ratio >= UNUSUAL_RATIO || ratio <= 1 / UNUSUAL_RATIO)
  return isFar ? closest : null
}
