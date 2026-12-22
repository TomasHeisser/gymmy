import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getToday } from './today'
import { changeSets, finishSession, setDeload } from './workouts'

const monday = new Date(2026, 11, 21, 18)
const after = (hours: number) => new Date(monday.getTime() + hours * 3_600_000)
let db: GymmyDb

const train = (id: string, at: Date) =>
  changeSets(db, id, (sets) => sets.map((s) => ({ ...s, weightKg: 50, reps: 10, completedAt: at.toISOString() })), at)

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
})

it('arranca en Lower y permite elegir otro día', async () => {
  expect((await getToday(db, null, monday))?.day?.name).toBe('Lower')
  expect((await getToday(db, 'seed-day-4', monday))?.day?.name).toBe('Empuje')
})

it('con un entrenamiento en curso se queda en ese día', async () => {
  await train('seed-day-1-hack', monday)
  const today = await getToday(db, 'seed-day-4', after(1))
  expect(today).toMatchObject({ inProgress: true, day: { name: 'Lower' } })
  expect(today?.day?.exercises[0]).toMatchObject({ done: 3, sets: 3 })
})

it('al finalizar ofrece el siguiente e informa la duración', async () => {
  await train('seed-day-1-hack', monday)
  await finishSession(db, after(1))
  expect(await getToday(db, null, after(1))).toMatchObject({
    inProgress: false, day: { name: 'Upper' }, finishedToday: { dayName: 'Lower', minutes: 60 },
  })
})

it('el lunes siguiente vuelve a empezar', async () => {
  await train('seed-day-1-hack', monday)
  await finishSession(db, after(1))
  const next = await getToday(db, null, after(7 * 24))
  expect(next).toMatchObject({ day: { name: 'Lower' }, finishedToday: null })
  expect(next?.day?.exercises[0]?.done).toBe(0)
})

it('muestra el peso de la última vez y cuándo toca subir', async () => {
  const first = async (at: Date) => (await getToday(db, 'seed-day-1', at))?.day?.exercises[0]
  expect(await first(monday)).toMatchObject({ weightKg: null, raiseTo: null })
  await train('seed-day-1-hack', monday)
  await finishSession(db, after(1))
  expect(await first(after(7 * 24))).toMatchObject({ weightKg: 50, raiseTo: 52.5 })
  await setDeload(db, true, after(7 * 24))
  expect(await first(after(7 * 24))).toMatchObject({ weightKg: 50, raiseTo: null })
})
