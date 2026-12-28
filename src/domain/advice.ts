import type { Equipment, Prescription, SetValues } from './types'

/** Qué conviene hacer con el peso. `weightKg` es el propuesto para la primera serie. */
export type Advice =
  /** Dos veces seguidas en el tope, o una con reps de sobra. */
  | { kind: 'raise'; reason: 'twice' | 'spare'; weightKg: number }
  /** Llegó una sola vez: pudo ser un buen día. */
  | { kind: 'confirm'; weightKg: number }
  /** El escalón es grande para ese peso: primero, llegar a `reps`. */
  | { kind: 'moreReps'; weightKg: number; reps: number }
  /** Subió y no llega al mínimo: volver a `sets`, lo último que hizo con menos peso. */
  | { kind: 'lower'; weightKg: number; sets: SetValues[] }

interface Load {
  weightStepKg: number
  equipment: Equipment
}

/** Reps por encima del tope que alcanzan para subir sin confirmarlo. */
const SPARE_REPS = 2
/** Hasta esta parte del peso, un escalón se absorbe dentro del rango. */
const BIG_JUMP = 0.1

const working = (sets: SetValues[] | undefined) => sets?.filter((s) => s.type === 'working') ?? []

/**
 * RN-04, con los entrenamientos normales de ese ejercicio, del más nuevo al más viejo.
 * `null` si toca seguir igual. Solo propone: el peso cambia si la persona lo acepta.
 */
export function advise(recent: SetValues[][], plan: Prescription, { weightStepKg: step, equipment }: Load): Advice | null {
  const last = working(recent[0])
  const base = last[0]?.weightKg
  if (base == null) return null
  const weightKg = base + step

  if (hasReached(last, plan)) {
    // Con peso corporal el escalón se suma al cuerpo, y con un objetivo por serie no hay rango donde absorberlo.
    const reps = equipment === 'bodyweight' || plan.repsBySet ? 0 : repsBeforeRaising(base, weightKg, plan.repsMin)
    if (step / base > BIG_JUMP && reps > plan.repsMax) {
      return hasReached(last, { ...plan, repsMax: reps }) ? { kind: 'raise', reason: 'spare', weightKg } : { kind: 'moreReps', weightKg, reps }
    }
    if (hasReached(last, plan, SPARE_REPS)) return { kind: 'raise', reason: 'spare', weightKg }
    const before = working(recent[1])
    return before[0]?.weightKg === base && hasReached(before, plan) ? { kind: 'raise', reason: 'twice', weightKg } : { kind: 'confirm', weightKg }
  }

  const isShort = (sets: SetValues[]) => sets[0]?.weightKg === base && (sets[0].reps ?? 0) < plan.repsMin
  if (!isShort(last) || !isShort(working(recent[1]))) return null
  const change = recent.map(working).find((sets) => sets[0]?.weightKg != null && sets[0].weightKg !== base)
  return change && change[0]!.weightKg! < base ? { kind: 'lower', weightKg: change[0]!.weightKg!, sets: change } : null
}

/**
 * Las dos primeras efectivas en el tope con el mismo peso. Con un objetivo por
 * serie, todas en el suyo: ahí cada una puede tener otro peso.
 */
function hasReached(sets: SetValues[], plan: Prescription, spare = 0): boolean {
  const targets = plan.repsBySet
  if (targets) return targets.every((reps, i) => sets[i]?.weightKg != null && (sets[i].reps ?? 0) >= reps + spare)
  const needed = Math.min(2, plan.sets)
  const first = sets.slice(0, needed)
  return first.length === needed && first.every((s) => s.weightKg === first[0]?.weightKg && (s.reps ?? 0) >= plan.repsMax + spare)
}

/** Con cuántas reps el esfuerzo iguala a hacer el mínimo con el peso nuevo, según la fórmula del 1RM estimado (Epley). */
const repsBeforeRaising = (fromKg: number, toKg: number, repsMin: number) => Math.ceil(30 * ((toKg / fromKg) * (1 + repsMin / 30) - 1) - 1e-9)

interface OpenSet extends SetValues {
  completedAt: string | null
}

/** Si lo propuesto ya está cargado en las series de hoy. */
export function isApplied(advice: Advice, sets: OpenSet[]): boolean {
  const kg = working(sets)[0]?.weightKg ?? 0
  return advice.kind === 'lower' ? kg <= advice.weightKg : kg >= advice.weightKg
}

export const isStarted = (sets: OpenSet[]) => sets.some((s) => s.type === 'working' && s.completedAt !== null)
