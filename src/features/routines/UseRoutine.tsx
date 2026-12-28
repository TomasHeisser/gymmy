import { primary } from '../../ui/button-styles'
import { Sheet } from '../../ui/Sheet'
import { activateRoutine } from '../../db/routines'
import { db } from '../../db/schema'
import { ErrorText, useAction } from './parts'

interface Props {
  to: { id: string; name: string; gymName: string }
  /** La que se deja. Sin una activa, no hay nada que contrastar. */
  from?: { name: string; gymName: string }
  onDone?: () => void
  onClose: () => void
}

/** Qué cambia al pasar de rutina, antes de hacerlo: en Hoy se nota enseguida. */
export function UseRoutine({ to, from, onDone, onClose }: Props) {
  const { error, run } = useAction()
  return (
    <Sheet title={`Pasar a ${to.name}`} onClose={onClose}>
      <p className="mb-1">En Hoy vas a ver los días de {to.name}.</p>
      {from && (
        <p className="text-suave">
          {from.gymName !== to.gymName && `En máquinas, Smith y poleas vuelven los pesos de ${to.gymName}. `}
          {from.name} queda guardada con todo su historial.
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <button
        onClick={() => void run(async () => {
          await activateRoutine(db, to.id)
          onDone?.()
          onClose()
        })}
        className={`${primary} mt-4 w-full`}
      >
        Usar {to.name}
      </button>
    </Sheet>
  )
}
