import type { Profile } from '../../db/schema'
import { type Adjustment, type CaloriePlan, caloriePlan, type DatedWeight, expectedRate, isAdult, suggestAdjustment, weeklyAverages, weightTrend } from '../../domain/nutrition'
import { localDate } from '../../domain/week'
import { formatChange } from './format'

export interface BodyStatus {
  /** Promedio de la última semana con datos. */
  weightKg: number | null
  plan: CaloriePlan | null
  adjustment: Adjustment | null
  title: string
  detail: string
}

/** Lo primero que se lee en Cuerpo: si el peso va hacia donde se quiere, en palabras. */
export function bodyStatus(weights: DatedWeight[], profile: Profile | undefined, now: Date): BodyStatus {
  const weightKg = weeklyAverages(weights).at(-1)?.averageKg ?? null
  const plan = profile && weightKg !== null && isAdult(profile.birthDate, now) ? caloriePlan(profile, weightKg, now) : null
  const base = { weightKg, plan, adjustment: null }
  if (weightKg === null) return { ...base, title: '¿Tu peso va hacia donde querés?', detail: 'Con un peso por semana, en tres semanas lo vas a ver acá.' }

  // Cualquier cambio en el perfil cambia el objetivo: se mide desde ahí.
  const own = plan && profile ? weightTrend(weights, now, localDate(new Date(profile.updatedAt))) : null
  if (plan && own?.status === 'ready') {
    const adjustment = suggestAdjustment(plan, own.kgPerWeek, weightKg)
    return {
      ...base, adjustment, title: describePace(plan, adjustment, own.kgPerWeek),
      detail: `Tu ritmo: ${formatChange(own.kgPerWeek, 2)} kg por semana. Esperado: ${formatChange(expectedRate(plan), 2)}.`,
    }
  }

  const trend = weightTrend(weights, now)
  switch (trend.status) {
    case 'ready': {
      const rate = formatChange(Math.abs(trend.kgPerWeek)).replace('+', '')
      return {
        ...base, title: rate === '0' ? 'Tu peso se mantiene' : `${trend.kgPerWeek > 0 ? 'Subís' : 'Bajás'} ${rate} kg por semana`,
        detail: plan ? 'Para compararlo con tu objetivo faltan semanas desde tu último cambio de datos.' : 'Según las últimas 6 semanas.',
      }
    }
    case 'stale': return { ...base, title: 'Falta un peso reciente', detail: 'Con uno de esta semana vas a volver a ver tu ritmo.' }
    case 'missing_weeks': return { ...base, title: 'Todavía no se ve tu ritmo', detail: `${trend.weeks === 1 ? 'Falta 1 semana' : `Faltan ${trend.weeks} semanas`} con al menos un peso.` }
    case 'missing_days': return { ...base, title: 'Todavía no se ve tu ritmo', detail: `${trend.days === 1 ? 'Falta 1 día' : `Faltan ${trend.days} días`} para tener datos suficientes.` }
  }
}

function describePace({ goal }: CaloriePlan, adjustment: Adjustment, kgPerWeek: number): string {
  if (adjustment.status === 'on_track') return 'Vas al ritmo que buscás'
  const isBelow = adjustment.status === 'add'
  switch (goal) {
    case 'maintain': return isBelow ? 'Estás bajando y buscás mantener' : 'Estás subiendo y buscás mantener'
    case 'bulk':
      if (!isBelow) return 'Subís más rápido de lo que buscás'
      return kgPerWeek < 0 ? 'Estás bajando y buscás subir' : 'Subís más lento de lo que buscás'
    case 'cut':
      if (isBelow) return 'Bajás más rápido de lo que buscás'
      return kgPerWeek > 0 ? 'Estás subiendo y buscás bajar' : 'Bajás más lento de lo que buscás'
  }
}
