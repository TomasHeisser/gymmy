import { type ReactNode, useEffect, useRef } from 'react'
import { followKeyboardHeight } from './keyboard-height'

/** Un poco más de lo que dura la salida en `src/index.css`. */
const CLOSE_LIMIT_MS = 300

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

/** Panel que sube desde abajo, al alcance del pulgar; en la Mac, al centro. `<dialog>` ya se ocupa del foco y de la tecla Escape. */
export function Sheet({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const hasNotified = useRef(false)
  useEffect(() => {
    ref.current?.showModal()
    return followKeyboardHeight((height) => {
      const dialog = ref.current
      dialog?.style.setProperty('--teclado', `${height}px`)
      const field = document.activeElement
      if (height > 0 && field && dialog?.contains(field)) field.scrollIntoView({ block: 'nearest' })
    })
  }, [])

  /** Una sola vez: cerrar puede volver atrás en el historial, y dos veces saldría de la pantalla. */
  function notify() {
    if (hasNotified.current) return
    hasNotified.current = true
    onClose()
  }

  /** Baja por donde subió y recién después avisa. Mientras baja, otro toque no cuenta. */
  async function close() {
    const dialog = ref.current
    if (!dialog || 'closing' in dialog.dataset) return
    dialog.dataset.closing = ''
    await Promise.race([
      Promise.allSettled(dialog.getAnimations({ subtree: true }).map((a) => a.finished)),
      // Si el teléfono pausa las animaciones, el panel se cierra igual.
      new Promise((resolve) => setTimeout(resolve, CLOSE_LIMIT_MS)),
    ])
    // El gesto de volver pudo cerrarlo en el medio.
    if (dialog.isConnected) notify()
  }

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        void close()
      }}
      // Si el navegador lo cierra igual, no puede quedar abierto para la pantalla.
      onClose={notify}
      // El fondo oscuro es parte del `dialog`: un toque ahí llega con él como destino.
      onClick={(e) => { if (e.target === e.currentTarget) void close() }}
      className="sheet mx-auto mb-[var(--teclado,0px)] mt-auto max-h-[min(85dvh,calc(100dvh-env(safe-area-inset-top)-var(--teclado,0px)))] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-panel lg:mb-auto lg:rounded-2xl text-texto"
    >
      <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" onClick={() => void close()} className="-mr-2 min-h-11 px-2 font-semibold">Cerrar</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
