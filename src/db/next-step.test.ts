import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { setCompleted } from './complete-set'
import { getNextStep } from './next-step'
import { toggleSuperset } from './routines'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { addPending } from './week'
import { getActiveRoutine, changeSets, getOpenSession } from './workouts'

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
  expect((await getNextStep(db, at(1)))?.label).toBe('la serie 2')
})

it('al completar el ejercicio, indica el siguiente', async () => {
  await doSets(ids[0]!, 3, 0)
  expect((await getNextStep(db, at(5)))?.label).toBe(names[1])
})

it('sigue al último en el que se marcó una serie, no al primero de la lista', async () => {
  await doSets(ids[0]!, 1, 0)
  await doSets(ids[2]!, 2, 10)
  expect((await getNextStep(db, at(15)))?.label).toBe('la serie 3')
})

it('en una superserie, indica a quién le toca', async () => {
  await toggleSuperset(db, ids[0]!)
  await doSets(ids[0]!, 1, 0)
  expect((await getNextStep(db, at(1)))?.label).toBe(names[1])
  await doSets(ids[1]!, 1, 2)
  expect((await getNextStep(db, at(3)))?.label).toBe(names[0])
})

it('si no falta nada, no indica nada', async () => {
  for (const [i, id] of ids.entries()) await doSets(id, 5, i * 10)
  expect(await getNextStep(db, at(100))).toBeNull()
})

describe('descanso después de la última serie de un ejercicio', () => {
  const isResting = async () => (await getOpenSession(db))?.restEndsAt !== null

  it('descansa si queda uno que se dejó antes, aunque sea la última de la lista', async () => {
    for (const [i, id] of ids.entries()) if (i !== 1) await doSets(id, 5, i * 10)
    expect(await isResting()).toBe(true)
    expect(await getNextStep(db, at(100))).toEqual({ label: names[1], exerciseId: ids[1] })
  })

  it('no descansa si era lo único que faltaba, aunque esté en el medio', async () => {
    for (const [i, id] of ids.entries()) if (i !== 1) await doSets(id, 5, i * 10)
    await doSets(ids[1]!, 2, 100)
    expect(await isResting()).toBe(true)
    await setCompleted(db, ids[1]!, 2, true, at(110))
    expect(await isResting()).toBe(false)
  })

  it('cuenta también lo que se sumó de otro día', async () => {
    const other = (await getActiveRoutine(db))!.days[1]!.exercises[0]!.id
    await doSets(ids[0]!, 1, 0)
    await addPending(db, other, null, at(1))
    for (const [i, id] of ids.entries()) await doSets(id, 5, 10 + i * 10)
    expect(await isResting()).toBe(true)
    expect((await getNextStep(db, at(100)))?.exerciseId).toBe(other)
  })
})
