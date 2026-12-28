import { describe, expect, it } from 'vitest'
import { parseRoute, paths } from '../app/route'
import { parseLocalDate } from '../domain/week'
import { formatClock, formatKg, formatMoment, formatPlan, formatWeek, formatWeekday, parseNumber, formatSets } from './format'

it('acepta coma y punto decimal', () => {
  expect(parseNumber('17,5')).toBe(17.5)
  expect(parseNumber('22.5')).toBe(22.5)
  expect(parseNumber(' 60 ')).toBe(60)
})

it('rechaza lo que no es un peso', () => {
  for (const text of ['', '-5', 'abc', '1,2,3']) expect(parseNumber(text)).toBeNull()
})

it('muestra pesos y tiempos', () => {
  expect(formatKg(-17.5)).toBe('−17,5')
  expect(formatKg(-0)).toBe('0')
  expect(formatKg(22.5)).toBe('22,5')
  expect(formatClock(102)).toBe('1:42')
  expect(formatClock(-3)).toBe('0:00')
})

it('muestra la semana, también entre dos meses', () => {
  expect(formatWeek(parseLocalDate('2026-12-21'))).toBe('21 al 27 de diciembre')
  expect(formatWeek(parseLocalDate('2026-12-28'))).toBe('28 de diciembre al 3 de enero')
  expect(formatWeekday(parseLocalDate('2026-12-21'))).toBe('Lunes')
})

it('la ruta de un ejercicio va y vuelve', () => {
  expect(parseRoute(paths.exercise('seed-day-1-hack'))).toEqual({ name: 'exercise', id: 'seed-day-1-hack' })
  expect(parseRoute('')).toEqual({ name: 'today' })
})

describe('formatSets', () => {
  const set = (weightKg: number | null, reps: number, type: 'warmup' | 'working' | 'drop' = 'working') => ({ type, weightKg, reps })
  it('junta las series con el mismo peso', () => expect(formatSets([set(110, 10), set(110, 9), set(110, 8)])).toBe('110 kg × 10, 9, 8'))
  it('separa pesos distintos y nombra aproximaciones y drops', () =>
    expect(formatSets([set(20, 8, 'warmup'), set(40, 12), set(42.5, 10), set(20, 15, 'drop')])).toBe('aprox. 20 kg × 8 · 40 kg × 12 · 42,5 kg × 10 · drop 20 kg × 15'))
  it('muestra la ayuda y el fallo', () => {
    expect(formatSets([set(-17.5, 8), { ...set(-17.5, 6), toFailure: true }])).toBe('−17,5 kg × 8, 6 (fallo)')
  })
  it('sin lastre muestra solo las reps', () => expect(formatSets([set(0, 10), set(0, 8)])).toBe('10, 8 reps'))
})

it('el plan dice qué se hace hasta el fallo', () => {
  const plan = { sets: 3, repsMin: 8, repsMax: 12 }
  expect(formatPlan(plan)).toBe('3x 8-12')
  expect(formatPlan({ ...plan, failureGoal: 'last' })).toBe('3x 8-12 · última al fallo')
  expect(formatPlan({ ...plan, repsBySet: [12, 10, 8], failureGoal: 'all' })).toBe('3x 12, 10, 8 · al fallo')
})

it('la hora va de 0 a 24, sin «a. m.»', () => {
  expect(formatMoment(new Date(2026, 11, 28, 0, 5), 'long')).toMatch(/28 de diciembre de 2026.*\b0?0:05$/)
  expect(formatMoment(new Date(2026, 11, 28, 22, 31), 'short')).toMatch(/22:31$/)
})
