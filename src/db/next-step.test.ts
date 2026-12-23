import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { getNextStep } from './next-step'
import { toggleSuperset } from './routines'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getActiveRoutine, changeSets, setCompleted } from './workouts'

const monday = new Date(2026, 11, 21, 18)
const at = (minutes: number) => new Date(monday.getTime() + minutes * 60_000)
let db: GymmyDb
let ids: string[]
let names: string[]

/** Confirma las primeras `count` series de un ejercicio. */
async function doSets(id: string, count: number, minute: number) {
  await changeSets(db, id, (sets) => sets.map((s) => ({ ...s, weightKg: 50, reps: 10 })), at(minute))
  for (let i = 0; i < count; i++) await setCompleted(db, id, i, true, at(minute + i))
}

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
  const day = (await getActiveRoutine(db))!.days[0]!
  ids = day.exercises.map((e) => e.id)
  names = (await db.exercises.bulkGet(day.exercises.map((e) => e.exerciseId))).map((e) => e!.name)
})

it('indica la serie que sigue en el mismo ejercicio', async () => {
  await doSets(ids[0]!, 1, 0)
  expect(await getNextStep(db, at(1))).toBe('la serie 2')
})

it('al completar el ejercicio, indica el siguiente', async () => {
  await doSets(ids[0]!, 3, 0)
  expect(await getNextStep(db, at(5))).toBe(names[1])
})

it('sigue al último en el que se marcó una serie, no al primero de la lista', async () => {
  await doSets(ids[0]!, 1, 0)
  await doSets(ids[2]!, 2, 10)
  expect(await getNextStep(db, at(15))).toBe('la serie 3')
})

it('en una superserie, indica a quién le toca', async () => {
  await toggleSuperset(db, ids[0]!)
  await doSets(ids[0]!, 1, 0)
  expect(await getNextStep(db, at(1))).toBe(names[1])
  await doSets(ids[1]!, 1, 2)
  expect(await getNextStep(db, at(3))).toBe(names[0])
})

it('si no falta nada, no indica nada', async () => {
  for (const [i, id] of ids.entries()) await doSets(id, 5, i * 10)
  expect(await getNextStep(db, at(100))).toBeNull()
})
