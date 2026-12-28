import type { ExerciseState, SetState } from '../../db/workouts'
import { noticeRow, noticeText } from '../../ui/notice-styles'
import { describeNotice } from './weight-notice'

interface Props {
  state: ExerciseState
  isDeload: boolean
  onChange: (edit: (sets: SetState[]) => SetState[]) => void
}

/**
 * Renglón de arriba de las series: si conviene subir o bajar el peso. Una vez que
 * aparece se queda, aunque cambie el texto: si se fuera al confirmar la primera
 * serie, la lista se correría y un segundo toque confirmaría la siguiente.
 */
export function WeightNotice({ state, isDeload, onChange }: Props) {
  const notice = describeNotice(state, isDeload)
  if (!notice) return null
  return (
    <div className={`${noticeRow} mb-4 min-h-13 rounded-2xl bg-panel pl-3.5 pr-2`}>
      <span className={`${noticeText} py-1 leading-tight`}>{notice.text}</span>
      {notice.action && (
        <button onClick={() => onChange(notice.action!.edit)} className={`min-h-11 shrink-0 px-2 font-semibold ${notice.action.isOptional ? 'text-suave' : ''}`}>{notice.action.label}</button>
      )}
    </div>
  )
}
