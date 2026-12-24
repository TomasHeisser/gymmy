import { paths } from '../../app/route'
import type { ExerciseState } from '../../db/workouts'
import { Sheet } from '../../ui/Sheet'
import { hasIllustration } from './Illustration'

export type Action = 'notes' | 'replace' | 'swap' | 'illustration' | 'remove'

interface Props {
  state: ExerciseState
  isStarted: boolean
  isRecovered: boolean
  onChoose: (action: Action) => void
  onClose: () => void
}

const row = 'flex min-h-14 w-full flex-col justify-center border-t border-linea py-2 text-left disabled:opacity-50'

/** Todo lo que no es registrar series, en un solo lugar. */
export function Options({ state: { planned, exercise }, isStarted, isRecovered, onChoose, onClose }: Props) {
  const option = (action: Action, label: string, hint?: string, disabled = false) => (
    <button onClick={() => onChoose(action)} disabled={disabled} className={row}>
      <span className="font-semibold">{label}</span>
      {hint && <span className="line-clamp-1 text-suave">{hint}</span>}
    </button>
  )
  // Con series hechas, cambiar el ejercicio dejaría esas series en otro.
  const locked = 'Se puede antes de marcar la primera serie'
  return (
    <Sheet title="Opciones" onClose={onClose}>
      {option('notes', 'Notas', exercise.notes || 'Por ejemplo, la altura del asiento')}
      <a
        href={paths.exercisePlan(planned.id)}
        onClick={(e) => {
          // Ocupa el lugar del panel: al volver se ve el ejercicio, no el panel otra vez.
          e.preventDefault()
          window.location.replace(paths.exercisePlan(planned.id))
        }}
        className={row}
      >
        <span className="font-semibold">Cambiar series, reps o descanso</span>
        <span className="text-suave">Queda así en la rutina</span>
      </a>
      {option('replace', 'Reemplazar solo por hoy', isStarted ? locked : 'La rutina no cambia', isStarted)}
      {option('swap', 'Cambiar por otro en la rutina', isStarted ? locked : 'Lo ya entrenado no se pierde', isStarted)}
      {isRecovered && !isStarted && option('remove', 'Quitar de hoy', 'Vuelve a quedar pendiente')}
      {hasIllustration(exercise.id) && option('illustration', 'Ver cómo se hace')}
    </Sheet>
  )
}
