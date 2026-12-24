import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { setCompleted } from './complete-set'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getToday } from './today'
import { addPending } from './week'
import { changeSets, finishSession, getExercise, getOpenSession, getSuperset } from './workouts'

const monday = new Date(2026, 11, 21, 18)
const after = (minutes: number) => new Date(monday.getTime() + minutes * 60_000)
const tuesday = after(24 * 60)
// En la rutina inicial, Peso muerto rumano descansa 3 min y Extensión de cuádriceps, 2.
const HACK = 'seed-day-1-hack'
const RDL = 'seed-day-1-rdl'
const EXT = 'seed-day-1-legExt'
let db: GymmyDb

const load = (id: string, at = monday) => changeSets(db, id, (sets) => sets.map((s) => ({ ...s, weightKg: 50, reps: 10 })), at)
const group = (...ids: string[]) => db.routineExercises.bulkUpdate(ids.map((key) => ({ key, changes: { supersetGroup: 'a' } })))
async function restSeconds() {
  const session = await getOpenSession(db)
  return session?.restEndsAt ? (Date.parse(session.restEndsAt) - Date.parse(session.restStartedAt!)) / 1000 : 0
}

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
  await group(RDL, EXT)
})

describe('superserie', () => {
  it('descansa recién al completar la vuelta', async () => {
    await load(RDL)
    await load(EXT)
    await setCompleted(db, RDL, 0, true, after(1))
    expect(await restSeconds()).toBe(0)
    expect((await getSuperset(db, RDL, after(1)))?.turnId).toBe(EXT)
    await setCompleted(db, EXT, 0, true, after(2))
    expect(await restSeconds()).toBe(180)
    expect((await getSuperset(db, EXT, after(2)))?.turnId).toBe(RDL)
  })

  it('confirmar A y B a la vez completa la vuelta', async () => {
    await load(RDL)
    await load(EXT)
    await Promise.all([setCompleted(db, RDL, 0, true, after(1)), setCompleted(db, EXT, 0, true, after(1))])
    expect(await restSeconds()).toBe(180)
    expect(await db.sessions.count()).toBe(1)
  })

  it('un ejercicio suelto y un grupo de uno descansan como siempre', async () => {
    await db.routineExercises.update(HACK, { supersetGroup: 'b' })
    expect(await getSuperset(db, HACK, monday)).toBeNull()
    await load(HACK)
    await setCompleted(db, HACK, 0, true, after(1))
    expect(await restSeconds()).toBe(180)
  })

  it('Hoy marca los ejercicios del bloque', async () => {
    const today = await getToday(db, null, monday)
    expect(today?.day?.exercises.map((e) => e.supersetId).slice(0, 4)).toEqual([null, RDL, RDL, null])
  })
})

describe('pendientes de una superserie de otro día', () => {
  beforeEach(async () => {
    await load(HACK)
    await setCompleted(db, HACK, 0, true, monday)
    await finishSession(db, monday)
  })

  it('uno solo se hace como ejercicio suelto', async () => {
    await addPending(db, EXT, null, tuesday)
    expect(await getSuperset(db, EXT, tuesday)).toBeNull()
    await load(EXT, tuesday)
    await setCompleted(db, EXT, 0, true, tuesday)
    expect(await restSeconds()).toBe(150)
  })

  it('si se suman los dos, siguen siendo superserie', async () => {
    await addPending(db, EXT, null, tuesday)
    await addPending(db, RDL, null, tuesday)
    expect((await getSuperset(db, EXT, tuesday))?.members.map((m) => m.id)).toEqual([RDL, EXT])
    expect((await getToday(db, null, tuesday))?.recovered.map((e) => e.supersetId)).toEqual([RDL, RDL])
  })
})

it('lo ya recuperado en otro día no se espera al hacer el día original', async () => {
  const [row, lateral, press] = ['seed-day-2-tRow', 'seed-day-2-lateral', 'seed-day-3-legPress'] as const
  await group(row, lateral)
  expect((await getSuperset(db, lateral, monday))?.members).toHaveLength(2)
  // Lunes: Leg, y se recupera uno de los dos de Upper, sin empezar.
  await load(press)
  await addPending(db, row, null, monday)
  await load(row)
  await setCompleted(db, row, 0, true, monday)
  await finishSession(db, monday)
  expect(await getSuperset(db, lateral, tuesday)).toBeNull()
})

describe('setCompleted', () => {
  it('un doble toque confirma una sola vez', async () => {
    await load(HACK)
    await Promise.all([setCompleted(db, HACK, 0, true, after(1)), setCompleted(db, HACK, 0, true, after(2))])
    expect((await getExercise(db, HACK))?.sets.map((s) => s.completedAt)).toEqual([after(1).toISOString(), null, null])
    expect((await getOpenSession(db))?.restStartedAt).toBe(after(1).toISOString())
  })

  it('desmarcar no reinicia el descanso', async () => {
    await load(HACK)
    await setCompleted(db, HACK, 0, true, after(1))
    await setCompleted(db, HACK, 0, false, after(5))
    expect((await getExercise(db, HACK))?.sets[0]?.completedAt).toBeNull()
    expect((await getOpenSession(db))?.restStartedAt).toBe(after(1).toISOString())
  })

  it('sin peso no confirma ni descansa', async () => {
    await setCompleted(db, HACK, 0, true, monday)
    expect((await getExercise(db, HACK))?.sets[0]?.completedAt).toBeNull()
    expect(await restSeconds()).toBe(0)
  })
})
