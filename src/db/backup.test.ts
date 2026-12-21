import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { exportBackup, importInitialWeights, parseFile, restoreBackup } from './backup'
import { GymmyDb } from './schema'
import { seedIfEmpty } from './seed'
import { changeSets, finishSession, getExercise } from './workouts'

const HACK = 'seed-day-1-hack'
let db: GymmyDb

const newDb = async () => {
  const fresh = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(fresh)
  return fresh
}
const weights = (list: object[]) => JSON.stringify({ app: 'gymmy', type: 'initial-weights', weights: list })

beforeEach(async () => {
  db = await newDb()
  await changeSets(db, HACK, (sets) => sets.map((s) => ({ ...s, weightKg: 100, reps: 8, completedAt: '2026-12-21T12:00:00Z' })))
  await finishSession(db)
})

it('exportar e importar en otro dispositivo deja los mismos datos', async () => {
  const now = new Date()
  const original = await exportBackup(db, now)
  const other = await newDb()
  const file = parseFile(other, JSON.stringify(original))
  if (file.type !== 'backup') throw new Error('tipo inesperado')
  await restoreBackup(other, file)
  expect(await exportBackup(other, now)).toEqual(original)
  expect((await getExercise(other, HACK))?.sets[0]?.weightKg).toBe(100)
})

it('rechaza archivos dañados o ajenos con un mensaje claro', async () => {
  expect(() => parseFile(db, '{')).toThrow('JSON válido')
  expect(() => parseFile(db, '{"app":"otra"}')).toThrow('no es de Gymmy')
  const backup = await exportBackup(db)
  expect(() => parseFile(db, JSON.stringify({ ...backup, version: 99 }))).toThrow('otra versión')
  expect(() => parseFile(db, JSON.stringify({ ...backup, tables: { ...backup.tables, sets: undefined } }))).toThrow('sets')
})

it('acepta un backup de la versión 1', async () => {
  const { tables, ...rest } = await exportBackup(db)
  const { profile: _p, bodyWeights: _w, bodyMeasurements: _m, ...oldTables } = tables
  const routineExercises = tables.routineExercises!.map((row) => {
    const { supersetGroup: _s, ...old } = row as typeof row & { supersetGroup: unknown }
    return old
  })
  const file = parseFile(db, JSON.stringify({ ...rest, version: 1, tables: { ...oldTables, routineExercises } }))
  if (file.type !== 'backup') throw new Error('tipo inesperado')
  await restoreBackup(db, file)
  expect(await db.bodyWeights.count()).toBe(0)
  expect((await db.routineExercises.get(HACK))?.supersetGroup).toBeNull()
  expect((await getExercise(db, HACK))?.sets[0]?.weightKg).toBe(100)
})

it('si la importación falla a la mitad, conserva los datos anteriores', async () => {
  const before = await exportBackup(db, new Date(0))
  const broken = structuredClone(before)
  broken.tables.sets = [broken.tables.sets![0]!, broken.tables.sets![0]!]
  await expect(restoreBackup(db, broken)).rejects.toThrow()
  expect(await exportBackup(db, new Date(0))).toEqual(before)
})

it('carga pesos iniciales e informa los que no encuentra', async () => {
  const file = parseFile(db, weights([{ day: 'lower', exercise: 'Curl femoral camilla', kg: 32.5 }, { day: 'Lower', exercise: 'Otro', kg: 1 }]))
  if (file.type !== 'initial-weights') throw new Error('tipo inesperado')
  expect(await importInitialWeights(db, file)).toEqual({ loaded: 1, missing: ['Otro (Lower)'] })
  const state = await getExercise(db, 'seed-day-1-legCurl')
  expect(state?.prefill.source).toBe('initial')
  expect(state?.sets[0]).toMatchObject({ weightKg: 32.5, reps: 12 })
})
