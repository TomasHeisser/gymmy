import { useSyncExternalStore } from 'react'

/**
 * Al publicar, el service worker descarga la versión nueva y la deja en espera:
 * la app abierta sigue entera, incluidas las pantallas que se bajan aparte. Se
 * cambia cuando la persona toca «Actualizar» o, sola, al cerrar y volver a abrir.
 */
const RETRY_AFTER_MS = 60_000
const RELOADED_KEY = 'gymmy-recargada'
/** Cada cuánto preguntar, como mucho, si hay una versión nueva. */
const CHECK_EVERY_MS = 10 * 60_000

let reloading = false
/** Mientras recarga no hay que mostrar errores: son de la versión que se va. */
export const isReloading = () => reloading

let waiting: ServiceWorker | null = null
const listeners = new Set<() => void>()
function setWaiting(worker: ServiceWorker | null) {
  waiting = worker
  listeners.forEach((notify) => notify())
}
function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}
export const hasUpdate = () => waiting !== null
export const useHasUpdate = () => useSyncExternalStore(subscribe, hasUpdate)

let isRequested = false
/** Usa la versión que está en espera. La página se recarga cuando toma el control. */
export function switchVersion(): void {
  isRequested = true
  waiting?.postMessage({ type: 'SKIP_WAITING' })
}

/** `settle` espera a que termine lo que se esté guardando. */
export function applyUpdates(settle: () => Promise<unknown>, win: Window = window): void {
  const { serviceWorker } = win.navigator
  let hadVersion = Boolean(serviceWorker?.controller)
  let isOutdated = false

  function reload() {
    if (reloading) return
    reloading = true
    void settle().catch(console.error).then(() => win.location.reload())
  }

  void serviceWorker?.ready.then((registration) => {
    const look = () => { if (registration.waiting && serviceWorker.controller) setWaiting(registration.waiting) }
    look()
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', look)
    })
    let checkedAt = Date.now()
    // En el iPhone la app puede quedar días en segundo plano, sin volver a cargarse.
    win.document.addEventListener('visibilitychange', () => {
      if (win.document.visibilityState !== 'visible' || Date.now() - checkedAt < CHECK_EVERY_MS) return
      checkedAt = Date.now()
      // Sin conexión falla, y no pasa nada: se pregunta la próxima vez.
      registration.update().catch(() => {})
    })
  })

  serviceWorker?.addEventListener('controllerchange', () => {
    // La primera instalación también avisa, pero ya es la versión actual.
    if (hadVersion) {
      setWaiting(null)
      if (isRequested) reload()
      else isOutdated = true
    }
    hadVersion = true
  })
  // Se actualizó desde otra ventana. Al cambiar de pantalla, para no interrumpir mientras se anota una serie.
  // Los cambios de dirección que hace el inicio de sesión no son de la persona: no cuentan.
  win.addEventListener('hashchange', (event) => {
    if (isOutdated && event.isTrusted) reload()
  })
  // Red de seguridad: falló la descarga de una pantalla. Una vez por minuto, para no recargar sin fin.
  win.addEventListener('vite:preloadError', () => {
    if (Date.now() - Number(win.sessionStorage.getItem(RELOADED_KEY)) < RETRY_AFTER_MS) return
    win.sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
    reload()
  })
}
