import type { DoneWorkout, MetricExercise } from './metrics'
import type { Muscle } from './types'

export interface PlannedSets {
  routineExerciseId: string
  exerciseId: string
  sets: number
}

export interface ExerciseShare {
  exerciseId: string
  name: string
  sets: number
}

export interface MuscleProgress {
  muscle: Muscle
  done: number
  /** 0 si no hay plan, o si la rutina no lo trabaja. */
  planned: number
  /** Qué ejercicios sumaron y cuáles faltan, del que más aporta al que menos. */
  doneBy: ExerciseShare[]
  missing: ExerciseShare[]
}

/**
 * RN-07: cada serie suma 1 al músculo principal y 0,5 a los secundarios.
 * Lo que falta sale del lugar en la rutina y no del ejercicio: si se reemplazó
 * por otro, ese lugar ya está hecho.
 */
export function muscleProgress(exercises: MetricExercise[], workouts: DoneWorkout[], plan: PlannedSets[]): MuscleProgress[] {
  const catalog = new Map(exercises.map((e) => [e.id, e]))
  const muscles = new Map<Muscle, MuscleProgress>()

  function add(exerciseId: string, sets: number, apply: (progress: MuscleProgress, share: ExerciseShare) => void) {
    const exercise = catalog.get(exerciseId)
    if (!exercise || sets <= 0) return
    for (const muscle of new Set([exercise.primaryMuscle, ...exercise.secondaryMuscles])) {
      const progress = muscles.get(muscle) ?? { muscle, done: 0, planned: 0, doneBy: [], missing: [] }
      muscles.set(muscle, progress)
      apply(progress, { exerciseId, name: exercise.name, sets: muscle === exercise.primaryMuscle ? sets : sets / 2 })
    }
  }

  const doneByPlace = new Map<string, number>()
  for (const { exerciseId, routineExerciseId, sets } of workouts.flatMap((w) => w.exercises)) {
    const working = sets.filter((s) => s.type === 'working' && s.weightKg !== null && s.reps !== null && s.reps > 0).length
    if (routineExerciseId !== null) doneByPlace.set(routineExerciseId, (doneByPlace.get(routineExerciseId) ?? 0) + working)
    add(exerciseId, working, (progress, share) => {
      progress.done += share.sets
      merge(progress.doneBy, share)
    })
  }
  for (const { routineExerciseId, exerciseId, sets } of plan) {
    add(exerciseId, sets, (progress, share) => { progress.planned += share.sets })
    add(exerciseId, sets - (doneByPlace.get(routineExerciseId) ?? 0), (progress, share) => merge(progress.missing, share))
  }
  for (const { doneBy, missing } of muscles.values()) for (const list of [doneBy, missing]) list.sort((a, b) => b.sets - a.sets)
  return [...muscles.values()]
}

/** Series semanales de cada músculo si se cumple el plan, de más a menos. */
export function plannedSets(exercises: MetricExercise[], plan: PlannedSets[]): { muscle: Muscle; sets: number }[] {
  return muscleProgress(exercises, [], plan).map(({ muscle, planned }) => ({ muscle, sets: planned })).sort((a, b) => b.sets - a.sets)
}

/** El mismo ejercicio en dos días es un solo renglón. */
function merge(list: ExerciseShare[], share: ExerciseShare) {
  const own = list.find((s) => s.exerciseId === share.exerciseId)
  if (own) own.sets += share.sets
  else list.push(share)
}
