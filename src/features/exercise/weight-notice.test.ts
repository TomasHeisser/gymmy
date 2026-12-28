import { describe, expect, it } from 'vitest'
import type { SetState } from '../../db/workouts'
import type { SetValues } from '../../domain/types'
import { describeNotice } from './weight-notice'

const working = (weightKg: number, ...reps: number[]): SetValues[] => reps.map((r) => ({ type: 'working', weightKg, reps: r }))
const open = (sets: SetValues[]): SetState[] => sets.map((s, i) => ({ ...s, id: `${i}`, completedAt: null }))
const confirmFirst = (sets: SetState[]) => sets.map((s, i) => (i === 0 ? { ...s, completedAt: '2026-12-28T12:00:00Z' } : s))
const last = working(27.5, 10, 10, 9)
const stateOf = (sets: SetState[], recent = [last, last]) => ({
  planned: { sets: 3, repsMin: 6, repsMax: 10 } as never,
  prefill: { source: 'same_day' as const, sets: recent[0]!, previous: recent[0]!, recent, otherGymWeightKg: null },
  exercise: { weightStepKg: 2.5, equipment: 'machine' as const },
  sets,
})
const say = (sets: SetState[], isDeload = false) => {
  const notice = describeNotice(stateOf(sets), isDeload)
  return [notice?.text, notice?.action?.label]
}

describe('renglón de arriba de las series', () => {
  it('sigue estando al confirmar la primera serie, para que la lista no se corra', () => {
    expect(say(open(last))).toEqual(['Dos veces en 10 reps', 'Subir a 30'])
    expect(say(confirmFirst(open(last)))).toEqual(['Vas con 27,5 kg, como la última vez', undefined])
    expect(say(confirmFirst(open(working(30, 6, 6, 6))))).toEqual(['Vas con 30 kg, antes 27,5', undefined])
  })

  it('deshacer vuelve al peso y a las reps que traía', () => {
    const { action } = describeNotice(stateOf(open(last)), false)!
    const raised = action!.edit(open(last))
    expect(say(raised)).toEqual(['Subiste a 30 kg', 'Deshacer'])
    expect(describeNotice(stateOf(raised), false)!.action!.edit(raised)).toEqual(open(last))
  })

  it('en una descarga también se queda', () => {
    expect(say(open(last), true)).toEqual(['Semana de descarga', 'Bajar a 25'])
    expect(say(open(working(25, 10, 10, 9)), true)).toEqual(['Bajaste a 25 kg', 'Deshacer'])
    expect(say(confirmFirst(open(last)), true)).toEqual(['Semana de descarga', undefined])
  })

  it('sin nada que avisar, no aparece en ningún momento', () => {
    const short = working(27.5, 9, 8, 8)
    expect(describeNotice(stateOf(open(short), [short]), false)).toBeNull()
    expect(describeNotice(stateOf(confirmFirst(open(short)), [short]), false)).toBeNull()
  })

  it('la primera vez en el tope no recomienda subir, pero deja hacerlo', () => {
    const notice = describeNotice(stateOf(open(last), [last]), false)
    expect(notice).toMatchObject({ text: 'Repetí 27,5 y confirmalo', action: { label: 'Subir igual', isOptional: true } })
    expect(notice!.action!.edit(open(last))[0]).toMatchObject({ weightKg: 30, reps: 6 })
  })

  it('volver carga el peso y las reps de cuando salía, también en las series que faltaban', () => {
    const short = working(30, 5, 5, 4)
    const { text, action } = describeNotice(stateOf(open(short), [short, short, working(27.5, 10, 9)]), false)!
    expect([text, action!.label]).toEqual(['Dos veces debajo de 6', 'Volver a 27,5'])
    const lowered = action!.edit(open(short))
    expect(lowered.map((s) => [s.weightKg, s.reps])).toEqual([[27.5, 10], [27.5, 9], [27.5, 9]])
    expect(describeNotice(stateOf(lowered, [short, short, working(27.5, 10, 9)]), false)?.text).toBe('Volviste a 27,5 kg')
  })
})
