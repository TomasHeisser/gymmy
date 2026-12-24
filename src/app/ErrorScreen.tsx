import { Component, type ReactNode } from 'react'
import { paths } from './route'
import { isReloading } from './update'
import { Title } from '../ui/Title'
import { primary } from '../ui/button-styles'

/** Sin esto, un error al dibujar deja la pantalla vacía. React solo permite atraparlos con una clase. */
export class ErrorScreen extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? 'Error desconocido' }
  }

  render() {
    const { error } = this.state
    if (error === null) return this.props.children
    if (isReloading()) return null
    return (
      <main className="mx-auto max-w-xl px-6 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
        <Title className="mb-3">Algo falló en esta pantalla</Title>
        <p className="mb-5 text-suave">Lo que ya registraste está guardado en este dispositivo.</p>
        <button
          onClick={() => {
            window.location.hash = paths.today
            window.location.reload()
          }}
          className={`${primary} w-full`}
        >
          Volver a Hoy
        </button>
        {/* Para que una captura alcance para encontrar la causa. */}
        <p className="mt-5 break-words text-sm text-suave">Detalle: {String(error)}</p>
      </main>
    )
  }
}
