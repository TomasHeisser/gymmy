import { describe, expect, it } from 'vitest'
import { addDrop, addWarmup, applyFailureGoal, applySuggestion, editSet, hasAssistance, isFailurePlanned, raiseEach, setAssistance, shiftWeights, toggleSet } from './set-edits'
import type { SetType } from './types'

const AT = '2026-12-21T12:00:00Z'
const set = (weightKg: number | null, reps: number | null, completedAt: string | null = null, type: SetType = 'working') =>
  ({ id: null, type, weightKg, reps, completedAt })

it('confirma y desmarca', () => {
  const done = toggleSet([set(60, 10)], 0, AT)
  expect(done[0]?.completedAt).toBe(AT)
  expect(toggleSet(done, 0, AT)[0]?.completedAt).toBeNull()
})

it('no confirma sin peso o sin reps', () => {
  expect(toggleSet([set(null, 10)], 0, AT)[0]?.completedAt).toBeNull()
  expect(toggleSet([set(60, 0)], 0, AT)[0]?.completedAt).toBeNull()
})

it('acepta 0 kg: peso corporal sin lastre', () => expect(toggleSet([set(0, 8)], 0, AT)[0]?.completedAt).toBe(AT))

it('una serie confirmada se corrige, pero no se vacía', () => {
  const done = [set(60, 10, AT)]
  expect(editSet(done, 0, { weightKg: 65 })[0]?.weightKg).toBe(65)
  expect(editSet(done, 0, { weightKg: null })).toEqual(done)
  expect(editSet(done, 0, { reps: null })).toEqual(done)
  expect(editSet(done, 0, { reps: 0 })).toEqual(done)
})

it('una serie sin confirmar se puede vaciar', () =>
  expect(editSet([set(60, 10)], 0, { weightKg: null })[0]).toMatchObject({ weightKg: null, reps: 10 }))

it('la primera vez copia los valores a las series vacías, sin pisar las cargadas', () => {
  const r = toggleSet([set(60, 10), set(null, null), set(55, 9)], 0, AT)
  expect(r[1]).toMatchObject({ weightKg: 60, reps: 10, completedAt: null })
  expect(r[2]).toMatchObject({ weightKg: 55, reps: 9 })
})

it('con peso corporal, el 0 cuenta como vacío solo la primera vez', () => {
  const sets = [set(-20, 10), set(0, 10)]
  expect(toggleSet(sets, 0, AT, true)[1]?.weightKg).toBe(-20)
  expect(toggleSet(sets, 0, AT)[1]?.weightKg).toBe(0)
})

it('cambia solo las efectivas sin confirmar y no baja de 0', () => {
  const r = shiftWeights([set(60, 10, AT), set(60, 10), set(30, 10, null, 'drop'), set(1, 10)], -2.5)
  expect(r.map((s) => s.weightKg)).toEqual([60, 57.5, 30, 0])
})

it('al aceptar la sugerencia vuelve al mínimo de reps', () =>
  expect(applySuggestion([set(60, 12)], 62.5, 8)[0]).toMatchObject({ weightKg: 62.5, reps: 8 }))

describe('calentamiento en escalera', () => {
  const warmups = (weightKg: number | null) =>
    addWarmup([set(weightKg, 10), set(weightKg, 9)], 2.5).filter((s) => s.type === 'warmup').map((s) => [s.weightKg, s.reps])

  it('va al principio, al 50 % y al 80 %', () => {
    expect(addWarmup([set(100, 10)], 2.5).map((s) => s.type)).toEqual(['warmup', 'warmup', 'working'])
    expect(warmups(100)).toEqual([[50, 8], [80, 4]])
    expect(warmups(65)).toEqual([[32.5, 8], [52.5, 4]])
  })
  it('con poco peso o sin lastre alcanza con una', () => {
    expect(warmups(5)).toEqual([[2.5, 8]])
    expect(warmups(0)).toEqual([[0, 8]])
  })
  it('sin peso cargado, deja los dos para completar', () => expect(warmups(null)).toEqual([[null, 8], [null, 4]]))
  it('no se agrega dos veces', () => {
    const once = addWarmup([set(100, 10)], 2.5)
    expect(addWarmup(once, 2.5)).toBe(once)
  })
})

