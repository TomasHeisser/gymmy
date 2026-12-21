import { Component, type ReactNode } from 'react'
import { paths } from './route'

/** Sin esto, un error al dibujar deja la pantalla vacía. React solo permite atraparlos con una clase. */
export class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="mb-2 text-2xl font-bold">Algo falló en esta pantalla</h1>
        <p className="mb-5 text-suave">Lo que ya registraste está guardado en este dispositivo.</p>
        <button
          onClick={() => {
            window.location.hash = paths.today
            window.location.reload()
          }}
          className="h-12 w-full rounded-xl bg-acento font-semibold text-sobre-acento"
        >
          Volver a Hoy
        </button>
      </main>
    )
  }
}
