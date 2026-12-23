/**
 * Al publicar, el service worker reemplaza la versión guardada y borra la anterior,
 * aunque la app siga abierta. Las pantallas que se descargan aparte dejan de existir
 * para la app vieja, y abrirlas falla. Por eso hay que recargar.
 */
const RETRY_AFTER_MS = 60_000
const RELOADED_KEY = 'gymmy-recargada'

let reloading = false
/** Mientras recarga no hay que mostrar errores: son de la versión que se va. */
export const isReloading = () => reloading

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

  serviceWorker?.addEventListener('controllerchange', () => {
    // La primera instalación también avisa, pero ya es la versión actual.
    if (hadVersion) isOutdated = true
    hadVersion = true
  })
  // Al cambiar de pantalla, para no interrumpir mientras se anota una serie.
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
