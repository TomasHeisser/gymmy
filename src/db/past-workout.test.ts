import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { getWorkout, getWorkouts } from './history'
import { getStreak } from './metrics'
import { addPastWorkout } from './past-workout'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { getToday } from './today'
import { getWeek } from './week'
import { changeSets, finishSession, getExercise, getOpenSession } from './workouts'

const HACK = 'seed-day-1-hack'
const LOWER = 'seed-day-1'
const monday = new Date(2026, 11, 7, 18)
const at = (days: number, hours = 0) => new Date(2026, 11, 7 + days, 18 + hours)
let db: GymmyDb

async function train(days: number, weightKg: number) {
  await changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg, reps: 8, completedAt: at(days).toISOString() })), at(days))
  await finishSession(db, at(days, 1))
}
const hack = async (id: string | null) => (await getWorkout(db, id!))?.exercises[0]

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
})

it('lo carga terminado, en su fecha y con los pesos de la última vez', async () => {
  await train(0, 50)
  const id = await addPastWorkout(db, LOWER, '2026-12-14', at(9))
  expect(await getWorkout(db, id!)).toMatchObject({ date: '2026-12-14', weekStart: '2026-12-14', dayName: 'Lower', minutes: 60 })
  expect((await hack(id))?.sets).toMatchObject([{ weightKg: 50, reps: 8 }, { weightKg: 50, reps: 8 }, { weightKg: 50, reps: 8 }])
  // Lo que nunca se hizo no tiene peso: queda para agregarlo.
  expect((await getWorkout(db, id!))?.exercises[1]?.sets).toEqual([])
})

it('usa la última vez antes de ese día y, si no hubo, la más reciente', async () => {
  await train(0, 50)
  await train(14, 60)
  expect((await hack(await addPastWorkout(db, LOWER, '2026-12-14', at(15))))?.sets[0]?.weightKg).toBe(50)
  expect((await hack(await addPastWorkout(db, LOWER, '2026-11-30', at(15))))?.sets[0]?.weightKg).toBe(60)
  // Y no cambia lo que se propone para la próxima.
  expect((await getExercise(db, HACK))?.sets[0]?.weightKg).toBe(60)
})

it('cuenta para la semana y para la racha', async () => {
  await train(1, 50)
  const now = at(2)
  expect(await getStreak(db, now)).toMatchObject({ days: 1 })
  await addPastWorkout(db, 'seed-day-2', '2026-12-07', now)
  // Upper no tiene pesos todavía: sin series hechas no suma.
  expect(await getStreak(db, now)).toMatchObject({ days: 1 })
  await addPastWorkout(db, LOWER, '2026-12-07', now)
  expect(await getStreak(db, now)).toMatchObject({ days: 2 })
  expect((await getWeek(db, now))?.days[0]?.status).toBe('trained')
})

it('crea el registro de una semana que no lo tenía', async () => {
  await train(14, 50)
  await addPastWorkout(db, LOWER, '2026-12-10', at(15))
  const [first, second] = await db.trainingWeeks.orderBy('weekStart').toArray()
  expect(first).toMatchObject({ weekStart: '2026-12-07', isDeload: false, plan: second!.plan })
})

it('un doble toque lo carga una sola vez', async () => {
  await train(0, 50)
  const [a, b] = await Promise.all([addPastWorkout(db, LOWER, '2026-12-14', at(9)), addPastWorkout(db, LOWER, '2026-12-14', at(9))])
  expect(a).toBe(b)
  expect(await getWorkouts(db)).toHaveLength(2)
})

it('no toca el entrenamiento en curso', async () => {
  await changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg: 70, completedAt: at(9).toISOString() })), at(9))
  const open = await getOpenSession(db)
  await addPastWorkout(db, LOWER, '2026-12-14', at(9))
  expect(await getOpenSession(db)).toEqual(open)
  expect((await getToday(db, null, at(9)))?.inProgress).toBe(true)
})

it('no acepta hoy, el futuro, fechas inválidas ni días de otra rutina', async () => {
  for (const [day, date] of [[LOWER, '2026-12-16'], [LOWER, '2026-12-17'], [LOWER, '2026-02-31'], ['otro', '2026-12-14']] as const) {
    expect(await addPastWorkout(db, day, date, at(9))).toBeNull()
  }
  expect(await getWorkouts(db)).toEqual([])
})

it('marca al fallo lo que la rutina planea así', async () => {
  await db.routineExercises.update(HACK, { failureGoal: 'last' })
  await train(0, 50)
  const sets = (await hack(await addPastWorkout(db, LOWER, '2026-12-14', at(9))))?.sets
  expect(sets?.map((s) => s.toFailure)).toEqual([undefined, undefined, true])
})
