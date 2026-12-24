import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { setCompleted } from './complete-set'
import { swapPlanned } from './routines'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getToday } from './today'
import { addPending, getWeek } from './week'
import { changeSets, finishSession, getExercise, isDeloadWeek, replaceExercise, setDeload } from './workouts'

const monday = new Date(2026, 11, 21, 18)
const days = (n: number) => new Date(monday.getTime() + n * 24 * 3_600_000)
const HACK = 'seed-day-1-hack'
const PRESS = 'seed-ex-legPress'
let db: GymmyDb

const train = (id: string, weightKg: number, at: Date) =>
  changeSets(db, id, (sets) => sets.map((s) => ({ ...s, weightKg, reps: 10, completedAt: at.toISOString() })), at)
const weights = async (id = HACK) => (await getExercise(db, id))?.sets.map((s) => s.weightKg)

/** Semana 1: Hack con 100 kg y Prensa, en su propio día, con 150. */
beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
  await train(HACK, 100, monday)
  await finishSession(db, monday)
  await train('seed-day-3-legPress', 150, days(2))
  await finishSession(db, days(2))
})

it('trae el historial del reemplazo y conserva el lugar en la rutina', async () => {
  await replaceExercise(db, HACK, PRESS, days(7))
  expect(await getExercise(db, HACK)).toMatchObject({ exercise: { id: PRESS }, replaced: { name: 'Hack squat' }, prefill: { source: 'other_day' } })
  expect(await weights()).toEqual([150, 150, 150])
  expect((await getToday(db, null, days(7)))?.day?.exercises[0]).toMatchObject({ id: HACK, name: 'Prensa', replaced: 'Hack squat' })

  await setCompleted(db, HACK, 0, true, days(7))
  const row = await db.sessionExercises.filter((r) => r.exerciseId === PRESS && r.routineExerciseId === HACK).first()
  expect(row).toMatchObject({ sets: 3, repsMin: 6, repsMax: 10 })
  expect((await getWeek(db, days(7)))?.days[0]?.missing).toBe(6)
  expect((await db.routineExercises.get(HACK))?.exerciseId).toBe('seed-ex-hack')
})

it('la semana siguiente vuelve el original con su historial', async () => {
  await replaceExercise(db, HACK, PRESS, days(7))
  await train(HACK, 160, days(7))
  await finishSession(db, days(7))
  expect(await getExercise(db, HACK)).toMatchObject({ exercise: { name: 'Hack squat' }, replaced: null, prefill: { source: 'same_day' } })
  expect(await weights()).toEqual([100, 100, 100])
  // Lo hecho como reemplazo es historial de Prensa, pero en su día manda lo de ese día (RN-01).
  expect(await weights('seed-day-3-legPress')).toEqual([150, 150, 150])
})

it('no usa el peso inicial del ejercicio planeado', async () => {
  await db.routineExercises.update(HACK, { initialWeightKg: 80 })
  await replaceExercise(db, HACK, 'seed-ex-bulgarian', days(7))
  expect(await weights()).toEqual([null, null, null])
  expect((await getExercise(db, HACK))?.prefill.source).toBe('empty')
})

it('se puede deshacer mientras no haya series hechas', async () => {
  await replaceExercise(db, HACK, PRESS, days(7))
  await replaceExercise(db, HACK, 'seed-ex-hack', days(7))
  expect(await getExercise(db, HACK)).toMatchObject({ exercise: { name: 'Hack squat' }, replaced: null })
  expect(await weights()).toEqual([100, 100, 100])
})

it('con series hechas no se reemplaza ni se deshace', async () => {
  await setCompleted(db, HACK, 0, true, days(7))
  await replaceExercise(db, HACK, PRESS, days(7))
  expect((await getExercise(db, HACK))?.exercise.name).toBe('Hack squat')
})

it('con un reemplazo ya empezado no se deshace', async () => {
  await replaceExercise(db, HACK, PRESS, days(7))
  await setCompleted(db, HACK, 0, true, days(7))
  await replaceExercise(db, HACK, 'seed-ex-hack', days(7))
  expect((await getExercise(db, HACK))?.exercise.name).toBe('Prensa')
})

it('elegir el mismo ejercicio no abre un entrenamiento', async () => {
  await replaceExercise(db, HACK, 'seed-ex-hack', days(7))
  expect(await db.sessions.count()).toBe(2)
})

it('dos toques simultáneos dejan una sola fila y sus series', async () => {
  await Promise.all([replaceExercise(db, HACK, PRESS, days(7)), replaceExercise(db, HACK, PRESS, days(7))])
  expect(await db.sessions.count()).toBe(3)
  // Una de la semana 1 y una de hoy.
  expect(await db.sessionExercises.filter((r) => r.routineExerciseId === HACK && r.deletedAt === null).count()).toBe(2)
  expect(await weights()).toEqual([150, 150, 150])
})

it('si se confirma y se reemplaza a la vez, la serie queda en el ejercicio que se hizo', async () => {
  await Promise.all([setCompleted(db, HACK, 0, true, days(7)), replaceExercise(db, HACK, PRESS, days(7))])
  const state = await getExercise(db, HACK)
  expect(state?.exercise.name).toBe('Hack squat')
  expect(state?.sets[0]).toMatchObject({ weightKg: 100, completedAt: days(7).toISOString() })
})

it('un pendiente recuperado también se puede reemplazar y sigue completando su día', async () => {
  const [nextMonday, nextTuesday] = [days(7), days(8)]
  await train('seed-day-1-rdl', 60, nextMonday)
  await finishSession(db, nextMonday)
  expect((await getWeek(db, nextTuesday))?.pending.map((p) => p.id)).toContain(HACK)
  await addPending(db, HACK, null, nextTuesday)
  await replaceExercise(db, HACK, PRESS, nextTuesday)
  expect((await getToday(db, null, nextTuesday))?.recovered).toMatchObject([{ name: 'Prensa', replaced: 'Hack squat', dayName: 'Lower' }])
  await setCompleted(db, HACK, 0, true, nextTuesday)
  expect((await getWeek(db, nextTuesday))?.pending.map((p) => p.id)).not.toContain(HACK)
})

it('la descarga se reconoce por la semana', async () => {
  expect(await isDeloadWeek(db, days(7))).toBe(false)
  await setDeload(db, true, days(7))
  expect(await isDeloadWeek(db, days(7))).toBe(true)
  expect(await isDeloadWeek(db, days(14))).toBe(false)
})

it('cambiarlo en la rutina conserva el lugar, lo hecho y el historial de los dos', async () => {
  await swapPlanned(db, HACK, PRESS, days(7))
  expect(await getExercise(db, HACK)).toMatchObject({ exercise: { id: PRESS }, replaced: null, planned: { sets: 3, repsMin: 6, repsMax: 10, position: 0 } })
  expect(await weights()).toEqual([150, 150, 150])
  // Lo entrenado la semana anterior sigue siendo de Hack squat.
  const row = await db.sessionExercises.filter((r) => r.routineExerciseId === HACK).first()
  expect(row?.exerciseId).toBe('seed-ex-hack')
})

it('cambiarlo en la rutina también cambia el del entrenamiento abierto, si no tiene series hechas', async () => {
  await changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg: 105 })), days(7))
  await swapPlanned(db, HACK, PRESS, days(7))
  expect(await getExercise(db, HACK)).toMatchObject({ exercise: { id: PRESS }, replaced: null })
  expect(await weights()).toEqual([150, 150, 150])
})
