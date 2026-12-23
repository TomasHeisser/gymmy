import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { discardWorkout, getToday, pickDay, trainAgain } from './today'
import { changeSets, finishSession, getOpenSession, setDeload } from './workouts'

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
  const today = await getToday(db, null, after(1))
  expect(today).toMatchObject({ inProgress: true, current: null, review: null, day: { name: 'Lower' } })
  expect(today?.day?.exercises[0]).toMatchObject({ done: 3, sets: 3, doneOn: null })
  expect(today?.days[0]).toMatchObject({ trained: false })
})

describe('elegir otro día con uno en curso', () => {
  beforeEach(() => train('seed-day-1-hack', monday))

  it('no lo cambia solo: informa qué hay en curso', async () => {
    await pickDay(db, 'seed-day-4', after(1))
    expect(await getToday(db, 'seed-day-4', after(1))).toMatchObject({ day: { name: 'Empuje' }, current: { dayName: 'Lower', sets: 3 } })
    expect(await getOpenSession(db)).toMatchObject({ dayName: 'Lower' })
  })

  it('al borrar la prueba no queda nada hecho', async () => {
    await discardWorkout(db, after(1))
    const today = await getToday(db, 'seed-day-4', after(1))
    expect(today).toMatchObject({ inProgress: false, current: null, day: { name: 'Empuje' } })
    expect(today?.days.some((d) => d.trained)).toBe(false)
    expect((await getToday(db, 'seed-day-1', after(1)))?.day?.exercises[0]).toMatchObject({ done: 0, doneOn: null, weightKg: null })
  })
})

describe('un día ya hecho', () => {
  beforeEach(async () => {
    await train('seed-day-1-hack', monday)
    await finishSession(db, after(1))
  })

  it('muestra las series que se hicieron', async () => {
    const today = await getToday(db, 'seed-day-1', after(24))
    expect(today?.review).toMatchObject({ date: '2026-12-21', exercises: [{ name: 'Hack squat', sets: [{ weightKg: 50, reps: 10 }, {}, {}] }] })
    expect(today?.day?.exercises[0]).toMatchObject({ done: 0, doneOn: '2026-12-21' })
  })

  it('se puede mirar durante otro entrenamiento, sin tocarlo', async () => {
    await train('seed-day-2-inclineSmith', after(24))
    await pickDay(db, 'seed-day-1', after(24))
    expect(await getToday(db, 'seed-day-1', after(24))).toMatchObject({ review: { dayName: 'Lower' }, current: { dayName: 'Upper', sets: 3 } })
    expect(await getOpenSession(db)).toMatchObject({ dayName: 'Upper' })
  })

  it('mirarlo no cambia de día un entrenamiento sin series', async () => {
    await changeSets(db, 'seed-day-2-inclineSmith', (sets) => sets, after(24))
    await pickDay(db, 'seed-day-1', after(24))
    expect(await getOpenSession(db)).toMatchObject({ dayName: 'Upper' })
  })

  it('se puede repetir con series nuevas', async () => {
    await trainAgain(db, 'seed-day-1', after(24))
    expect(await getToday(db, 'seed-day-1', after(24))).toMatchObject({ review: null, day: { name: 'Lower', exercises: [{ done: 0, doneOn: '2026-12-21' }, {}, {}, {}, {}, {}, {}] } })
    await train('seed-day-1-hack', after(24))
    expect((await getToday(db, null, after(24)))?.day?.exercises[0]).toMatchObject({ done: 3 })
  })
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
