import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { setCompleted } from './complete-set'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getToday } from './today'
import { addPending } from './week'
import { changeSets, finishSession, getExercise, getOpenSession, moveSession } from './workouts'

const HACK = 'seed-day-1-hack'
const RDL = 'seed-day-1-rdl'
/** De otro día. */
const PRESS = 'seed-day-4-inclineDb'
const lastWeek = new Date(2026, 11, 14, 18)
const start = new Date(2026, 11, 21, 18)
const at = (minutes: number) => new Date(start.getTime() + minutes * 60_000)
let db: GymmyDb

const mark = (id: string, index: number, minutes: number) => setCompleted(db, id, index, true, at(minutes))
const unmark = (id: string, index: number, minutes: number) => setCompleted(db, id, index, false, at(minutes))
const restStart = async () => (await getOpenSession(db))?.restStartedAt ?? null
const shownDay = async (minutes: number) => (await getToday(db, null, at(minutes)))?.day?.name

/** Con historial, los pesos ya vienen puestos. */
beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, lastWeek)
  for (const id of [HACK, RDL, PRESS]) {
    await changeSets(db, id, (sets) => sets.map((s) => ({ ...s, weightKg: 50, reps: 8, completedAt: lastWeek.toISOString() })), lastWeek, false)
  }
  await finishSession(db, lastWeek)
})

describe('sacar una serie marcada por error', () => {
  it('retoma el descanso de la anterior, también de otro ejercicio', async () => {
    await mark(HACK, 0, 0)
    await mark(RDL, 0, 1)
    await unmark(RDL, 0, 2)
    expect(await restStart()).toBe(at(0).toISOString())
    expect((await getOpenSession(db))?.restEndsAt).toBe(at(3).toISOString())
  })

  it('si el descanso anterior ya había terminado, no queda ninguno', async () => {
    await mark(HACK, 0, 0)
    await mark(HACK, 1, 4)
    await unmark(HACK, 1, 5)
    expect(await restStart()).toBeNull()
  })

  it('si no queda nada, descarta el entrenamiento y Hoy vuelve al día que toca', async () => {
    await mark(PRESS, 0, 0)
    expect(await shownDay(1)).toBe('Push')
    expect(await unmark(PRESS, 0, 1)).toBe(true)
    expect(await getOpenSession(db)).toBeUndefined()
    expect(await shownDay(2)).toBe('Lower')
  })

  it('conserva un peso corregido a mano y lo que se sumó de otro día', async () => {
    await changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg: 60 })), at(0))
    await mark(HACK, 0, 0)
    expect(await unmark(HACK, 0, 1)).toBe(false)
    expect((await getExercise(db, HACK))?.sets[0]).toMatchObject({ weightKg: 60, completedAt: null })

    await finishSession(db, at(2))
    await addPending(db, PRESS, 'seed-day-1', at(3))
    await mark(HACK, 0, 3)
    expect(await unmark(HACK, 0, 4)).toBe(false)
    expect((await getToday(db, null, at(5)))?.recovered).toHaveLength(1)
  })
})

describe('un entrenamiento empezado en el día equivocado', () => {
  it('sin series hechas, pasa solo al día del ejercicio', async () => {
    await changeSets(db, PRESS, (sets) => sets.map((s) => ({ ...s, weightKg: 60 })), at(0))
    await mark(HACK, 0, 1)
    expect(await getOpenSession(db)).toMatchObject({ dayName: 'Lower' })
    expect((await getToday(db, null, at(2)))?.recovered).toEqual([])
  })

  it('con series hechas, se pasa y lo hecho queda en su ejercicio', async () => {
    await mark(PRESS, 0, 0)
    await moveSession(db, 'seed-day-1', at(1))
    await mark(HACK, 0, 2)
    const today = await getToday(db, null, at(3))
    expect(today).toMatchObject({ day: { name: 'Lower' }, inProgress: true, current: null })
    expect(today?.recovered).toMatchObject([{ done: 1, dayName: 'Push' }])
  })
})
