import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { lastDoneIndex, setFailure } from '../domain/set-edits'
import { changeSets, closeStaleSession, finishSession, getActiveRoutine, getExercise, type SetState } from './workouts'

const HACK = 'seed-day-1-hack'
const day1 = new Date(2026, 11, 21, 18)
const later = (minutes: number) => new Date(day1.getTime() + minutes * 60_000)
let db: GymmyDb

const confirm = (index: number, weightKg: number, reps: number, at: Date) => (sets: SetState[]) =>
  sets.map((s, i) => (i === index ? { ...s, weightKg, reps, completedAt: at.toISOString() } : s))

beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, day1)
})

describe('rutina inicial', () => {
  it('carga los 5 días una sola vez y sin pesos', async () => {
    await seedIfEmpty(db)
    const active = await getActiveRoutine(db)
    expect(active?.days.map((d) => [d.name, d.exercises.length])).toEqual([['Lower', 7], ['Upper', 7], ['Pierna', 8], ['Empuje', 7], ['Tirón', 9]])
    expect(await db.routineExercises.filter((e) => e.initialWeightKg !== null).count()).toBe(0)
  })
})

describe('entrenamiento', () => {
  it('mirar un ejercicio no crea un entrenamiento', async () => {
    await getExercise(db, HACK)
    expect(await db.sessions.count()).toBe(0)
  })

  it('no pierde toques simultáneos', async () => {
    await Promise.all([0, 1, 2].map((i) => changeSets(db, HACK, confirm(i, 100, 8, later(i)), later(i))))
    const state = await getExercise(db, HACK)
    expect(state?.sets.map((s) => s.completedAt !== null)).toEqual([true, true, true])
    expect(await db.sessions.count()).toBe(1)
    expect(await db.sets.count()).toBe(3)
  })

  it('la semana siguiente trae lo de la última vez', async () => {
    await changeSets(db, HACK, confirm(0, 100, 10, day1), day1)
    await finishSession(db, later(60))
    const state = await getExercise(db, HACK)
    expect(state?.prefill.source).toBe('same_day')
    expect(state?.sets[0]).toEqual({ id: null, type: 'working', weightKg: 100, reps: 10, completedAt: null })
  })

  it('el fallo se guarda y se recuerda la próxima vez, sin proponerlo', async () => {
    await changeSets(db, HACK, confirm(0, 100, 8, later(3)), later(3))
    expect(Object.keys((await db.sets.toArray())[0]!)).not.toContain('toFailure')
    await changeSets(db, HACK, (sets) => setFailure(sets, lastDoneIndex(sets), true), later(4))
    expect((await getExercise(db, HACK))?.sets.map((s) => s.toFailure)).toEqual([true, undefined, undefined])
    await finishSession(db, later(60))
    const next = await getExercise(db, HACK)
    expect(next?.prefill.previous[0]?.toFailure).toBe(true)
    expect(next?.sets.some((s) => s.toFailure)).toBe(false)
  })

  it('una descarga no cambia el prellenado', async () => {
    await changeSets(db, HACK, confirm(0, 100, 10, day1), day1)
    await finishSession(db, later(60))
    const next = later(7 * 24 * 60)
    await changeSets(db, HACK, confirm(0, 60, 10, next), next)
    await finishSession(db, next)
    await db.trainingWeeks.where({ weekStart: '2026-12-28' }).modify({ isDeload: true })
    expect((await getExercise(db, HACK))?.sets[0]?.weightKg).toBe(100)
  })

  it('RN-12: cambiar la rutina no modifica lo registrado', async () => {
    await changeSets(db, HACK, confirm(0, 100, 10, day1), day1)
    await finishSession(db, later(60))
    await db.routineExercises.update(HACK, { sets: 5, repsMin: 1, repsMax: 3 })
    expect(await db.sessionExercises.toCollection().first()).toMatchObject({ sets: 3, repsMin: 6, repsMax: 10 })
  })

  it('quitar una serie la borra de forma lógica', async () => {
    await changeSets(db, HACK, (s) => s, day1)
    await changeSets(db, HACK, (s) => s.slice(0, 2), later(1))
    expect((await getExercise(db, HACK))?.sets).toHaveLength(2)
    expect(await db.sets.count()).toBe(3)
  })

  it('cierra un entrenamiento olvidado con la hora de la última serie', async () => {
    await changeSets(db, HACK, confirm(0, 100, 10, later(20)), later(20))
    await closeStaleSession(db, later(60 * 14))
    expect((await db.sessions.toCollection().first())?.finishedAt).toBe(later(20).toISOString())
  })

  it('descarta un entrenamiento sin series hechas', async () => {
    await changeSets(db, HACK, (s) => s, day1)
    await finishSession(db, later(1))
    expect((await db.sessions.toCollection().first())?.deletedAt).not.toBeNull()
  })
})
