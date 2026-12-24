import type { SetValues } from './types'

/** RF-25: cuánto menos peso se propone en la semana de descarga. Las series y las reps no cambian. */
export const DELOAD_PERCENT = 10

interface EditableSet extends SetValues {
  completedAt: string | null
}

/**
 * Redondea al escalón más cercano; en un empate, al más liviano. Si quedaría en 0, no lo cambia.
 * Con ayuda (peso negativo), más liviano es más ayuda.
 */
export function deloadWeight(weightKg: number, stepKg: number): number {
  const target = weightKg - (Math.abs(weightKg) * DELOAD_PERCENT) / 100
  const rounded = Math.ceil(target / stepKg - 0.5) * stepKg
  return rounded > 0 || weightKg < 0 ? Math.min(weightKg, rounded) : weightKg
}

/**
 * Baja las series sin confirmar a partir del peso de referencia (el prellenado)
 * y no del que está en pantalla: aceptar dos veces no descuenta dos veces.
 */
export function applyDeload<T extends EditableSet>(sets: T[], reference: SetValues[], stepKg: number): T[] {
  return sets.map((set, i) => {
    if (set.type === 'warmup' || set.completedAt !== null || set.weightKg === null) return set
    const sameType = reference.filter((r) => r.type === set.type)
    const nth = sets.slice(0, i).filter((s) => s.type === set.type).length
    const base = (sameType[nth] ?? sameType.at(-1))?.weightKg
    if (base == null) return set
    return { ...set, weightKg: Math.min(set.weightKg, deloadWeight(base, stepKg)) }
  })
}

/** Peso de la primera serie que bajaría. `null` si no hay nada para proponer. */
export function suggestDeload(sets: EditableSet[], reference: SetValues[], stepKg: number): number | null {
  const reduced = applyDeload(sets, reference, stepKg)
  return reduced.find((s, i) => s.type === 'working' && s.weightKg !== sets[i]?.weightKg)?.weightKg ?? null
}
