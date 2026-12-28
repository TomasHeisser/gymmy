import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { addPending } from './week'
import { discardWorkout, getToday, pickDay, trainAgain } from './today'
import { changeSets, finishSession, getOpenSession, getWeekKind, setBadDay, setDeload, setWeekKind } from './workouts'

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
  expect((await getToday(db, 'seed-day-4', monday))?.day?.name).toBe('Push')
})

it('con un entrenamiento en curso se queda en ese día', async () => {
  await train('seed-day-1-hack', monday)
  const today = await getToday(db, null, after(1))
  expect(today).toMatchObject({ inProgress: true, current: null, review: null, day: { name: 'Lower' } })
  expect(today?.day?.exercises[0]).toMatchObject({ done: 3, sets: 3, doneOn: null })
  expect(today?.days[0]).toMatchObject({ progress: null })
})

describe('elegir otro día con uno en curso', () => {
  beforeEach(() => train('seed-day-1-hack', monday))

  it('no lo cambia solo: informa qué hay en curso', async () => {
    await pickDay(db, 'seed-day-4', after(1))
    expect(await getToday(db, 'seed-day-4', after(1))).toMatchObject({ day: { name: 'Push' }, current: { dayName: 'Lower', sets: 3 } })
    expect(await getOpenSession(db)).toMatchObject({ dayName: 'Lower' })
  })

  it('al borrar la prueba no queda nada hecho', async () => {
    await discardWorkout(db, after(1))
    const today = await getToday(db, 'seed-day-4', after(1))
    expect(today).toMatchObject({ inProgress: false, current: null, day: { name: 'Push' } })
    expect(today?.days.every((d) => d.progress === null)).toBe(true)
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

it('un día incompleto se completa con lo que se recupera en otros', async () => {
  const ids = (await getToday(db, 'seed-day-1', monday))!.day!.exercises.map((e) => e.id)
  const lower = async (at: Date) => await getToday(db, 'seed-day-1', at)
  for (const id of ids.slice(2)) await train(id, monday)
  await finishSession(db, after(1))
  expect((await lower(after(1)))?.days[0]?.progress).toEqual({ done: 5, total: 7 })

  // Martes: Upper, y se recupera uno. Ya cuenta con el entrenamiento en curso.
  await train('seed-day-2-inclineSmith', after(24))
  await addPending(db, ids[0]!, null, after(24))
  await train(ids[0]!, after(24))
  expect(await lower(after(24))).toMatchObject({ days: [{ progress: { done: 6 } }, { progress: null }, {}, {}, {}], reviewRest: [{ date: '2026-12-22' }] })
  await finishSession(db, after(25))

  // Miércoles: se vuelve a Lower solo por lo que falta.
  await trainAgain(db, 'seed-day-1', after(48))
  await train(ids[1]!, after(48))
  await finishSession(db, after(49))
  const today = await lower(after(49))
  expect(today?.days[0]?.progress).toEqual({ done: 7, total: 7 })
  expect(today?.review?.date).toBe('2026-12-23')
  expect(today?.reviewRest.map((e) => e.date)).toEqual(['2026-12-22', ...Array<string>(5).fill('2026-12-21')])
  expect((await lower(after(7 * 24)))?.days[0]?.progress).toBeNull()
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
  expect(await first(monday)).toMatchObject({ weightKg: null, advice: null })
  await train('seed-day-1-hack', monday)
  await finishSession(db, after(1))
  // Una sola vez en el tope todavía no: se avisa al entrar al ejercicio.
  expect(await first(after(7 * 24))).toMatchObject({ weightKg: 50, advice: null })
  await train('seed-day-1-hack', after(7 * 24))
  await finishSession(db, after(7 * 24 + 1))
  expect(await first(after(14 * 24))).toMatchObject({ weightKg: 50, advice: { kind: 'raise', weightKg: 52.5 } })
  await setDeload(db, true, after(14 * 24))
  expect(await first(after(14 * 24))).toMatchObject({ weightKg: 50, advice: null })
})

it('la semana lleva una sola marca a la vez; el día malo va aparte y pide un entrenamiento en curso', async () => {
  expect(await getWeekKind(db, monday)).toEqual({ kind: 'normal', isBadDay: false, isTraining: false })
  await setWeekKind(db, 'deload', monday)
  await setWeekKind(db, 'paused', monday)
  expect(await db.trainingWeeks.toArray()).toMatchObject([{ isDeload: false, isPaused: true }])
  await train('seed-day-1-hack', monday)
  await setBadDay(db, true, monday)
  await setWeekKind(db, 'normal', monday)
  expect(await getWeekKind(db, monday)).toEqual({ kind: 'normal', isBadDay: true, isTraining: true })
})
