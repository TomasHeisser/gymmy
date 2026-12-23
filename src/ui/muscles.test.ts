import { expect, it } from 'vitest'
import type { Muscle } from '../domain/types'
import { isInGroup, MUSCLE_GROUPS, type MuscleGroup, MUSCLES } from './muscles'

it('cada músculo está en un solo grupo: ningún ejercicio queda fuera de los filtros', () => {
  const groups = Object.keys(MUSCLE_GROUPS) as MuscleGroup[]
  for (const muscle of Object.keys(MUSCLES) as Muscle[]) {
    expect(groups.filter((g) => isInGroup(muscle, g)), muscle).toHaveLength(1)
    expect(isInGroup(muscle, null)).toBe(true)
  }
})
