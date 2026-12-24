import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { weekStart } from '../domain/week'
import { addDoneSet, correctSet, deleteWorkout, getWorkout, getWorkouts, removeExercise, removeSet, reschedule, setPastBadDay, setPastFailure } from './history'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getWeek } from './week'
import { changeSets, finishSession, getExercise, setDeload } from './workouts'

const HACK = 'seed-day-1-hack'
const ADDUCTOR = 'seed-day-1-adductor'
/** Lunes 7/12, 18:00. */
const monday = new Date(2026, 11, 7, 18)
const minutes = (n: number, from = monday) => new Date(from.getTime() + n * 60_000)
const days = (n: number) => new Date(2026, 11, 7 + n, 18)
const now = new Date(2026, 11, 21, 12)
let db: GymmyDb

/** Dos series hechas y una sin confirmar, en una hora. */
async function train(at: Date, weightKg: number, id = HACK) {
  await changeSets(db, id, (sets) => sets.map((s, i) => ({
    ...s, weightKg, reps: 10 - i, completedAt: i < 2 ? minutes(20 + i * 30, at).toISOString() : null,
  })), at)
}
async function trainAndFinish(at: Date, weightKg: number) {
  await train(at, weightKg)
  await finishSession(db, minutes(60, at))
}
const only = async () => (await getWorkouts(db))[0]!
const firstWeight = async () => (await getExercise(db, HACK))?.sets[0]?.weightKg
const rawSets = () => db.sets.filter((s) => s.completedAt !== null).toArray()

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
})

describe('lista', () => {
  it('ordena del más nuevo al más viejo, solo con series hechas', async () => {
    await trainAndFinish(monday, 50)
    await setDeload(db, true, days(7))
    await trainAndFinish(days(7), 30)
    const list = await getWorkouts(db)
    expect(list).toMatchObject([
      { date: '2026-12-14', weekStart: '2026-12-14', isDeload: true, minutes: 60 },
      { date: '2026-12-07', weekStart: '2026-12-07', isDeload: false, dayName: 'Lower' },
    ])
    expect(list[1]?.exercises[0]?.sets.map((s) => s.reps)).toEqual([10, 9])
  })

  it('no muestra el entrenamiento abierto', async () => {
    await train(monday, 50)
    const open = await db.sessions.toCollection().first()
    expect(await getWorkouts(db)).toEqual([])
    expect(await getWorkout(db, open!.id)).toBeUndefined()
  })
})

describe('series', () => {
  beforeEach(() => trainAndFinish(monday, 50))

  it('una corrección se ve en el próximo prellenado', async () => {
    const [set] = (await only()).exercises[0]!.sets
    await correctSet(db, set!.id, { weightKg: 57.5 }, now)
    await correctSet(db, set!.id, { reps: 7 }, now)
    const next = await getExercise(db, HACK)
    expect(next?.sets[0]).toMatchObject({ id: null, weightKg: 57.5, reps: 7 })
    expect(next?.prefill.previous[0]).toMatchObject({ weightKg: 57.5, reps: 7 })
    expect((await db.sets.get(set!.id))?.updatedAt).toBe(now.toISOString())
  })

  it('el fallo se puede corregir después', async () => {
    const [set] = (await only()).exercises[0]!.sets
    await setPastFailure(db, set!.id, true, now)
    expect((await only()).exercises[0]!.sets[0]?.toFailure).toBe(true)
  })

  it('no guarda reps inválidas ni agrega series incompletas', async () => {
    const { id, sets } = (await only()).exercises[0]!
    await correctSet(db, sets[0]!.id, { reps: 0 }, now)
    await addDoneSet(db, id, { weightKg: null, reps: 8 }, now)
    await addDoneSet(db, id, { weightKg: 50, reps: 0 }, now)
    expect((await only()).exercises[0]!.sets).toEqual(sets)
  })

  it('una serie agregada queda última y con la hora de aquel día', async () => {
    const { id, nextSet } = (await only()).exercises[0]!
    expect(nextSet).toEqual({ weightKg: 50, reps: 9 })
    await addDoneSet(db, id, { weightKg: 45, reps: 12 }, now)
    expect((await only()).exercises[0]!.sets.at(-1)).toMatchObject({ type: 'working', weightKg: 45, reps: 12 })
    expect((await rawSets()).find((s) => s.weightKg === 45)?.completedAt).toBe(minutes(50).toISOString())
    expect((await getExercise(db, HACK))?.sets.map((s) => s.weightKg)).toEqual([50, 50, 45])
  })

  it('quitar todas las series deja el ejercicio vacío, sin borrar filas', async () => {
    for (const set of (await only()).exercises[0]!.sets) await removeSet(db, set.id, now)
    expect((await only()).exercises).toMatchObject([{ sets: [] }])
    expect(await db.sets.count()).toBe(3)
  })
})

