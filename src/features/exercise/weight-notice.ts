import type { ExerciseState, SetState } from '../../db/workouts'
import { applyDeload, suggestDeload } from '../../domain/deload'
import { suggestWeight } from '../../domain/progression'
import { applySuggestion, raiseEach, resetOpen } from '../../domain/set-edits'
import { formatKg } from '../../ui/format'

export interface Notice {
  text: string
  action?: { label: string; edit: (sets: SetState[]) => SetState[] }
}

type State = Pick<ExerciseState, 'planned' | 'prefill' | 'sets'> & { exercise: Pick<ExerciseState['exercise'], 'weightStepKg'> }

/** Qué dice el renglón de arriba de las series. `null` si no hay nada que avisar en todo el ejercicio. */
export const describeNotice = (state: State, isDeload: boolean): Notice | null => (isDeload ? describeDeload(state) : describeRaise(state))

const isWorking = (s: { type: string }) => s.type === 'working'
const undo = ({ prefill }: State): Notice['action'] => ({ label: 'Deshacer', edit: (sets) => resetOpen(sets, prefill.sets) })

function describeRaise(state: State): Notice | null {
  const { planned, prefill, sets, exercise: { weightStepKg: step } } = state
  const raise = suggestWeight(prefill.previous, planned, step)
  const before = prefill.previous.find(isWorking)?.weightKg
  const first = sets.find(isWorking)
  if (raise === null || before == null || first?.weightKg == null) return null

  if (sets.some((s) => isWorking(s) && s.completedAt !== null)) {
    return { text: first.weightKg === before ? `Vas con ${formatKg(before)} kg, como la última vez` : `Vas con ${formatKg(first.weightKg)} kg, antes ${formatKg(before)}` }
  }
  if (first.weightKg >= raise) return { text: `Subiste a ${formatKg(first.weightKg)} kg`, action: undo(state) }
  return planned.repsBySet
    ? { text: 'Cumpliste todas las series', action: { label: `Subir ${formatKg(step)} en cada una`, edit: (s) => raiseEach(s, step, planned.repsBySet!) } }
    : { text: `Llegaste a ${planned.repsMax} reps`, action: { label: `Subir a ${formatKg(raise)}`, edit: (s) => applySuggestion(s, raise, planned.repsMin) } }
}

function describeDeload(state: State): Notice | null {
  const { prefill, sets, exercise: { weightStepKg: step } } = state
  const reference = prefill.sets.map((s) => ({ ...s, completedAt: null }))
  const target = suggestDeload(reference, prefill.sets, step)
  if (target === null) return null
  if (sets.some((s) => isWorking(s) && s.completedAt !== null)) return { text: 'Semana de descarga' }
  const pending = suggestDeload(sets, prefill.sets, step)
  return pending === null
    ? { text: `Bajaste a ${formatKg(target)} kg`, action: undo(state) }
    : { text: 'Semana de descarga', action: { label: `Bajar a ${formatKg(pending)}`, edit: (s) => applyDeload(s, prefill.sets, step) } }
}
