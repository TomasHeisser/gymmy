import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getToday } from './today'
import { addPending, getWeek } from './week'
import { changeSessionDay, changeSets, finishSession, getExercise, removeFromSession, setBadDay, setDeload } from './workouts'

const monday = new Date(2026, 11, 21, 18)
const after = (hours: number) => new Date(monday.getTime() + hours * 3_600_000)
const ADDUCTOR = 'seed-day-1-adductor'
let db: GymmyDb

const train = (id: string, at: Date) =>
  changeSets(db, id, (sets) => sets.map((s) => ({ ...s, weightKg: 50, reps: 10, completedAt: at.toISOString() })), at)

/** Lunes: Lower completo, menos Aductores. */
beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
  const lower = await db.routineExercises.where({ routineDayId: 'seed-day-1' }).primaryKeys()
  for (const id of lower) if (id !== ADDUCTOR) await train(id, monday)
  await finishSession(db, after(1))
})

it('muestra lo que faltó y el día que toca', async () => {
  const week = await getWeek(db, after(24))
  expect(week?.days.map((d) => d.status)).toEqual(['trained', 'next', 'upcoming', 'upcoming', 'upcoming'])
  expect(week?.days[0]).toMatchObject({ trainedOn: '2026-12-21', missing: 1 })
  expect(week?.pending).toMatchObject([{ id: ADDUCTOR, dayName: 'Lower', addedToday: false }])
})

it('faltar un día no lo saltea: al otro día sigue tocando el mismo', async () => {
  for (const hours of [24, 48, 72]) expect(await getToday(db, null, after(hours))).toMatchObject({ day: { name: 'Upper' }, review: null })
})

it('un día sin empezar no figura como faltante, aunque se haga otro antes', async () => {
  await changeSets(db, 'seed-day-4-pecDeck', (sets) => sets.map((s) => ({ ...s, weightKg: 50, reps: 10, completedAt: after(24).toISOString() })), after(24))
  await finishSession(db, after(25))
  const week = await getWeek(db, after(48))
  expect(week?.days.map((d) => d.status)).toEqual(['trained', 'upcoming', 'upcoming', 'trained', 'next'])
  expect(new Set(week?.pending.map((p) => p.dayName))).toEqual(new Set(['Lower', 'Empuje']))
  expect(new Set(week?.upcoming.map((p) => p.dayName))).toEqual(new Set(['Upper', 'Pierna', 'Tirón']))
  // Se puede hacer cuando se quiera, desde su pestaña.
  expect(await getToday(db, 'seed-day-2', after(48))).toMatchObject({ day: { name: 'Upper' }, review: null, current: null })
})

it('recuperar un pendiente completa su día original con la fecha real', async () => {
  const tuesday = after(24)
  await addPending(db, ADDUCTOR, null, tuesday)
  expect(await getToday(db, null, tuesday)).toMatchObject({ day: { name: 'Upper' }, recovered: [{ id: ADDUCTOR, dayName: 'Lower', done: 0 }] })
  await train(ADDUCTOR, tuesday)
  await finishSession(db, after(25))

  const week = await getWeek(db, after(26))
  expect(week?.days[0]).toMatchObject({ name: 'Lower', missing: 0 })
  expect(week?.pending.map((p) => p.dayName)).not.toContain('Lower')
  const row = await db.sessionExercises.filter((r) => r.routineExerciseId === ADDUCTOR).first()
  expect(await db.sessions.get(row!.sessionId)).toMatchObject({ date: '2026-12-22', dayName: 'Upper' })
})

it('se puede sacar un pendiente sumado por error', async () => {
  await addPending(db, ADDUCTOR, null, after(24))
  await removeFromSession(db, ADDUCTOR, after(24))
  expect((await getToday(db, null, after(24)))?.recovered).toEqual([])
  expect((await getWeek(db, after(24)))?.pending[0]?.addedToday).toBe(false)
})

it('cambiar de día antes de empezar conserva el pendiente sumado', async () => {
  await addPending(db, ADDUCTOR, null, after(24))
  await changeSessionDay(db, 'seed-day-4', after(24))
  expect(await getToday(db, null, after(24))).toMatchObject({ day: { name: 'Empuje' }, recovered: [{ id: ADDUCTOR }] })
})

it('no cambia de día con series hechas', async () => {
  await train('seed-day-2-tRow', after(24))
  await changeSessionDay(db, 'seed-day-4', after(24))
  expect((await getToday(db, null, after(24)))?.day?.name).toBe('Upper')
})

it('con un entrenamiento en curso no señala otro día', async () => {
  await train('seed-day-2-tRow', after(24))
  expect((await getWeek(db, after(24)))?.days.map((d) => d.status)).toEqual(['trained', 'in_progress', 'upcoming', 'upcoming', 'upcoming'])
})

it('el lunes siguiente no quedan pendientes', async () => {
  expect((await getWeek(db, after(7 * 24)))?.pending).toEqual([])
})

const HACK = 'seed-day-1-hack'
const nextWeek = after(7 * 24)
const twoWeeks = after(14 * 24)
const trainLight = (at: Date) =>
  changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg: 20, completedAt: at.toISOString() })), at)

it('RF-22: un día malo no se usa para el prellenado', async () => {
  await trainLight(nextWeek)
  await setBadDay(db, true, nextWeek)
  await finishSession(db, nextWeek)
  expect((await getExercise(db, HACK))?.sets[0]?.weightKg).toBe(50)
})

it('RF-22: la descarga se puede marcar antes de entrenar y vale solo esa semana', async () => {
  await setDeload(db, true, nextWeek)
  await trainLight(nextWeek)
  await finishSession(db, nextWeek)
  expect((await getWeek(db, nextWeek))?.isDeload).toBe(true)
  expect((await getWeek(db, twoWeeks))?.isDeload).toBe(false)
  expect((await getExercise(db, HACK))?.sets[0]?.weightKg).toBe(50)
  expect(await db.trainingWeeks.where({ weekStart: '2026-12-28' }).count()).toBe(1)

  await setDeload(db, false, nextWeek)
  expect((await getExercise(db, HACK))?.sets[0]?.weightKg).toBe(20)
})
