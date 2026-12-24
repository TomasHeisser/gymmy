import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { searchText } from '../features/routines/labels'
import { matchesSearch, normalizeText } from '../domain/routine-edits'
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
  expect(await db.exercises.get('seed-ex-pullUp')).toMatchObject({ name: 'Dominadas pronas', equipment: 'bodyweight', createdAt: later.toISOString() })
  expect((await db.exercises.toArray()).filter((e) => e.id !== 'seed-ex-pullUp')).toEqual(before)
  await addNewExercises(db, later)
  expect(await db.exercises.count()).toBe(before.length + 1)
})

it('no repite uno que ya creaste con ese nombre', async () => {
  const hack = (await db.exercises.get('seed-ex-hack'))!
  await db.exercises.add({ ...hack, ...newRow(now), name: ' dominadas pronas' })
  await addNewExercises(db, later)
  expect(await db.exercises.get('seed-ex-pullUp')).toBeUndefined()
})

it('ninguno repite nombre: en Hoy no se sabría cuál es cuál', async () => {
  const names = (await db.exercises.toArray()).map((e) => normalizeText(e.name))
  expect(new Set(names).size).toBe(names.length)
})

it('uno borrado no vuelve', async () => {
  await db.exercises.update('seed-ex-dip', { deletedAt: now.toISOString() })
  await addNewExercises(db, later)
  expect((await db.exercises.get('seed-ex-dip'))?.deletedAt).not.toBeNull()
})

it('se encuentran con otros nombres', async () => {
  const found = async (query: string) => (await db.exercises.toArray()).filter((e) => matchesSearch(searchText(e), query)).map((e) => e.name)
  expect(await found('aperturas polea')).toEqual(['Cruce de poleas', 'Cruce de poleas bajo a alto'])
  expect(await found('press de banca')).toEqual(['Press plano con barra'])
  expect(await found('vuelos posteriores')).toEqual(['Vuelos posteriores con mancuernas'])
  expect(await found('pajaros')).toEqual(['Vuelos posteriores con mancuernas'])
  expect(await found('hombro mancuernas')).toEqual(['Vuelos laterales con mancuernas', 'Press de hombros con mancuernas', 'Vuelos posteriores con mancuernas'])
  expect(await found('zancadas')).toEqual(['Estocadas con mancuernas'])
  expect(await found('biceps barra w')).toEqual(['Curl de bíceps con barra W'])
})

describe('los que cambiaron de nombre', () => {
  const FLY = 'seed-ex-cableFly'
  const nameOf = async (id: string) => (await db.exercises.get(id))?.name
  /** Como quedó en los dispositivos que ya tenían la app. */
  beforeEach(async () => {
    await db.exercises.update(FLY, { name: 'Cruce de poleas' })
    await db.exercises.bulkDelete(['seed-ex-cableCross', 'seed-ex-chinUp'])
  })

  it('conservan el id y liberan el nombre para el nuevo', async () => {
    await addNewExercises(db, later)
    expect(await nameOf(FLY)).toBe('Cruce de poleas bajo a alto')
    expect(await nameOf('seed-ex-cableCross')).toBe('Cruce de poleas')
    expect(await nameOf('seed-ex-chinUp')).toBe('Dominadas supinas')
    expect((await db.routineExercises.get('seed-day-2-cableFly'))?.exerciseId).toBe(FLY)
  })

  it('no pisan el resto de los datos ni un cambio más nuevo del otro dispositivo', async () => {
    const before = (await db.exercises.get(FLY))!
    await db.exercises.update(FLY, { notes: 'polea en 3' })
    await addNewExercises(db, later)
    const after = await db.exercises.get(FLY)
    expect(after).toEqual({ ...before, name: 'Cruce de poleas bajo a alto', notes: 'polea en 3', updatedAt: new Date(now.getTime() + 1).toISOString() })
    await addNewExercises(db, later)
    expect(await db.exercises.get(FLY)).toEqual(after)
  })

  it('respetan el nombre que elegiste', async () => {
    await db.exercises.update(FLY, { name: 'Mi cruce' })
    await addNewExercises(db, later)
    expect(await nameOf(FLY)).toBe('Mi cruce')
    await db.exercises.update(FLY, { name: 'Cruce de poleas', updatedAt: '2027-03-01T12:00:00.000Z' })
    await addNewExercises(db, later)
    expect(await nameOf(FLY)).toBe('Cruce de poleas')
  })
})
