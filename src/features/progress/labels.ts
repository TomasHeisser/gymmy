import type { Track, Trend, WorkoutStatus } from '../../domain/metrics'
import { parseLocalDate } from '../../domain/week'

export const STATUS_LABEL: Record<WorkoutStatus, string> = { normal: '', bad_day: 'Día malo', deload: 'Descarga' }

const whole = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })
const signed = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })
const shortDate = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' })
const fullDate = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })

export const formatWhole = (value: number) => whole.format(value)
export const formatDecimal = (value: number) => oneDecimal.format(value)
export const formatChange = (pct: number) => `${signed.format(pct)} %`
export const formatShortDate = (date: string) => shortDate.format(parseLocalDate(date))
/** «21 dic 2026»: sin los «de», entra en una columna del iPhone. */
export const formatFullDate = (date: string) => fullDate.format(parseLocalDate(date)).replaceAll(' de ', ' ')
export const plural = (count: number, one: string, many: string) => `${formatDecimal(count)} ${count === 1 ? one : many}`

/** El gimnasio solo se nombra si el ejercicio tiene historiales en más de uno. */
export function gymOf(track: Track, tracks: Track[], gymNames: Map<string, string>): string | null {
  const isSplit = tracks.some((t) => t !== track && t.exercise.id === track.exercise.id)
  return isSplit && track.gymId ? gymNames.get(track.gymId) ?? 'Otro gimnasio' : null
}

export const trackName = (track: Track, tracks: Track[], gymNames: Map<string, string>) =>
  [track.exercise.name, gymOf(track, tracks, gymNames)].filter(Boolean).join(' · ')

export function describeTrend(trend: Trend): string {
  if (trend.kind === 'insufficient') return `${trend.missing === 1 ? 'Falta' : 'Faltan'} ${plural(trend.missing, 'entrenamiento', 'entrenamientos')} para ver la tendencia`
  if (trend.kind === 'steady') return 'Estable'
  return `${trend.kind === 'up' ? '↑' : '↓'} ${formatChange(trend.changePct)}`
}