describe('ayuda, en negativo', () => {
  const kilos = (sets: { weightKg: number | null }[]) => sets.map((s) => s.weightKg)

  it('cambia el signo de lo que falta confirmar', () => {
    const sets = [set(20, 8, AT), set(20, 8), set(0, 8), set(null, 8)]
    expect(kilos(setAssistance(sets, true))).toEqual([20, -20, 0, null])
    expect(kilos(setAssistance(setAssistance(sets, true), false))).toEqual([20, 20, 0, null])
    expect(hasAssistance(setAssistance(sets, true))).toBe(true)
    expect(hasAssistance(sets)).toBe(false)
  })

  it('sumar la reduce, pero no la convierte en lastre', () => {
    expect(kilos(shiftWeights([set(-20, 8), set(-2, 8), set(0, 8), set(5, 8)], 2.5, true))).toEqual([-17.5, 0, 0, 7.5])
    expect(kilos(shiftWeights([set(0, 8)], -2.5, true))).toEqual([-2.5])
    expect(kilos(shiftWeights([set(0, 8)], -2.5))).toEqual([0])
  })

  it('más liviano es más ayuda: calentamiento y drop', () => {
    expect(kilos(addWarmup([set(-20, 8)], 2.5))).toEqual([-30, -25, -20])
    expect(kilos(addDrop([set(-20, 8, AT)], 2.5))).toEqual([-20, -30])
  })

  it('al cumplir todas las series sube en cada una, también al pasar por 0', () =>
    expect(kilos(raiseEach([set(-2.5, 8), set(-20, 8)], 5, [8, 8]))).toEqual([2.5, -15]))
})

it('agrega el drop después de la última hecha', () => {
  const sets = [set(65, 10, AT), set(65, 9)]
  expect(addDrop(sets, 2.5).map((s) => s.type)).toEqual(['working', 'drop', 'working'])
})

it('al volver a confirmar una serie anterior, queda antes de la siguiente', () => {
  const r = toggleSet([set(60, 10), set(60, 9, AT), set(60, 8)], 0, '2026-12-21T12:05:00Z')
  expect(r.map((s) => s.completedAt)).toEqual([AT, AT, null])
})

it('con reps por serie sube lo mismo en cada una y vuelve a su objetivo', () => {
  const raised = raiseEach([set(20, 8, null, 'warmup'), set(50, 13), set(45, 11), set(40, 12)], 2.5, [12, 11, 10])
  expect(raised.map((s) => [s.weightKg, s.reps])).toEqual([[20, 8], [52.5, 12], [47.5, 11], [42.5, 10]])
})

it('«última al fallo» es la última efectiva, aunque después haya un drop', () => {
  const sets = [set(30, 8, null, 'warmup'), set(60, 10), set(60, 10), set(30, 10, null, 'drop')]
  const planned = (goal: 'last' | 'all' | null) => sets.map((_, i) => isFailurePlanned(sets, i, goal))
  expect(planned('last')).toEqual([false, false, true, false])
  expect(planned('all')).toEqual([false, true, true, false])
  expect(planned(null)).toEqual([false, false, false, false])
})

it('la serie planeada al fallo queda marcada solo al confirmarla y si no se dijo lo contrario', () => {
  const mark = (s: ReturnType<typeof set> & { toFailure?: boolean }) => applyFailureGoal([s], 0, 'last')[0]?.toFailure
  expect(mark(set(60, 10, AT))).toBe(true)
  expect(mark(set(60, 10))).toBeUndefined()
  expect(mark({ ...set(60, 10, AT), toFailure: false })).toBe(false)
})
