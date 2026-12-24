import { describe, expect, it } from 'vitest'
import { autoClose } from './auto-close'
import { improvement, pendingRaise, suggestWeight, unusualFrom } from './progression'
import type { SetValues } from './types'
import { localDate, monthDays, nextDay, pendingExercises, weekStart } from './week'

const sets = (weightKg: number, ...reps: number[]): SetValues[] => reps.map((r) => ({ type: 'working', weightKg, reps: r }))
const plan = { sets: 3, repsMin: 8, repsMax: 12 }

describe('RN-04 · subir peso', () => {
  it('sugiere subir con 13-12-10', () => expect(suggestWeight(sets(60, 13, 12, 10), plan, 2.5)).toBe(62.5))
  it('no sugiere con 12-11-10', () => expect(suggestWeight(sets(60, 12, 11, 10), plan, 2.5)).toBeNull())
  it('no sugiere si las series tienen distinto peso', () =>
    expect(suggestWeight([...sets(60, 12), ...sets(55, 12)], plan, 2.5)).toBeNull())
  it('no cuenta un drop como segunda serie', () =>
    expect(suggestWeight([...sets(10, 20), { type: 'drop', weightKg: 10, reps: 20 }], plan, 2.5)).toBeNull())
  it('con una sola serie planeada alcanza esa', () =>
    expect(suggestWeight(sets(60, 12), { ...plan, sets: 1 }, 2.5)).toBe(62.5))
  it('sin historial no sugiere', () => expect(suggestWeight([], plan, 2.5)).toBeNull())

  describe('con reps por serie', () => {
    const bySet = { sets: 4, repsMin: 10, repsMax: 12, repsBySet: [12, 11, 11, 10] }
    const open = (weights: number[]) => weights.map((weightKg) => ({ type: 'working' as const, weightKg, reps: 10, completedAt: null }))
    const pyramid = [...sets(40, 12), ...sets(45, 11), ...sets(50, 11), ...sets(55, 10)]
    it('sugiere si cada serie llegó a la suya, aunque cambie el peso', () => expect(suggestWeight(pyramid, bySet, 2.5)).toBe(42.5))
    it('no sugiere si una quedó corta', () => expect(suggestWeight([...pyramid.slice(0, 3), ...sets(55, 9)], bySet, 2.5)).toBeNull())
    it('no sugiere si faltó una', () => expect(suggestWeight(pyramid.slice(0, 3), bySet, 2.5)).toBeNull())
    it('deja de ofrecerlo una vez aceptado, también con peso descendente', () => {
      const falling = [...sets(50, 12), ...sets(45, 11), ...sets(40, 11), ...sets(35, 10)]
      expect(pendingRaise(open([50, 45, 40, 35]), falling, bySet, 2.5)).toBe(52.5)
      expect(pendingRaise(open([52.5, 47.5, 42.5, 37.5]), falling, bySet, 2.5)).toBeNull()
    })
  })
})

describe('sugerencia pendiente', () => {
  const open = (weightKg: number, completedAt: string | null = null) => sets(weightKg, 12, 12).map((s) => ({ ...s, completedAt }))
  it('aparece hasta que se acepta o se hace una serie', () => {
    expect(pendingRaise(open(60), sets(60, 12, 12), plan, 2.5)).toBe(62.5)
    expect(pendingRaise(open(62.5), sets(60, 12, 12), plan, 2.5)).toBeNull()
    expect(pendingRaise(open(60, '2026-12-21T12:00:00Z'), sets(60, 12, 12), plan, 2.5)).toBeNull()
  })
})

describe('mejora contra la última vez', () => {
  const s = (weightKg: number | null, reps: number | null) => ({ weightKg, reps })
  it('más peso', () => expect(improvement(s(60, 12), s(62.5, 8))).toEqual({ kg: 2.5 }))
  it('mismo peso y más reps', () => expect(improvement(s(60, 9), s(60, 11))).toEqual({ reps: 2 }))
  it('igual, menos peso o sin datos no es mejora', () => {
    expect(improvement(s(60, 9), s(60, 9))).toBeNull()
    expect(improvement(s(60, 9), s(55, 15))).toBeNull()
    expect(improvement(undefined, s(60, 9))).toBeNull()
  })
})

