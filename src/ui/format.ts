import type { FailureGoal } from '../domain/types'

const kg = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2, useGrouping: false })
const longDay = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric' })

const dayMonth = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' })
const weekday = new Intl.DateTimeFormat('es-AR', { weekday: 'long' })
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const formatWeekday = (date: Date) => capitalize(weekday.format(date))

export function formatWeek(monday: Date): string {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  const start = monday.getMonth() === sunday.getMonth() ? monday.getDate() : dayMonth.format(monday)
  return `${start} al ${dayMonth.format(sunday)}`
}

/** Con el signo menos tipográfico: la ayuda en dominadas y fondos va en negativo. `+ 0` evita «−0». */
export const formatKg = (value: number) => kg.format(value + 0).replace('-', '−')

export function formatDay(date: Date): string {
  const text = longDay.format(date).replace(',', '')
  return capitalize(text)
}

export const formatDays = (n: number) => (n === 1 ? '1 día' : `${n} días`)

interface FormattablePlan { sets: number; repsMin: number; repsMax: number; repsBySet?: number[] | null; failureGoal?: FailureGoal | null }
const GOAL = { last: ' · última al fallo', all: ' · al fallo' }

export const formatPlan = (p: FormattablePlan) =>
  `${p.sets}x ${p.repsBySet?.join(', ') ?? `${p.repsMin}-${p.repsMax}`}${p.failureGoal ? GOAL[p.failureGoal] : ''}`

type FormattableSet = { type: 'warmup' | 'working' | 'drop'; weightKg: number | null; reps: number | null; toFailure?: boolean }
const PREFIX = { warmup: 'aprox. ', working: '', drop: 'drop ' }

export const formatReps = (reps: number | string, toFailure?: boolean) => `${reps}${toFailure ? ' (fallo)' : ''}`

/** Series hechas en un renglón: "110 kg × 10, 9, 8 (fallo)". Las seguidas con el mismo peso van juntas. */
export function formatSets(sets: FormattableSet[]): string {
  const groups: { label: string; reps: string[] }[] = []
  for (const { type, weightKg, reps, toFailure } of sets) {
    const done = formatReps(reps ?? 0, toFailure)
    const label = `${PREFIX[type]}${weightKg ? `${formatKg(weightKg)} kg × ` : ''}`
    const last = groups.at(-1)
    if (last?.label === label) last.reps.push(done)
    else groups.push({ label, reps: [done] })
  }
  return groups.map((g) => `${g.label}${g.reps.join(', ')}${g.label.includes('×') ? '' : ' reps'}`).join(' · ')
}

/** Día y hora, de 0 a 24: con «a. m.» al final, el punto de la oración queda doble. */
export function formatMoment(date: Date, dateStyle: 'short' | 'long'): string {
  return date.toLocaleString('es-AR', { dateStyle, timeStyle: 'short', hourCycle: 'h23' })
}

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
