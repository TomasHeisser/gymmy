import { expect, it } from 'vitest'
import { parseRoute, paths } from '../app/route'
import { parseLocalDate } from '../domain/week'
import { formatClock, formatKg, formatWeek, formatWeekday, parseNumber } from './format'

it('acepta coma y punto decimal', () => {
  expect(parseNumber('17,5')).toBe(17.5)
  expect(parseNumber('22.5')).toBe(22.5)
  expect(parseNumber(' 60 ')).toBe(60)
})

it('rechaza lo que no es un peso', () => {
  for (const text of ['', '-5', 'abc', '1,2,3']) expect(parseNumber(text)).toBeNull()
})

it('muestra pesos y tiempos', () => {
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
