import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { isFirstRun } from './first-run'
import { addDay, createRoutine } from './routines'
import { GymmyDb } from './schema'
import { addNewExercises, seedIfEmpty } from './seed'
import { changeSets } from './workouts'

const now = new Date(2026, 11, 21, 18)
const later = new Date(2026, 11, 22, 18)
let db: GymmyDb

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, now)
})

it('recién instalada, aunque una versión nueva haya sumado ejercicios', async () => {
  await db.exercises.delete('seed-ex-pullUp')
  await addNewExercises(db, later)
  expect(await isFirstRun(db)).toBe(true)
})

it('no vuelve a aparecer a quien ya la usa', async () => {
  await changeSets(db, 'seed-day-1-hack', (sets) => sets.map((s) => ({ ...s, weightKg: 100, reps: 10 })), later)
  expect(await isFirstRun(db)).toBe(false)
})

it.each([
  ['creó una rutina', () => createRoutine(db, 'Mía', later)],
  ['editó la de ejemplo', () => db.routineDays.update('seed-day-1', { name: 'Pierna A', updatedAt: later.toISOString() })],
  ['importó pesos', () => db.routineExercises.update('seed-day-1-hack', { initialWeightKg: 110, updatedAt: later.toISOString() })],
])('tampoco a quien %s', async (_, use) => {
  await use()
  expect(await isFirstRun(db)).toBe(false)
})

it('un día nuevo también cuenta como edición', async () => {
  await addDay(db, 'seed-routine', 'Extra', later)
  expect(await isFirstRun(db)).toBe(false)
})
