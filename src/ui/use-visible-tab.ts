import { useEffect, useRef } from 'react'

/**
 * Para una fila de opciones que se desplaza (`tabRow`): deja a la vista la elegida.
 * Mueve solo la fila; `scrollIntoView` también podría mover la pantalla.
 */
export function useVisibleTab<T extends HTMLElement>(selected: string | null | undefined) {
  const row = useRef<T>(null)
  const isFirst = useRef(true)
  useEffect(() => {
    const tab = row.current?.querySelector('[aria-current], [aria-pressed="true"]')
    if (!row.current || !tab) return
    const [outer, inner] = [row.current.getBoundingClientRect(), tab.getBoundingClientRect()]
    row.current.scrollBy({
      left: inner.left + inner.width / 2 - (outer.left + outer.width / 2),
      // Al abrir la pantalla ya tiene que estar en su lugar.
      behavior: isFirst.current ? 'instant' : 'smooth',
    })
    isFirst.current = false
  }, [selected])
  return row
}
