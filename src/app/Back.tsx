import type { ReactNode } from 'react'
import { goTo } from './history'

/** Enlace de volver. Si se vino de ahí, repone la pantalla como estaba en vez de abrirla de nuevo. */
export function Back({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        // Con cambios sin guardar, primero se pregunta (leave-guard).
        if (e.defaultPrevented) return
        e.preventDefault()
        goTo(href)
      }}
      className="-ml-2 inline-block px-2 py-2.5 font-semibold text-acento"
    >
      ‹ {children}
    </a>
  )
}
