import type { PlanDay } from './metrics'
import type { SetValues } from './types'

interface Workout {
  id: string
  weekStart: string
  routineDayId: string
  exercises: { routineExerciseId: string | null; sets: Pick<SetValues, 'type'>[] }[]
}

export interface Gap {
  /** Ejercicios del día hechos en este entrenamiento. */
  done: number
  total: number
  /** Los que faltaron acá y se hicieron en otro de la misma semana. */
  elsewhere: number
}

/** RN-09: un ejercicio cuenta como hecho con al menos una serie efectiva. */
export const doneExercises = (workouts: Pick<Workout, 'exercises'>[]) =>
  new Set(workouts.flatMap((w) => w.exercises).filter((e) => e.sets.some((s) => s.type === 'working')).map((e) => e.routineExerciseId))

/** Entrenamientos en los que faltó algo de lo planeado para ese día, según el plan que regía en su semana. */
export function findGaps(workouts: Workout[], weeks: { weekStart: string; plan: PlanDay[] }[]): Map<string, Gap> {
  const plans = new Map(weeks.map((w) => [w.weekStart, w.plan]))
  const doneByWeek = new Map([...Map.groupBy(workouts, (w) => w.weekStart)].map(([week, all]) => [week, doneExercises(all)]))
  const gaps = new Map<string, Gap>()
  for (const workout of workouts) {
    const planned = plans.get(workout.weekStart)?.find((d) => d.dayId === workout.routineDayId)?.exercises ?? []
    const own = doneExercises([workout])
    const missing = planned.filter((e) => !own.has(e.routineExerciseId))
    if (missing.length === 0) continue
    const inWeek = doneByWeek.get(workout.weekStart)
    gaps.set(workout.id, {
      done: planned.length - missing.length,
      total: planned.length,
      elsewhere: missing.filter((e) => inWeek?.has(e.routineExerciseId)).length,
    })
  }
  return gaps
}
