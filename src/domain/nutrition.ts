import type { ActivityLevel, Goal, Profile, Sex } from '../db/schema'
import { localDate, parseLocalDate, weekStart } from './week'

/**
 * Peso corporal y objetivo de calorías (RF-50 y RF-51).
 *
 * Fuentes:
 * - Gasto en reposo: Mifflin, St Jeor y otros, Am J Clin Nutr 1990;51:241-247.
 *   En la mayoría de las personas acierta con un 10 % de error (Frankenfield y
 *   otros, J Am Diet Assoc 2005;105:775-789).
 * - Factores de actividad: los multiplicadores de uso habitual en nutrición
 *   deportiva (1,2 a 1,9). Son una convención, no parte del estudio de Mifflin,
 *   y son la mayor fuente de error: por eso existe el ajuste por tendencia.
 * - Proteína: 1,6 a 2,2 g/kg (Morton y otros, Br J Sports Med 2018;52:376-384).
 * - Superávit moderado y grasa mínima: Iraki y otros, Sports 2019;7(7):154.
 * - 7.700 kcal por kg: regla de Wishnofsky (1958). Es una aproximación.
 */

export type BodyData = Pick<Profile, 'heightCm' | 'birthDate' | 'sex' | 'activityLevel' | 'goal' | 'calorieAdjustment'>

export interface DatedWeight {
  date: string
  weightKg: number
}

export const LIMITS = {
  weightKg: { min: 30, max: 300 },
  heightCm: { min: 120, max: 230 },
  age: { min: 10, max: 100 },
} as const

export const inRange = (value: number | null, { min, max }: { min: number; max: number }): value is number =>
  value !== null && value >= min && value <= max

export const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
  very_high: 1.9,
}

const GOAL_ADJUSTMENT: Record<Goal, number> = { bulk: 0.1, maintain: 0, cut: -0.15 }

const ADULT_AGE = 18
const LOW_BMI = 18.5
const MAX_DEFICIT = 500
/** Piso habitual para una dieta sin seguimiento profesional. */
const MIN_CALORIES = 1200
const KCAL_PER_KG = 7700

export function ageOn(birthDate: string, today: Date): number {
  const birth = parseLocalDate(birthDate)
  const hadBirthday =
    today.getMonth() > birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate())
  return today.getFullYear() - birth.getFullYear() - (hadBirthday ? 0 : 1)
}

export const isAdult = (birthDate: string, today: Date) => ageOn(birthDate, today) >= ADULT_AGE

/** Gasto en reposo, en kcal por día. */
export function restingCalories(weightKg: number, heightCm: number, age: number, sex: Sex): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
}

export interface CaloriePlan {
  age: number
  resting: number
  factor: number
  /** Kcal que corrigen la fórmula según cómo cambió el peso. */
  adjustment: number
  /** Ya incluye el ajuste. */
  expenditure: number
  /** Puede no ser el elegido: con IMC bajo no se propone bajar de peso. */
  goal: Goal
  isLowBmi: boolean
  target: number
  /** El objetivo como rango, redondeado a 50 kcal. */
  low: number
  high: number
  /** Por debajo de esto la app no propone nada. */
  floor: number
  proteinG: number
  fatG: number
  carbsG: number
}

/** `null` para menores de 18: ni la fórmula ni los ajustes son adecuados para quien está creciendo. */
export function caloriePlan(body: BodyData, weightKg: number, today: Date): CaloriePlan | null {
  if (!isAdult(body.birthDate, today)) return null

  const age = ageOn(body.birthDate, today)
  const resting = restingCalories(weightKg, body.heightCm, age, body.sex)
  const factor = ACTIVITY_FACTOR[body.activityLevel]
  const estimated = resting * factor
  const adjustment = body.calorieAdjustment ?? 0
  const heightM2 = (body.heightCm / 100) ** 2
  const isLowBmi = weightKg / heightM2 < LOW_BMI
  const goal = isLowBmi && body.goal === 'cut' ? 'maintain' : body.goal

  // En alguien muy chico el gasto total puede no llegar al piso: ahí se propone mantener.
  // Sale de la fórmula y no del ajuste: si no, cada ajuste hacia abajo bajaría también el piso.
  const floor = Math.min(estimated, Math.max(resting, MIN_CALORIES, estimated - MAX_DEFICIT))
  const target = Math.max(floor, estimated * (1 + GOAL_ADJUSTMENT[goal]) + adjustment)
  const low = Math.ceil(Math.max(floor, target * 0.95) / 50) * 50
  const high = Math.max(low, Math.round((target * 1.05) / 50) * 50)

  // Con mucho peso corporal, contar gramos por cada kilo daría proteína de más.
  const referenceKg = Math.min(weightKg, 30 * heightM2)
  const proteinG = referenceKg * (goal === 'cut' ? 2 : 1.8)
  const fatG = Math.max(referenceKg * 0.8, (target * 0.2) / 9)
  const carbsG = Math.max(0, (target - proteinG * 4 - fatG * 9) / 4)

  return { age, resting, factor, adjustment, expenditure: estimated + adjustment, goal, isLowBmi, target, low, high, floor, proteinG, fatG, carbsG }
}

