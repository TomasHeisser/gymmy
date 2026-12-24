import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, it } from 'vitest'
import { setCompleted } from './complete-set'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { changeSets, getExercise, getOpenSession } from './workouts'

const HACK = 'seed-day-1-hack'
const start = new Date(2026, 11, 21, 18)
const later = (minutes: number) => new Date(start.getTime() + minutes * 60_000)

it('corregir una serie anterior no toca las demás ni reinicia el descanso', async () => {
  const db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, start)
  await changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg: 100, reps: 10 })), start)
  await setCompleted(db, HACK, 0, true, start)
  await setCompleted(db, HACK, 1, true, later(4))
  const rest = (await getOpenSession(db))?.restEndsAt

  await setCompleted(db, HACK, 0, false, later(5))
  await changeSets(db, HACK, (sets) => sets.map((s, i) => (i === 0 ? { ...s, reps: 8 } : s)), later(5))
  await setCompleted(db, HACK, 0, true, later(5))

  expect((await getOpenSession(db))?.restEndsAt).toBe(rest)
  expect((await getExercise(db, HACK))?.sets.map((s) => [s.reps, s.completedAt !== null])).toEqual([[8, true], [10, true], [10, false]])

  await setCompleted(db, HACK, 2, true, later(8))
  expect((await getOpenSession(db))?.restEndsAt).toBe(later(11).toISOString())
})

it('al actualizar, los descansos de 2:00 pasan a 2:30 y los demás no cambian', async () => {
  const name = `test-${crypto.randomUUID()}`
  const old = new Dexie(name)
  old.version(2).stores({ exercises: 'id', routineExercises: 'id, routineDayId' })
  const updatedAt = '2026-12-21T12:00:00.000Z'
  await old.table('exercises').bulkAdd([
    { id: 'small', defaultRestSeconds: 120, updatedAt }, { id: 'big', defaultRestSeconds: 180, updatedAt },
  ])
  old.close()

  const db = new GymmyDb(name)
  expect(await db.exercises.get('small')).toMatchObject({ defaultRestSeconds: 150, updatedAt: '2026-12-21T12:00:00.001Z' })
  expect(await db.exercises.get('big')).toMatchObject({ defaultRestSeconds: 180, updatedAt })
})
