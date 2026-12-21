const kg = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2, useGrouping: false })
const longDay = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric' })

const dayMonth = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' })
const weekday = new Intl.DateTimeFormat('es-AR', { weekday: 'long' })
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** AAAA-MM-DD como fecha local; `new Date(texto)` la tomaría en UTC. */
export function parseLocalDate(text: string): Date {
  const [year = 0, month = 1, day = 1] = text.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const formatWeekday = (date: Date) => capitalize(weekday.format(date))

export function formatWeek(monday: Date): string {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  const start = monday.getMonth() === sunday.getMonth() ? monday.getDate() : dayMonth.format(monday)
  return `${start} al ${dayMonth.format(sunday)}`
}

export const formatKg = (value: number) => kg.format(value)

export function formatDay(date: Date): string {
  const text = longDay.format(date).replace(',', '')
  return capitalize(text)
}

export const formatPlan = (p: { sets: number; repsMin: number; repsMax: number }) => `${p.sets}x ${p.repsMin}-${p.repsMax}`

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, totalSeconds)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** Acepta coma o punto. `null` si está vacío o no es un número válido. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(',', '.')
  if (!/^\d+(\.\d*)?$/.test(clean)) return null
  return Number(clean)
}
