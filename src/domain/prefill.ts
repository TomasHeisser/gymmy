import { planWarmups } from './set-edits'
import type { Equipment, PastExercise, Prescription, SetValues, WarmupSets } from './types'

export type PrefillSource = 'same_day' | 'other_day' | 'initial' | 'empty'

export interface Prefill {
  source: PrefillSource
  /** Series listas para mostrar. */
  sets: SetValues[]
  /** Lo que se hizo la última vez; vacío si no hay historial. */
  previous: SetValues[]
  /** Peso usado en otro gimnasio. Solo orienta, nunca se carga. */
  otherGymWeightKg: number | null
}

export interface PrefillInput extends Prescription {
  routineExerciseId: string
  exerciseId: string
  equipment: Equipment
  gymId: string
  initialWeightKg: number | null
  weightStepKg: number
  warmupSets?: WarmupSets | null
  history: PastExercise[]
}

/** RN-02: dos máquinas parecidas no pesan lo mismo; una mancuerna de 20, sí. */
export function isGymSpecific(equipment: Equipment): boolean {
  return equipment === 'machine' || equipment === 'smith' || equipment === 'cable'
}

/** RN-01: con qué valores arranca cada serie. */
export function prefill(input: PrefillInput): Prefill {
  const filled = fillWorking(input)
  return { ...filled, sets: planWarmups(filled.sets, input.warmupSets ?? 0, input.weightStepKg) }
}

/** Efectivas y drops. */
function fillWorking(input: PrefillInput): Prefill {
  const candidates = input.history
    .filter((p) => p.exerciseId === input.exerciseId && p.isNormal && hasWorkingSet(p))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  const usable = isGymSpecific(input.equipment)
    ? candidates.filter((p) => p.gymId === input.gymId)
    : candidates

  const sameDay = usable.find((p) => p.routineExerciseId === input.routineExerciseId)
  const last = sameDay ?? usable[0]

  if (last) {
    return {
      source: sameDay ? 'same_day' : 'other_day',
      sets: fitToPlan(last.sets, input.sets),
      previous: last.sets,
      otherGymWeightKg: null,
    }
  }

  const otherGym = candidates[0]?.sets.find((s) => s.type === 'working')
  const hasInitial = input.initialWeightKg !== null
  return {
    source: hasInitial ? 'initial' : 'empty',
    sets: Array.from({ length: input.sets }, (_, i) => ({
      type: 'working' as const,
      // Sin lastre es lo habitual en dominadas y fondos.
      weightKg: input.initialWeightKg ?? (input.equipment === 'bodyweight' ? 0 : null),
      reps: input.repsBySet?.[i] ?? input.repsMax,
    })),
    previous: [],
    otherGymWeightKg: otherGym?.weightKg ?? null,
  }
}

function hasWorkingSet(past: PastExercise): boolean {
  return past.sets.some((s) => s.type === 'working')
}

/**
 * Ajusta las series de la última vez a la cantidad planeada: recorta las que
 * sobran y completa las que faltan repitiendo la última efectiva.
 */
function fitToPlan(sets: SetValues[], planned: number): SetValues[] {
  const result: SetValues[] = []
  let working = 0
  // Sin el fallo: es lo que pasó aquel día, no una propuesta.
  for (const { type, weightKg, reps } of sets) {
    if (type === 'working') working++
    if (working > planned) break
    result.push({ type, weightKg, reps })
  }
  working = Math.min(working, planned)
  const lastWorking = result.findLast((s) => s.type === 'working')
  while (lastWorking && working < planned) {
    result.push({ ...lastWorking })
    working++
  }
  return result
}
