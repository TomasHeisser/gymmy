import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import type { BodyData } from '../domain/nutrition'
import {
  adjustCalories, deleteMeasurement, deleteWeight, getMeasurements, getProfile, getWeights, saveMeasurement, saveProfile, saveWeight,
} from './body'
import { GymmyDb } from './schema'

const monday = new Date(2026, 11, 21, 8)
const tuesday = new Date(2026, 11, 22, 8)
let db: GymmyDb

beforeEach(() => {
  db = new GymmyDb(`test-${crypto.randomUUID()}`)
})

it('guarda un solo peso por fecha, aunque se toque dos veces', async () => {
  await Promise.all([saveWeight(db, '2026-12-21', 80, monday), saveWeight(db, '2026-12-21', 80.4, monday)])
  await saveWeight(db, '2026-12-14', 79.5, monday)
  expect(await getWeights(db)).toMatchObject([{ date: '2026-12-14', weightKg: 79.5 }, { date: '2026-12-21', weightKg: 80.4 }])
})

it('corregir un peso conserva cuándo se creó', async () => {
  await saveWeight(db, '2026-12-21', 80, monday)
  await saveWeight(db, '2026-12-21', 81, tuesday)
  expect(await getWeights(db)).toMatchObject([{ weightKg: 81, createdAt: monday.toISOString(), updatedAt: tuesday.toISOString() }])
})

it('borrar es lógico y se puede volver a cargar ese día', async () => {
  await saveWeight(db, '2026-12-21', 80, monday)
  await deleteWeight(db, '2026-12-21', tuesday)
  expect(await getWeights(db)).toEqual([])
  expect(await db.bodyWeights.toArray()).toMatchObject([{ deletedAt: tuesday.toISOString(), updatedAt: tuesday.toISOString() }])

  await saveWeight(db, '2026-12-21', 82, tuesday)
  expect(await getWeights(db)).toMatchObject([{ weightKg: 82, deletedAt: null }])
})

it('guarda el perfil y no lo toca si no cambió', async () => {
  const data: BodyData = { heightCm: 180, birthDate: '1996-05-10', sex: 'male', activityLevel: 'moderate', goal: 'bulk' }
  expect(await getProfile(db)).toBeUndefined()
  await saveProfile(db, data, monday)
  await saveProfile(db, data, tuesday)
  expect(await getProfile(db)).toMatchObject({ ...data, updatedAt: monday.toISOString() })
  await saveProfile(db, { ...data, goal: 'cut' }, tuesday)
  expect(await getProfile(db)).toMatchObject({ goal: 'cut', createdAt: monday.toISOString(), updatedAt: tuesday.toISOString() })
})

it('muestra la última medida y la anterior', async () => {
  await saveMeasurement(db, 'waist', '2026-12-21', 81, monday)
  await saveMeasurement(db, 'waist', '2026-11-20', 82, monday)
  await saveMeasurement(db, 'waist', '2026-12-21', 81.5, monday)
  const [waist, neck] = await getMeasurements(db)
  expect(waist).toMatchObject({ type: 'waist', latest: { valueCm: 81.5 }, previous: { valueCm: 82 } })
  expect(neck).toEqual({ type: 'neck', latest: undefined, previous: undefined })

  await deleteMeasurement(db, 'waist', '2026-12-21', tuesday)
  expect((await getMeasurements(db))[0]).toMatchObject({ latest: { valueCm: 82 }, previous: undefined })
})

it('el ajuste de calorías se acumula, y se pierde si cambia lo que estima el gasto', async () => {
  const data = { heightCm: 170, birthDate: '2000-01-31', sex: 'male', activityLevel: 'light', goal: 'bulk' } as const
  await saveProfile(db, data, monday)
  await adjustCalories(db, 150, monday)
  await adjustCalories(db, 150, tuesday)
  expect(await getProfile(db)).toMatchObject({ calorieAdjustment: 300, updatedAt: tuesday.toISOString() })
  await saveProfile(db, { ...data, goal: 'cut' }, tuesday)
  expect((await getProfile(db))?.calorieAdjustment).toBe(300)
  await saveProfile(db, { ...data, goal: 'cut', activityLevel: 'high' }, tuesday)
  expect((await getProfile(db))?.calorieAdjustment).toBe(0)
  await adjustCalories(db, 150, tuesday)
  await adjustCalories(db, null, tuesday)
  expect((await getProfile(db))?.calorieAdjustment).toBe(0)
})
