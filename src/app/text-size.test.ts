import { expect, it } from 'vitest'
import { scaleOf } from './text-size'

it('con el tamaño de fábrica no cambia nada; con otro, sigue la proporción hasta el doble', () => {
  expect(scaleOf(17)).toBe(1)
  expect(scaleOf(23)).toBeCloseTo(1.35, 2)
  expect(scaleOf(14)).toBeCloseTo(0.82, 2)
  expect(scaleOf(53)).toBe(2)
})
