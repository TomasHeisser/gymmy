import { useEffect, useState } from 'react'
import { goTo } from './history'

let isAllowed = false

/** Para salir después de guardar o borrar: ahí no hay nada que preguntar. */
export function allowLeaving(): void {
  isAllowed = true
}

/**
 * Con cambios sin guardar, frena la salida de un formulario. `exit` es la salida
 * que quedó esperando la respuesta, o `null` si no hay ninguna.
 */
export function useLeaveGuard(isDirty: boolean) {
  const [exit, setExit] = useState<{ go: () => void } | null>(null)

  useEffect(() => {
    if (!isDirty) return
    isAllowed = false
    const here = window.location.hash

    function onClick(event: MouseEvent) {
      const href = event.target instanceof Element ? event.target.closest('a')?.getAttribute('href') : null
      if (isAllowed || !href?.startsWith('#') || href === here) return
      event.preventDefault()
      setExit({ go: () => goTo(href) })
    }
    // El gesto de volver no se puede cancelar: se repone la dirección antes de que App la lea.
    function onPopState() {
      if (isAllowed || window.location.hash === here) return
      window.history.pushState(null, '', here)
      setExit({ go: () => window.history.back() })
    }
    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onPopState)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', onPopState)
    }
  }, [isDirty])

  return {
    isAsking: exit !== null,
    stay: () => setExit(null),
    leave: () => {
      allowLeaving()
      exit?.go()
    },
  }
}
