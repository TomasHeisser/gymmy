import { describe, expect, it } from 'vitest'
import { advise } from './advice'
import type { SetValues } from './types'

const sets = (weightKg: number, ...reps: number[]): SetValues[] => reps.map((r) => ({ type: 'working', weightKg, reps: r }))
const plan = { sets: 3, repsMin: 8, repsMax: 12 }
const bar = { weightStepKg: 2.5, equipment: 'barbell' as const }
const dumbbell = { weightStepKg: 2.5, equipment: 'dumbbell' as const }

describe('RN-04 · cuándo cambiar el peso', () => {
  const top = sets(40, 12, 12, 10)

  it('una sola vez en el tope pide confirmarlo', () => {
    expect(advise([top], plan, bar)).toEqual({ kind: 'confirm', weightKg: 42.5 })
    expect(advise([top, sets(40, 11, 10, 9)], plan, bar)).toMatchObject({ kind: 'confirm' })
  })
  it('dos veces seguidas con el mismo peso, sube', () => {
    expect(advise([top, sets(40, 12, 12, 11)], plan, bar)).toEqual({ kind: 'raise', reason: 'twice', weightKg: 42.5 })
    expect(advise([top, sets(37.5, 12, 12, 11)], plan, bar)).toMatchObject({ kind: 'confirm' })
  })
  it('con dos reps de sobra en las dos primeras, sube sin esperar', () => {
    expect(advise([sets(40, 14, 14, 11)], plan, bar)).toEqual({ kind: 'raise', reason: 'spare', weightKg: 42.5 })
    expect(advise([sets(40, 15, 12, 11)], plan, bar)).toMatchObject({ kind: 'confirm' })
  })
  it('mandan las dos primeras, con el mismo peso y sin contar drops', () => {
    expect(advise([sets(40, 12, 11, 10)], plan, bar)).toBeNull()
    expect(advise([[...sets(40, 12), ...sets(35, 12)]], plan, bar)).toBeNull()
    expect(advise([[...sets(40, 12), { type: 'drop', weightKg: 40, reps: 12 }]], plan, bar)).toBeNull()
    expect(advise([sets(40, 12)], { ...plan, sets: 1 }, bar)).toMatchObject({ kind: 'confirm' })
    expect(advise([], plan, bar)).toBeNull()
  })

  describe('si el escalón es grande para ese peso', () => {
    const light = { sets: 3, repsMin: 10, repsMax: 15 }
    it('primero pide más reps, aunque ya haya llegado dos veces', () => {
      const once = sets(10, 15, 15, 14)
      expect(advise([once, once], light, dumbbell)).toEqual({ kind: 'moreReps', weightKg: 12.5, reps: 20 })
      expect(advise([sets(10, 20, 20, 16)], light, dumbbell)).toMatchObject({ kind: 'raise', weightKg: 12.5 })
    })
    it('con peso corporal no cuenta: el escalón se suma al cuerpo', () => {
      const body = { weightStepKg: 2.5, equipment: 'bodyweight' as const }
      expect(advise([sets(5, 15, 15), sets(5, 15, 15)], light, body)).toMatchObject({ kind: 'raise', weightKg: 7.5 })
      expect(advise([sets(0, 15, 15), sets(0, 15, 15)], light, body)).toMatchObject({ kind: 'raise', weightKg: 2.5 })
      expect(advise([sets(-20, 15, 15), sets(-20, 15, 15)], light, body)).toMatchObject({ kind: 'raise', weightKg: -17.5 })
    })
  })

  describe('después de subir', () => {
    const short = sets(42.5, 7, 6, 5)
    it('dos veces debajo del mínimo propone volver a lo que salía', () =>
      expect(advise([short, short, top], plan, bar)).toEqual({ kind: 'lower', weightKg: 40, sets: top }))
    it('una sola vez, o sin un peso menor antes, sigue igual', () => {
      expect(advise([short, top], plan, bar)).toBeNull()
      expect(advise([short, short], plan, bar)).toBeNull()
      expect(advise([short, short, sets(45, 6, 5, 5), top], plan, bar)).toBeNull()
    })
  })

  describe('con reps por serie', () => {
    const bySet = { sets: 4, repsMin: 10, repsMax: 12, repsBySet: [12, 11, 11, 10] }
    const pyramid = [...sets(40, 12), ...sets(45, 11), ...sets(50, 11), ...sets(55, 10)]
    it('cuenta si todas llegaron a la suya, aunque cambie el peso', () => {
      expect(advise([pyramid], bySet, bar)).toEqual({ kind: 'confirm', weightKg: 42.5 })
      expect(advise([pyramid, pyramid], bySet, bar)).toEqual({ kind: 'raise', reason: 'twice', weightKg: 42.5 })
    })
    it('si una quedó corta o faltó, sigue igual', () => {
      expect(advise([[...pyramid.slice(0, 3), ...sets(55, 9)]], bySet, bar)).toBeNull()
      expect(advise([pyramid.slice(0, 3)], bySet, bar)).toBeNull()
    })
  })
})
