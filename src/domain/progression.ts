import type { SetValues } from './types'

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
