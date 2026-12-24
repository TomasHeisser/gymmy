import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { buildTracks, buildWeeks } from '../domain/metrics'
import { getStreak, loadExerciseMetrics, loadMetrics } from './metrics'
import { GymmyDb, newRow } from './schema'
import { seedIfEmpty } from './seed'
import { addPending } from './week'
import { changeSets, finishSession, setBadDay, setDeload, setPaused } from './workouts'

const monday = new Date(2026, 11, 21, 18)
const after = (hours: number) => new Date(monday.getTime() + hours * 3_600_000)
const HACK = 'seed-day-1-hack'
let db: GymmyDb

const train = (id: string, at: Date, weightKg = 50, confirmed = 3) =>
  changeSets(db, id, (sets) => sets.map((s, i) => ({ ...s, weightKg, reps: 10, completedAt: i < confirmed ? at.toISOString() : null })), at)

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, monday)
})

it('sin entrenamientos devuelve un historial vacío y el plan vigente', async () => {
  const data = await loadMetrics(db)
  expect(data.workouts).toEqual([])
  expect(data.currentPlan).toHaveLength(5)
})

it('el día de hoy cuenta desde la primera serie, igual que para la racha', async () => {
  await train(HACK, monday, 50, 0)
  expect(await getStreak(db, monday)).toBeNull()
  await train(HACK, monday, 50, 1)
  expect(await getStreak(db, monday)).toMatchObject({ days: 1, week: { done: 1, planned: 5 }, missing: 3 })
  await finishSession(db, after(1))
  expect(await getStreak(db, after(1))).toMatchObject({ days: 1, week: { done: 1, planned: 5 }, missing: 3 })
})

it('trae solo series confirmadas y descarta los ejercicios sin ninguna', async () => {
  await train(HACK, monday, 50, 2)
  await train('seed-day-1-rdl', monday, 60, 0)
  await finishSession(db, after(1))
  const { workouts } = await loadMetrics(db)
  expect(workouts).toMatchObject([{ date: '2026-12-21', isFinished: true, exercises: [{ exerciseId: 'seed-ex-hack', routineExerciseId: HACK }] }])
  expect(workouts[0]?.exercises[0]?.sets).toHaveLength(2)
})

it('ignora lo borrado, pero conserva el nombre de un ejercicio borrado', async () => {
  await train(HACK, monday)
  await finishSession(db, after(1))
  const deletedAt = after(2).toISOString()
  await db.exercises.update('seed-ex-hack', { deletedAt })
  const data = await loadMetrics(db)
  expect(buildTracks(data)[0]?.exercise.name).toBe('Hack squat')
  await db.sessions.toCollection().modify({ deletedAt })
  expect((await loadMetrics(db)).workouts).toEqual([])
  expect((await loadExerciseMetrics(db, 'seed-ex-hack')).workouts).toEqual([])
})

it('marca días malos y descargas', async () => {
  await train(HACK, monday)
  await setBadDay(db, true, monday)
  await finishSession(db, after(1))
  await setDeload(db, true, after(7 * 24))
  await train(HACK, after(7 * 24))
  await finishSession(db, after(7 * 24 + 1))
  const { workouts } = await loadExerciseMetrics(db, 'seed-ex-hack')
  expect(workouts.map((w) => [w.isBadDay, w.isDeload]).sort()).toEqual([[false, true], [true, false]])
})

it('el historial de un ejercicio coincide con el general', async () => {
  await train(HACK, monday)
  await train('seed-day-1-rdl', monday)
  await finishSession(db, after(1))
  const all = buildTracks(await loadMetrics(db)).filter((t) => t.exercise.id === 'seed-ex-hack')
  expect(buildTracks(await loadExerciseMetrics(db, 'seed-ex-hack'))).toEqual(all)
})

it('usa el último peso corporal cargado para una fecha', async () => {
  await db.bodyWeights.bulkAdd([
    { ...newRow(after(2)), date: '2026-12-21', weightKg: 81 },
    { ...newRow(after(1)), date: '2026-12-21', weightKg: 80 },
    { ...newRow(after(3)), date: '2026-12-22', weightKg: 99, deletedAt: after(4).toISOString() },
  ])
  expect((await loadMetrics(db)).bodyWeights.at(-1)?.weightKg).toBe(81)
})

it('una semana pasada se mide con su plan guardado, y un día recuperado entero en otro cuenta', async () => {
  await train('seed-day-3-legPress', monday)
  for (const id of await db.routineExercises.where({ routineDayId: 'seed-day-1' }).primaryKeys()) {
    await addPending(db, id, null, monday)
    await train(id, monday)
  }
  await finishSession(db, after(1))
  await db.routineDays.update('seed-day-5', { deletedAt: after(2).toISOString() })

  const data = await loadMetrics(db)
  expect(data.currentPlan).toHaveLength(4)
  const [week] = buildWeeks(data, '2026-12-28', data.currentPlan)
  expect(week).toMatchObject({ workouts: 1, adherence: { done: 2, planned: 5, isInferred: false } })
})

describe('RN-16 · pausar una semana', () => {
  const streak = (weeks: number) => getStreak(db, after(weeks * 7 * 24))
  beforeEach(async () => {
    await train(HACK, monday)
    await finishSession(db, after(1))
  })

  it('la semana en curso, y se puede volver atrás', async () => {
    await setPaused(db, '2026-12-21', true, after(24))
    expect(await streak(0)).toMatchObject({ days: 1, isPaused: true })
    expect(await streak(1)).toMatchObject({ days: 1, cutBy: null })
    await setPaused(db, '2026-12-21', false, after(24))
    expect(await streak(1)).toMatchObject({ days: 0, cutBy: '2026-12-21' })
  })

  it('las que pasaron sin abrir la app, de la última a la primera', async () => {
    for (const week of ['2027-01-04', '2026-12-28', '2026-12-21']) {
      expect(await streak(3)).toMatchObject({ days: 0, cutBy: week })
      await setPaused(db, week, true, after(3 * 7 * 24))
    }
    expect(await streak(3)).toMatchObject({ days: 1, cutBy: null })
    const [first, second] = await db.trainingWeeks.orderBy('weekStart').toArray()
    expect(second).toMatchObject({ weekStart: '2026-12-28', isDeload: false, plan: first!.plan })
  })
})
