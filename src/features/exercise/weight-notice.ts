import type { ExerciseState, SetState } from '../../db/workouts'
import { advise, isApplied, isStarted } from '../../domain/advice'
import { applyDeload, suggestDeload } from '../../domain/deload'
import { applySuggestion, raiseEach, resetOpen } from '../../domain/set-edits'
import { formatKg } from '../../ui/format'

export interface Notice {
  text: string
  action?: {
    label: string
    edit: (sets: SetState[]) => SetState[]
    /** No es lo que se recomienda: se ofrece sin destacarlo. */
    isOptional?: boolean
  }
}

type State = Pick<ExerciseState, 'planned' | 'prefill' | 'sets'> & { exercise: Pick<ExerciseState['exercise'], 'weightStepKg' | 'equipment'> }

/** Qué dice el renglón de arriba de las series. `null` si no hay nada que avisar en todo el ejercicio. */
export const describeNotice = (state: State, isDeload: boolean): Notice | null => (isDeload ? describeDeload(state) : describeChange(state))

const isWorking = (s: { type: string }) => s.type === 'working'
const undo = ({ prefill }: State): Notice['action'] => ({ label: 'Deshacer', edit: (sets) => resetOpen(sets, prefill.sets) })

function describeChange(state: State): Notice | null {
  const { planned, prefill, sets, exercise } = state
  const advice = advise(prefill.recent, planned, exercise)
  const before = prefill.previous.find(isWorking)?.weightKg
  const now = sets.find(isWorking)?.weightKg
  if (advice === null || before == null || now == null) return null

  if (isStarted(sets)) return { text: now === before ? `Vas con ${formatKg(now)} kg, como la última vez` : `Vas con ${formatKg(now)} kg, antes ${formatKg(before)}` }
  if (isApplied(advice, sets)) return { text: `${advice.kind === 'lower' ? 'Volviste' : 'Subiste'} a ${formatKg(now)} kg`, action: undo(state) }
  if (advice.kind === 'lower') {
    return { text: `Dos veces debajo de ${planned.repsMin}`, action: { label: `Volver a ${formatKg(advice.weightKg)}`, edit: (s) => resetOpen(s, advice.sets) } }
  }

  const { weightStepKg: step } = exercise
  const { repsBySet, repsMin, repsMax } = planned
  const edit = (s: SetState[]) => (repsBySet ? raiseEach(s, step, repsBySet) : applySuggestion(s, advice.weightKg, repsMin))
  if (advice.kind === 'raise') {
    const twice = repsBySet ? 'Dos veces en tus reps' : `Dos veces en ${repsMax} reps`
    return {
      text: advice.reason === 'spare' ? 'Te sobraron reps' : twice,
      action: { label: repsBySet ? `Subir ${formatKg(step)} en cada una` : `Subir a ${formatKg(advice.weightKg)}`, edit },
    }
  }
  const text = advice.kind === 'moreReps' ? `Buscá ${advice.reps} reps antes de subir` : repsBySet ? 'Repetilo y confirmalo' : `Repetí ${formatKg(before)} y confirmalo`
  return { text, action: { label: 'Subir igual', edit, isOptional: true } }
}

function describeDeload(state: State): Notice | null {
  const { prefill, sets, exercise: { weightStepKg: step } } = state
  const reference = prefill.sets.map((s) => ({ ...s, completedAt: null }))
  const target = suggestDeload(reference, prefill.sets, step)
  if (target === null) return null
  if (isStarted(sets)) return { text: 'Semana de descarga' }
  const pending = suggestDeload(sets, prefill.sets, step)
  return pending === null
    ? { text: `Bajaste a ${formatKg(target)} kg`, action: undo(state) }
    : { text: 'Semana de descarga', action: { label: `Bajar a ${formatKg(pending)}`, edit: (s) => applyDeload(s, prefill.sets, step) } }
}