describe('semana', () => {
  it('empieza el lunes, también vista desde el domingo', () => {
    expect(weekStart(new Date(2026, 11, 21, 10))).toBe('2026-12-21')
    expect(weekStart(new Date(2026, 11, 27, 23, 59))).toBe('2026-12-21')
    expect(weekStart(new Date(2027, 0, 1))).toBe('2026-12-28')
  })
  it('usa la fecha local a la noche', () => expect(localDate(new Date(2026, 11, 21, 23, 30))).toBe('2026-12-21'))
})

const days = ['lower', 'upper', 'pierna'].map((id) => ({ id, exercises: [{ id: `${id}-1` }, { id: `${id}-2` }] }))
const w = (routineDayId: string, day: number) => ({ routineDayId, startedAt: `2026-12-${day}T12:00:00Z` })

describe('RN-08 · día que toca', () => {
  it('arranca por el primero', () => expect(nextDay(days, [])).toBe('lower'))
  it('sigue después del último entrenado', () => expect(nextDay(days, [w('lower', 21)])).toBe('upper'))
  it('si se empieza por otro día, sigue desde ahí', () => expect(nextDay(days, [w('upper', 21)])).toBe('pierna'))
  it('al final ofrece el que quedó sin hacer', () => expect(nextDay(days, [w('upper', 21), w('pierna', 22)])).toBe('lower'))
  it('no ofrece un día si ya se recuperaron todos sus ejercicios', () =>
    expect(nextDay(days, [w('upper', 21), w('pierna', 22)], new Set(['lower-1', 'lower-2']))).toBeNull())
  it('con todo hecho no toca ninguno', () =>
    expect(nextDay(days, [w('lower', 21), w('upper', 22), w('pierna', 23)])).toBeNull())
})

describe('RN-09 · pendientes', () => {
  it('incluye lo que faltó de los días empezados, no los días sin empezar', () =>
    expect(pendingExercises(days, [w('upper', 21)], new Set(['upper-1']))).toEqual(['upper-2']))
  it('sin entrenamientos no hay pendientes', () => expect(pendingExercises(days, [], new Set())).toEqual([]))
})

describe('RN-10 · cierre automático', () => {
  const start = '2026-12-21T12:00:00.000Z'
  const last = '2026-12-21T13:00:00.000Z'
  it('sigue abierto antes de las 3 horas', () =>
    expect(autoClose(start, [last], new Date('2026-12-21T15:59:00Z'))).toEqual({ action: 'keep' }))
  it('termina con la hora de la última serie', () =>
    expect(autoClose(start, [last, start], new Date('2026-12-21T16:00:00Z'))).toEqual({ action: 'finish', at: last }))
  it('se descarta si no tiene series', () =>
    expect(autoClose(start, [], new Date('2026-12-22T12:00:00Z'))).toEqual({ action: 'discard' }))
})

it('la grilla del mes empieza en lunes', () => {
  // 1/12/2026 fue martes; 1/2/2027, lunes.
  expect(monthDays('2026-12').slice(0, 2)).toEqual([null, '2026-12-01'])
  expect(monthDays('2026-12').at(-1)).toBe('2026-12-31')
  expect(monthDays('2027-02')).toHaveLength(28)
})

describe('peso que parece mal escrito', () => {
  it('avisa con una coma o un número de menos', () => {
    expect(unusualFrom(1155, [115, 115, 112.5])).toBe(115)
    expect(unusualFrom(11, [115, 115])).toBe(115)
  })

  it('no molesta con cambios posibles', () => {
    expect(unusualFrom(140, [115, 115])).toBeNull()
    // En mancuernas chicas, el doble es un escalón normal.
    expect(unusualFrom(7.5, [2.5])).toBeNull()
    // Pirámide: se compara con la serie más parecida.
    expect(unusualFrom(60, [20, 40, 60])).toBeNull()
  })

  it('sin algo comparable no dice nada', () => {
    expect(unusualFrom(1155, [])).toBeNull()
    expect(unusualFrom(1155, [null, 0])).toBeNull()
    expect(unusualFrom(20, [-20])).toBeNull()
  })

  it('compara la ayuda con la ayuda', () => expect(unusualFrom(-200, [-20])).toBe(-20))
})
