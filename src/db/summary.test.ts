import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getSummary } from './summary'
import { changeSets, finishSession, setBadDay } from './workouts'

const HACK = 'seed-day-1-hack'
const monday = new Date(2026, 11, 21, 18)
const after = (days: number, hours = 0) => new Date(monday.getTime() + (days * 24 + hours) * 3_600_000)
let db: GymmyDb

/** Hace un Hack de tres series y termina a la hora. */
async function train(weightKg: number, reps: number[], start: Date, isBadDay = false) {
  await changeSets(db, HACK, () => reps.map((r) => ({ id: null, type: 'working', weightKg, reps: r, completedAt: start.toISOString() })), start)
  if (isBadDay) await setBadDay(db, true, start)
  const end = new Date(start.getTime() + 3_600_000)
  const id = await finishSession(db, end)
  return (await getSummary(db, id!, end))!
}

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
})

it('la primera vez informa los totales, sin mejoras ni subidas', async () => {
  expect(await train(100, [10, 10, 8], monday)).toMatchObject({
    dayName: 'Lower', minutes: 60, sets: 3, volumeKg: 2800, isNormal: true, improvements: [],
    raises: [], week: { done: 1, planned: 5 }, streakDays: 1,
  })
})

it('al repetir el tope dice en qué se sube la próxima, también si después se siguió entrenando', async () => {
  await train(100, [10, 10, 8], monday)
  expect((await train(100, [10, 10, 9], after(7))).raises).toEqual([{ name: 'Hack squat', weightKg: 102.5 }])
  const past = (await db.sessions.toArray()).find((s) => s.date === '2026-12-28')!
  await train(102.5, [6, 6, 6], after(14))
  expect((await getSummary(db, past.id, after(14)))?.raises).toHaveLength(1)
})

it('compara con el entrenamiento anterior y distingue un récord', async () => {
  await train(100, [10, 10, 8], monday)
  // Más peso con menos reps es una mejora, pero no un récord de 1RM estimado.
  expect((await train(102.5, [6, 6, 6], after(7))).improvements).toEqual([
    { name: 'Hack squat', before: { weightKg: 100, reps: 10 }, now: { weightKg: 102.5, reps: 6 }, isRecord: false },
  ])
  expect((await train(102.5, [10, 8, 7], after(14))).improvements[0]).toMatchObject({ isRecord: true })
})

it('un día malo no muestra mejoras ni sugerencias', async () => {
  await train(100, [10, 10, 10], monday)
  expect(await train(100, [12, 12, 12], after(7), true)).toMatchObject({ isNormal: false, improvements: [], raises: [] })
})

it('sin series hechas no hay entrenamiento que resumir', async () => {
  await changeSets(db, HACK, (s) => s, monday)
  expect(await finishSession(db, after(0, 1))).toBeNull()
})
