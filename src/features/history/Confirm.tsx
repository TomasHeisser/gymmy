import { danger, secondary } from '../../ui/button-styles'
import { Reveal } from '../../ui/Reveal'

interface Props {
  text: string
  action: string
  onCancel: () => void
  onConfirm: () => void
}

/** Confirma algo que borra, en la misma pantalla, en el lugar del botón que la abrió. */
export function Confirm({ text, action, onCancel, onConfirm }: Props) {
  return (
    <Reveal role="group" aria-label={text} className="rounded-xl border border-linea bg-panel p-3">
      <p className="mb-3">{text}</p>
      <div className="grid grid-cols-2 gap-3">
        {/* El foco va a la opción segura; si no, se pierde al desaparecer el botón. */}
        <button autoFocus onClick={onCancel} className={secondary}>Cancelar</button>
        <button onClick={onConfirm} className={danger}>{action}</button>
      </div>
    </Reveal>
  )
}
