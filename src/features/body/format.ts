import { parseLocalDate } from '../../domain/week'
import { formatKg } from '../../ui/format'

const shortDate = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' })
const longDate = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })

export const formatShortDate = (date: string) => shortDate.format(parseLocalDate(date))
export const formatLongDate = (date: string) => longDate.format(parseLocalDate(date))

export const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals

export const roundTo = (value: number, step: number) => Math.round(value / step) * step

/** "+0,3", "−0,3" o "0". */
export function formatChange(value: number, decimals = 1): string {
  const rounded = round(value, decimals)
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${formatKg(Math.abs(rounded))}`
}
