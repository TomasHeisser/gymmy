import type { Prescription, SetValues } from './types'

/**
 * RN-04: peso sugerido si las dos primeras series efectivas llegaron al máximo
 * del rango con el mismo peso. `null` si todavía no corresponde subir.
 */
export function suggestWeight(
  previous: SetValues[],
  plan: Prescription,
  stepKg: number,
): number | null {
  const needed = Math.min(2, plan.sets)
  const first = previous.filter((s) => s.type === 'working').slice(0, needed)
  const weight = first[0]?.weightKg
  if (weight == null || first.length < needed) return null

  const reachedTop = first.every((s) => s.weightKg === weight && (s.reps ?? 0) >= plan.repsMax)
  return reachedTop ? weight + stepKg : null
}