describe('entrenamiento', () => {
  it('quitar un ejercicio conserva los demás', async () => {
    await train(monday, 50)
    await train(monday, 40, ADDUCTOR)
    await finishSession(db, minutes(60))
    await removeExercise(db, (await only()).exercises[0]!.id, now)
    expect((await only()).exercises).toMatchObject([{ sets: [{ weightKg: 40 }, { weightKg: 40 }] }])
  })

  it('un día malo marcado después deja de usarse para el prellenado', async () => {
    await trainAndFinish(monday, 50)
    await trainAndFinish(days(7), 20)
    const { id } = await only()
    await setPastBadDay(db, id, true, now)
    expect(await firstWeight()).toBe(50)
    await setPastBadDay(db, id, false, now)
    expect(await firstWeight()).toBe(20)
  })

  it('borrarlo es lógico y vuelve el prellenado anterior', async () => {
    await trainAndFinish(monday, 50)
    await trainAndFinish(days(7), 20)
    const { id } = await only()
    await deleteWorkout(db, id, now)
    expect(await getWorkouts(db)).toHaveLength(1)
    expect(await firstWeight()).toBe(50)
    expect(await db.sessions.get(id)).toMatchObject({ deletedAt: now.toISOString(), updatedAt: now.toISOString() })
    expect(await db.sets.filter((s) => s.deletedAt !== null).count()).toBe(3)
  })
})

describe('fecha y duración', () => {
  beforeEach(() => trainAndFinish(days(7), 50))

  it('mueve juntas todas las horas y la semana', async () => {
    const { id } = await only()
    expect(await reschedule(db, id, { date: '2026-12-11', minutes: 60 }, now)).toBeNull()
    expect(await db.sessions.get(id)).toMatchObject({
      date: '2026-12-11', weekStart: '2026-12-07', startedAt: days(4).toISOString(), finishedAt: minutes(60, days(4)).toISOString(),
    })
    expect((await rawSets()).map((s) => s.completedAt).sort()).toEqual([minutes(20, days(4)).toISOString(), minutes(50, days(4)).toISOString()])
    expect((await getWeek(db, days(9)))?.days[0]?.status).toBe('next')
    expect((await getWeek(db, days(5)))?.days[0]).toMatchObject({ status: 'trained', trainedOn: '2026-12-11' })
  })

  it('copia el plan a una semana que no tenía, sin la descarga', async () => {
    await setDeload(db, true, days(7))
    await reschedule(db, (await only()).id, { date: '2026-12-01', minutes: 60 }, now)
    const [from, to] = await Promise.all(['2026-12-14', '2026-11-30'].map((weekStart) => db.trainingWeeks.where({ weekStart }).toArray()))
    expect(to).toMatchObject([{ isDeload: false, plan: from![0]!.plan }])
    expect(to![0]!.id).not.toBe(from![0]!.id)
    expect((await only()).isDeload).toBe(false)
  })

  it('cambiar la fecha puede cambiar cuál fue la última vez', async () => {
    await trainAndFinish(days(8), 70)
    expect(await firstWeight()).toBe(70)
    await reschedule(db, (await only()).id, { date: '2026-12-08', minutes: 60 }, now)
    expect(await firstWeight()).toBe(50)
  })

  it('conserva la fecha de inicio si terminó después de medianoche', async () => {
    const late = new Date(2026, 11, 20, 23, 30)
    await trainAndFinish(late, 50)
    const { id } = await only()
    await reschedule(db, id, { date: '2026-12-13', minutes: 60 }, now)
    const session = (await db.sessions.get(id))!
    expect(session).toMatchObject({ date: '2026-12-13', weekStart: '2026-12-07', finishedAt: new Date(2026, 11, 14, 0, 30).toISOString() })
    expect(weekStart(new Date(session.startedAt))).toBe(session.weekStart)
  })

  it('al acortarlo, ninguna serie queda después del final', async () => {
    const { id } = await only()
    await reschedule(db, id, { date: '2026-12-14', minutes: 30 }, now)
    expect((await only()).minutes).toBe(30)
    expect((await rawSets()).map((s) => s.completedAt).sort()).toEqual([minutes(20, days(7)).toISOString(), minutes(30, days(7)).toISOString()])
  })

  it.each([
    ['mañana', '2026-12-22', 60, 'future'],
    ['hoy, a una hora que todavía no pasó', '2026-12-21', 60, 'future'],
    ['una fecha que no existe', '2026-02-31', 60, 'invalid_date'],
    ['sin fecha', '', 60, 'invalid_date'],
    ['duración vacía', '2026-12-14', null, 'invalid_minutes'],
    ['duración cero', '2026-12-14', 0, 'invalid_minutes'],
  ] as const)('rechaza %s y no cambia nada', async (_, date, duration, error) => {
    const before = await db.sessions.toArray()
    expect(await reschedule(db, before[0]!.id, { date, minutes: duration }, now)).toBe(error)
    expect(await db.sessions.toArray()).toEqual(before)
  })
})
