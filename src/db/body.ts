import { alive, type BodyMeasurement, type BodyWeight, type GymmyDb, newRow, type Profile, PROFILE_ID } from './schema'

export const MEASUREMENTS = ['waist', 'neck', 'chest', 'arm', 'thigh'] as const
export type MeasurementType = (typeof MEASUREMENTS)[number]

// La fecha va en el id: así no puede haber dos registros del mismo día, tampoco
// si se cargan sin conexión en dos dispositivos y después se sincronizan.
const weightId = (date: string) => `weight-${date}`
const measurementId = (type: MeasurementType, date: string) => `measurement-${type}-${date}`

const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)

/** Del más viejo al más nuevo. */
export async function getWeights(db: GymmyDb): Promise<BodyWeight[]> {
  return (await db.bodyWeights.filter(alive).toArray()).sort(byDate)
}

/** Guarda el peso de un día; si ya había uno, lo reemplaza. */
export async function saveWeight(db: GymmyDb, date: string, weightKg: number, now = new Date()): Promise<void> {
  await db.transaction('rw', db.bodyWeights, async () => {
    const row = newRow(now, weightId(date))
    const old = await db.bodyWeights.get(row.id)
    await db.bodyWeights.put({ ...row, createdAt: old?.createdAt ?? row.createdAt, date, weightKg })
  })
}

export async function deleteWeight(db: GymmyDb, date: string, now = new Date()): Promise<void> {
  const at = now.toISOString()
  await db.bodyWeights.update(weightId(date), { deletedAt: at, updatedAt: at })
}

export type ProfileData = Pick<Profile, 'heightCm' | 'birthDate' | 'sex' | 'activityLevel' | 'goal'>

export async function getProfile(db: GymmyDb): Promise<Profile | undefined> {
  const profile = await db.profile.get(PROFILE_ID)
  return profile && alive(profile) ? profile : undefined
}

/**
 * Si no cambió nada, no escribe: `updatedAt` indica desde cuándo rige el
 * objetivo de calorías, y el ajuste por tendencia solo mira los pesos posteriores.
 */
export async function saveProfile(db: GymmyDb, data: ProfileData, now = new Date()): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const old = await getProfile(db)
    const keys = Object.keys(data) as (keyof ProfileData)[]
    if (old && keys.every((key) => old[key] === data[key])) return
    const row = newRow(now, PROFILE_ID)
    await db.profile.put({ ...row, createdAt: old?.createdAt ?? row.createdAt, ...data })
  })
}

export interface MeasurementSummary {
  type: MeasurementType
  latest: BodyMeasurement | undefined
  previous: BodyMeasurement | undefined
}

export async function getMeasurements(db: GymmyDb): Promise<MeasurementSummary[]> {
  const rows = (await db.bodyMeasurements.filter(alive).toArray()).sort(byDate)
  return MEASUREMENTS.map((type) => {
    const own = rows.filter((r) => r.type === type)
    return { type, latest: own.at(-1), previous: own.at(-2) }
  })
}

export async function saveMeasurement(db: GymmyDb, type: MeasurementType, date: string, valueCm: number, now = new Date()): Promise<void> {
  await db.transaction('rw', db.bodyMeasurements, async () => {
    const row = newRow(now, measurementId(type, date))
    const old = await db.bodyMeasurements.get(row.id)
    await db.bodyMeasurements.put({ ...row, createdAt: old?.createdAt ?? row.createdAt, type, date, valueCm })
  })
}

export async function deleteMeasurement(db: GymmyDb, type: MeasurementType, date: string, now = new Date()): Promise<void> {
  const at = now.toISOString()
  await db.bodyMeasurements.update(measurementId(type, date), { deletedAt: at, updatedAt: at })
}
