import { expect, it } from 'vitest'
import { applyDeload, deloadWeight, suggestDeload } from './deload'
import type { SetType } from './types'

const set = (weightKg: number | null, type: SetType = 'working', completedAt: string | null = null) => ({ type, weightKg, reps: 10, completedAt })
const kilos = (sets: { weightKg: number | null }[]) => sets.map((s) => s.weightKg)

it.each([[100, 2.5, 90], [22.5, 2.5, 20], [12.5, 2.5, 10], [47, 5, 40], [10, 2.5, 10], [1, 2.5, 1], [0, 2.5, 0], [-20, 2.5, -22.5], [-2.5, 2.5, -2.5]])(
  '%d kg con escalón de %d baja a %d', (weight, step, expected) => expect(deloadWeight(weight, step)).toBe(expected))

it('baja efectivas y drops sin confirmar, y conserva las reps', () => {
  const sets = [set(50, 'warmup'), set(100, 'working', '2026-12-21T12:00:00Z'), set(100), set(50, 'drop'), set(null)]
  const result = applyDeload(sets, [set(50, 'warmup'), set(100), set(100), set(50, 'drop')], 2.5)
  expect(kilos(result)).toEqual([50, 100, 90, 45, null])
  expect(result[2]?.reps).toBe(10)
})

it('aceptar dos veces no baja dos veces', () => {
  const reference = [set(100), set(90)]
  const once = applyDeload(reference, reference, 2.5)
  expect(kilos(once)).toEqual([90, 80])
  expect(applyDeload(once, reference, 2.5)).toEqual(once)
})

it('no sube un peso que ya se bajó a mano', () => expect(kilos(applyDeload([set(70)], [set(100)], 2.5))).toEqual([70]))

it('propone solo si hay algo para bajar', () => {
  expect(suggestDeload([set(100)], [set(100)], 2.5)).toBe(90)
  expect(suggestDeload([set(90)], [set(100)], 2.5)).toBeNull()
  expect(suggestDeload([set(10)], [set(10)], 2.5)).toBeNull()
  expect(suggestDeload([set(null)], [set(null)], 2.5)).toBeNull()
})
