import { type ReactNode, useEffect, useRef } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

/** Panel que sube desde abajo, al alcance del pulgar. `<dialog>` ya se ocupa del foco y de la tecla Escape. */
export function Sheet({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      // El fondo oscuro es parte del `dialog`: un toque ahí llega con él como destino.
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-panel text-texto backdrop:bg-black/60"
    >
      <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="-mr-2 min-h-11 px-2 font-semibold text-acento">Cerrar</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
