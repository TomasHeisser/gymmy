import { ICONS } from '../../app/icons'
import { paths } from '../../app/route'
import { Sheet } from '../../ui/Sheet'

export type Action = 'replace' | 'swap' | 'remove'

interface Props {
  plannedId: string
  isStarted: boolean
  isRecovered: boolean
  onChoose: (action: Action) => void
  onClose: () => void
}

const row = 'flex min-h-16 w-full items-center gap-3 border-t border-linea py-2 text-left disabled:opacity-50'

/** Solo lo que cambia el ejercicio o cómo se hace. Registrar, la nota y el dibujo están en la pantalla. */
export function ChangeSheet({ plannedId, isStarted, isRecovered, onChoose, onClose }: Props) {
  const content = (label: string, hint: string) => (
    <>
      <span className="grow">
        <span className="block font-semibold">{label}</span>
        <span className="text-[0.9375rem] text-suave">{hint}</span>
      </span>
      <span aria-hidden className="shrink-0 text-suave [&_svg]:size-5">{ICONS.next}</span>
    </>
  )
  const option = (action: Action, label: string, hint: string) => (
    // Con series hechas, cambiar el ejercicio dejaría esas series en otro.
    <button onClick={() => onChoose(action)} disabled={isStarted} className={row}>
      {content(label, isStarted ? 'Se puede antes de marcar la primera serie' : hint)}
    </button>
  )
  return (
    <Sheet title="Cambiar" onClose={onClose}>
      {option('replace', 'Reemplazar solo por hoy', 'Por ejemplo, si la máquina está ocupada')}
      {option('swap', 'Cambiar por otro en la rutina', 'Queda así todas las semanas')}
      <a
        href={paths.exercisePlan(plannedId)}
        onClick={(e) => {
          // Ocupa el lugar del panel: al volver se ve el ejercicio, no el panel otra vez.
          e.preventDefault()
          window.location.replace(paths.exercisePlan(plannedId))
        }}
        className={row}
      >
        {content('Series, reps y descanso', 'Queda así todas las semanas')}
      </a>
      {isRecovered && !isStarted && option('remove', 'Quitar de hoy', 'Vuelve a quedar pendiente')}
    </Sheet>
  )
}