export interface WeekAverage {
  weekStart: string
  averageKg: number
  count: number
  /** Promedio de los días pesados, para ubicar el punto en el tiempo. */
  day: number
}

/** Días desde 1970. En UTC, para que un cambio de hora no altere las diferencias. */
export function dayNumber(date: string): number {
  const local = parseLocalDate(date)
  return Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / 86_400_000
}

const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/** Promedios de lunes a domingo, del más viejo al más nuevo. Omite las semanas sin datos. */
export function weeklyAverages(weights: DatedWeight[]): WeekAverage[] {
  const weeks = Map.groupBy(weights, (w) => weekStart(parseLocalDate(w.date)))
  return [...weeks]
    .map(([start, rows]) => ({
      weekStart: start,
      averageKg: average(rows.map((r) => r.weightKg)),
      count: rows.length,
      day: average(rows.map((r) => dayNumber(r.date))),
    }))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
}

/** Dejó de registrarlo: insistir cada semana sería una molestia. */
const FORGOTTEN_DAYS = 42

/** Si falta el de esta semana, para quien lo viene registrando. */
export function needsWeight(weights: DatedWeight[], today: Date): boolean {
  if (weights.length === 0) return false
  const last = weights.reduce((max, w) => (w.date > max ? w.date : max), '')
  return last < weekStart(today) && dayNumber(localDate(today)) - dayNumber(last) <= FORGOTTEN_DAYS
}

const TREND_WEEKS = 6
const MIN_WEEKS = 3
const MIN_DAYS = 14
const STALE_DAYS = 14

export type Trend =
  | { status: 'ready'; kgPerWeek: number }
  | { status: 'missing_weeks'; weeks: number }
  | { status: 'missing_days'; days: number }
  | { status: 'stale' }

/**
 * Ritmo de las últimas 6 semanas: pendiente de la recta que mejor sigue a los
 * promedios semanales. Usa todas las semanas y no solo la primera y la última,
 * que podrían ser justo las más raras.
 *
 * `since` descarta lo anterior a una fecha: los pesos previos a definir un
 * objetivo no dicen nada sobre ese objetivo.
 */
export function weightTrend(weights: DatedWeight[], today: Date, since = ''): Trend {
  const now = dayNumber(localDate(today))
  const from = dayNumber(weekStart(today)) - (TREND_WEEKS - 1) * 7
  const recent = weights.filter((w) => w.date >= since && dayNumber(w.date) >= from && dayNumber(w.date) <= now)
  const weeks = weeklyAverages(recent)
  const days = recent.map((w) => dayNumber(w.date))
  if (recent.length > 0 && now - Math.max(...days) > STALE_DAYS) return { status: 'stale' }
  if (weeks.length < MIN_WEEKS) return { status: 'missing_weeks', weeks: MIN_WEEKS - weeks.length }
  // Domingo, miércoles y lunes caen en 3 semanas, pero son solo 8 días.
  const span = Math.max(...days) - Math.min(...days)
  if (span < MIN_DAYS) return { status: 'missing_days', days: MIN_DAYS - span }

  const meanDay = average(weeks.map((w) => w.day))
  const meanKg = average(weeks.map((w) => w.averageKg))
  const covariance = weeks.reduce((sum, w) => sum + (w.day - meanDay) * (w.averageKg - meanKg), 0)
  const variance = weeks.reduce((sum, w) => sum + (w.day - meanDay) ** 2, 0)
  return { status: 'ready', kgPerWeek: (covariance / variance) * 7 }
}

/** Kilos por semana que corresponden a comer el objetivo. */
export const expectedRate = (plan: CaloriePlan) => ((plan.target - plan.expenditure) * 7) / KCAL_PER_KG

export type Adjustment =
  | { status: 'on_track' }
  | { status: 'add' | 'reduce'; kcal: number }
  /** Correspondería bajar, pero la app no propone comer menos que esto. */
  | { status: 'at_limit' }

const ADJUSTMENT_STEP = 150

/** Compara el ritmo real con el esperado. El paso es fijo y chico: el peso varía mucho por agua y comida. */
export function suggestAdjustment(plan: CaloriePlan, kgPerWeek: number, weightKg: number): Adjustment {
  const difference = kgPerWeek - expectedRate(plan)
  if (Math.abs(difference) <= weightKg * 0.002) return { status: 'on_track' }
  if (difference < 0) return { status: 'add', kcal: ADJUSTMENT_STEP }
  if (plan.isLowBmi) return { status: 'at_limit' }
  const kcal = Math.min(ADJUSTMENT_STEP, Math.floor((plan.target - plan.floor) / 50) * 50)
  return kcal > 0 ? { status: 'reduce', kcal } : { status: 'at_limit' }
}
