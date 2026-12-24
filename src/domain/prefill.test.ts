import { describe, expect, it } from 'vitest'
import { prefill, type PrefillInput } from './prefill'
import type { PastExercise, SetValues } from './types'

const s = (weightKg: number, reps: number, type: SetValues['type'] = 'working'): SetValues => ({ type, weightKg, reps })

const past = (over: Partial<PastExercise>): PastExercise => ({
  exerciseId: 'curl', routineExerciseId: 'curl-lower', gymId: 'gym-a',
  startedAt: '2026-01-05T12:00:00Z', isNormal: true, sets: [s(30, 12), s(30, 11), s(30, 10)], ...over,
})

const input = (over: Partial<PrefillInput>): PrefillInput => ({
  routineExerciseId: 'curl-lower', exerciseId: 'curl', equipment: 'machine', gymId: 'gym-a',
  sets: 3, repsMin: 8, repsMax: 12, initialWeightKg: null, weightStepKg: 2.5, history: [], ...over,
})

describe('RN-01 · prellenado', () => {
  it('prefiere el mismo día de la rutina aunque otro día sea más reciente', () => {
    const r = prefill(input({ history: [
      past({}),
      past({ routineExerciseId: 'curl-pierna', startedAt: '2026-01-08T12:00:00Z', sets: [s(35, 8)] }),
    ] }))
    expect(r.source).toBe('same_day')
    expect(r.sets).toEqual([s(30, 12), s(30, 11), s(30, 10)])
  })

  it('usa el entrenamiento más reciente, sin depender del orden de la lista', () => {
    const newer = past({ startedAt: '2026-01-12T12:00:00Z', sets: [s(32.5, 8), s(32.5, 8), s(32.5, 8)] })
    expect(prefill(input({ history: [newer, past({})] })).sets[0]).toEqual(s(32.5, 8))
  })

  it('si no hay historial de ese día, toma otro día', () => {
    const r = prefill(input({ routineExerciseId: 'nuevo', history: [past({})] }))
    expect(r.source).toBe('other_day')
  })

  it('ignora días malos y descargas', () => {
    const bad = past({ startedAt: '2026-01-12T12:00:00Z', isNormal: false, sets: [s(20, 8)] })
    expect(prefill(input({ history: [past({}), bad] })).sets[0]).toEqual(s(30, 12))
  })

  it('sin historial usa el peso inicial con el máximo de reps', () => {
    const r = prefill(input({ initialWeightKg: 30 }))
    expect(r.source).toBe('initial')
    expect(r.sets).toEqual([s(30, 12), s(30, 12), s(30, 12)])
  })

  it('sin ningún dato pide solo el peso', () => {
    const r = prefill(input({}))
    expect(r.source).toBe('empty')
    expect(r.sets).toHaveLength(3)
    expect(r.sets[0]).toEqual({ type: 'working', weightKg: null, reps: 12 })
  })

  it('con reps por serie, cada una arranca en la suya', () => {
    const r = prefill(input({ sets: 4, repsMin: 10, repsBySet: [12, 11, 11, 10] }))
    expect(r.sets.map((s) => s.reps)).toEqual([12, 11, 11, 10])
  })

  it('con el peso del cuerpo arranca sin lastre', () => {
    expect(prefill(input({ equipment: 'bodyweight' })).sets[0]).toMatchObject({ weightKg: 0, reps: 12 })
  })

  it('completa las series que faltan y recorta las que sobran', () => {
    expect(prefill(input({ history: [past({ sets: [s(30, 12)] })] })).sets).toHaveLength(3)
    expect(prefill(input({ sets: 2, history: [past({})] })).sets).toHaveLength(2)
  })

  it('conserva los drops sin contarlos como efectivas', () => {
    const sets = [s(10, 15), s(5, 20, 'drop'), s(10, 14)]
    expect(prefill(input({ sets: 2, history: [past({ sets })] })).sets).toEqual(sets)
  })

  it('las aproximaciones salen de la rutina, con el peso de ahora, y no de la última vez', () => {
    const history = [past({ sets: [s(20, 10, 'warmup'), s(40, 12), s(40, 11), s(40, 10)] })]
    const warmups = (warmupSets: 1 | 2 | null) => prefill(input({ history, warmupSets })).sets.slice(0, -3)
    expect(warmups(null)).toEqual([])
    expect(warmups(1)).toEqual([s(30, 5, 'warmup')])
    expect(warmups(2)).toEqual([s(20, 8, 'warmup'), s(30, 5, 'warmup')])
  })
})

describe('RN-02 · gimnasios', () => {
  it('no carga el peso de una máquina de otro gimnasio, pero lo muestra', () => {
    const r = prefill(input({ gymId: 'gym-b', history: [past({})] }))
    expect(r.source).toBe('empty')
    expect(r.otherGymWeightKg).toBe(30)
  })

  it('comparte el historial de mancuernas', () => {
    const r = prefill(input({ equipment: 'dumbbell', gymId: 'gym-b', history: [past({})] }))
    expect(r.source).toBe('same_day')
  })
})
