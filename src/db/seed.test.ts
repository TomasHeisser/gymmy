import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { searchText } from '../features/routines/labels'
import { matchesSearch } from '../domain/routine-edits'
import { GymmyDb, newRow } from './schema'
import { addNewExercises, seedIfEmpty } from './seed'

const now = new Date(2026, 11, 22, 18)
const later = new Date(2026, 11, 23, 18)
let db: GymmyDb

/** Una instalación hecha antes de que existieran las dominadas. */
beforeEach(async () => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
  await seedIfEmpty(db, now)
  await db.exercises.delete('seed-ex-pullUp')
})

it('suma los que faltan sin tocar los que están', async () => {
  await db.exercises.update('seed-ex-hack', { notes: 'asiento en 4' })
  const before = await db.exercises.toArray()
  await addNewExercises(db, later)
  expect(await db.exercises.get('seed-ex-pullUp')).toMatchObject({ name: 'Dominadas', equipment: 'bodyweight', createdAt: later.toISOString() })
  expect((await db.exercises.toArray()).filter((e) => e.id !== 'seed-ex-pullUp')).toEqual(before)
  await addNewExercises(db, later)
  expect(await db.exercises.count()).toBe(before.length + 1)
})

it('no repite uno que ya creaste con ese nombre', async () => {
  const hack = (await db.exercises.get('seed-ex-hack'))!
  await db.exercises.add({ ...hack, ...newRow(now), name: ' dominadas' })
  await addNewExercises(db, later)
  expect(await db.exercises.get('seed-ex-pullUp')).toBeUndefined()
})

it('uno borrado no vuelve', async () => {
  await db.exercises.update('seed-ex-dip', { deletedAt: now.toISOString() })
  await addNewExercises(db, later)
  expect((await db.exercises.get('seed-ex-dip'))?.deletedAt).not.toBeNull()
})

it('se encuentran con otros nombres', async () => {
  const found = async (query: string) => (await db.exercises.toArray()).filter((e) => matchesSearch(searchText(e), query)).map((e) => e.name)
  expect(await found('aperturas polea')).toEqual(['Cruce de poleas'])
  expect(await found('biceps barra w')).toEqual(['Curl de bíceps con barra W'])
})
