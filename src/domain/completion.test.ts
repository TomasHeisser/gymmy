import { expect, it } from 'vitest'
import { findGaps } from './completion'
import type { SetType } from './types'

const plan = [
  { dayId: 'upper', exercises: ['a', 'b', 'c'].map((routineExerciseId) => ({ routineExerciseId })) },
  { dayId: 'leg', exercises: [{ routineExerciseId: 'd' }] },
]
const weeks = [{ weekStart: '2026-12-21', plan }]
const workout = (id: string, routineDayId: string, exercises: Record<string, SetType[]>, weekStart = '2026-12-21') => ({
  id, routineDayId, weekStart,
  exercises: Object.entries(exercises).map(([routineExerciseId, types]) => ({ routineExerciseId, sets: types.map((type) => ({ type })) })),
})

it('dice cuántos ejercicios del día se hicieron y cuántos se recuperaron en otro', () => {
  const gaps = findGaps([
    workout('martes', 'upper', { a: ['working'] }),
    workout('jueves', 'leg', { d: ['working'], b: ['working'] }),
  ], weeks)
  expect([...gaps]).toEqual([['martes', { done: 1, total: 3, elsewhere: 1 }]])
})

it('una aproximación sola no cuenta como ejercicio hecho', () => {
  expect(findGaps([workout('x', 'upper', { a: ['working'], b: ['working'], c: ['warmup'] })], weeks).get('x')).toMatchObject({ done: 2 })
})

it('no cuenta lo recuperado en otra semana, y sin plan guardado no dice nada', () => {
  const gaps = findGaps([
    workout('x', 'upper', { a: ['working'], b: ['working'] }),
    workout('y', 'upper', { c: ['working'] }, '2026-12-28'),
  ], weeks)
  expect([...gaps]).toEqual([['x', { done: 2, total: 3, elsewhere: 0 }]])
})
