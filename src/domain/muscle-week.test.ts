import { expect, it } from 'vitest'
import type { DoneWorkout, MetricExercise } from './metrics'
import { muscleProgress, plannedSets } from './muscle-week'
import type { SetValues } from './types'

const exercise = (id: string, primaryMuscle: MetricExercise['primaryMuscle'], secondaryMuscles: MetricExercise['secondaryMuscles'] = []) =>
  ({ id, name: id, primaryMuscle, secondaryMuscles }) as MetricExercise
const catalog = [exercise('press', 'chest', ['triceps']), exercise('aperturas', 'chest'), exercise('fondos', 'triceps', ['chest'])]
const plan = [{ routineExerciseId: 'a', exerciseId: 'press', sets: 4 }, { routineExerciseId: 'b', exerciseId: 'aperturas', sets: 3 }]

const series = (n: number, type: SetValues['type'] = 'working'): SetValues[] => Array.from({ length: n }, () => ({ type, weightKg: 40, reps: 10 }))
const workout = (...exercises: DoneWorkout['exercises']) => ({ exercises }) as DoneWorkout
const of = (muscle: string, workouts: DoneWorkout[], planned = plan) => muscleProgress(catalog, workouts, planned).find((m) => m.muscle === muscle)

it('compara lo hecho con lo planeado y dice qué falta', () => {
  const done = [workout({ exerciseId: 'press', routineExerciseId: 'a', sets: series(3) })]
  expect(of('chest', done)).toEqual({
    muscle: 'chest', done: 3, planned: 7, doneBy: [{ exerciseId: 'press', name: 'press', sets: 3 }],
    missing: [{ exerciseId: 'aperturas', name: 'aperturas', sets: 3 }, { exerciseId: 'press', name: 'press', sets: 1 }],
  })
  expect(of('triceps', done)).toMatchObject({ done: 1.5, planned: 2 })
})

it('un reemplazo completa el lugar, pero suma a los músculos del que se hizo', () => {
  const done = [workout({ exerciseId: 'fondos', routineExerciseId: 'b', sets: series(3) })]
  expect(of('chest', done)).toMatchObject({ done: 1.5, missing: [{ exerciseId: 'press', sets: 4 }] })
  expect(of('triceps', done)).toMatchObject({ done: 3, planned: 2 })
})

it('las series de más no dejan nada pendiente, y ni drops ni aproximaciones cuentan', () => {
  const sets = [...series(5), ...series(2, 'drop'), ...series(1, 'warmup')]
  expect(of('chest', [workout({ exerciseId: 'press', routineExerciseId: 'a', sets })])).toMatchObject({ done: 5, missing: [{ exerciseId: 'aperturas' }] })
})

it('sin plan muestra solo lo hecho', () => {
  expect(of('chest', [workout({ exerciseId: 'press', routineExerciseId: null, sets: series(2) })], [])).toMatchObject({ done: 2, planned: 0, missing: [] })
})

it('suma las series por semana de la rutina, de más a menos', () => {
  expect(plannedSets(catalog, plan)).toEqual([{ muscle: 'chest', sets: 7 }, { muscle: 'triceps', sets: 2 }])
  expect(plannedSets(catalog, [])).toEqual([])
})
