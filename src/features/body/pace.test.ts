import { expect, it } from 'vitest'
import type { Goal, Profile } from '../../db/schema'
import { addDays } from '../../domain/metrics'
import { bodyStatus } from './pace'

const now = new Date(2026, 1, 9, 10)
const profile = (goal: Goal, updatedAt = '2026-01-01T12:00:00.000Z') =>
  ({ heightCm: 175, birthDate: '1995-05-05', sex: 'male', activityLevel: 'moderate', goal, updatedAt }) as Profile
/** Un peso por semana, los últimos `count` lunes. */
const weights = (perWeek: number, count = 6) =>
  Array.from({ length: count }, (_, i) => ({ date: addDays('2026-02-09', (i - count + 1) * 7), weightKg: 72 + i * perWeek }))
const title = (goal: Goal, perWeek: number) => bodyStatus(weights(perWeek), profile(goal), now).title

it('dice si el ritmo es el buscado', () => {
  expect(title('maintain', 0)).toBe('Vas al ritmo que buscás')
  expect(title('maintain', 0.4)).toBe('Estás subiendo y buscás mantener')
  expect(title('bulk', 0)).toBe('Subís más lento de lo que buscás')
  expect(title('bulk', -0.3)).toBe('Estás bajando y buscás subir')
  expect(title('bulk', 0.9)).toBe('Subís más rápido de lo que buscás')
  expect(title('cut', 0.3)).toBe('Estás subiendo y buscás bajar')
  expect(title('cut', -1.2)).toBe('Bajás más rápido de lo que buscás')
})

it('sin objetivo, o recién cambiado, cuenta solo la tendencia', () => {
  expect(bodyStatus(weights(0.2), undefined, now)).toMatchObject({ title: 'Subís 0,2 kg por semana', plan: null, adjustment: null })
  expect(bodyStatus(weights(0), undefined, now).title).toBe('Tu peso se mantiene')
  expect(bodyStatus(weights(-0.2), profile('cut', '2026-02-08T12:00:00.000Z'), now)).toMatchObject({ title: 'Bajás 0,2 kg por semana', adjustment: null })
})

it('sin datos suficientes lo dice, y qué falta', () => {
  expect(bodyStatus([], undefined, now).weightKg).toBeNull()
  expect(bodyStatus(weights(0.2, 2), undefined, now).detail).toBe('Falta 1 semana con al menos un peso.')
  expect(bodyStatus([{ date: '2026-01-10', weightKg: 72 }], undefined, now).title).toBe('Falta un peso reciente')
})
