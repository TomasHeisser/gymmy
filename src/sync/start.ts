import { setStatus } from './status'

export const STORAGE_KEY = 'gymmy-auth'

// Sin estas variables no hay nube: el build descarta el import de abajo y la app queda local.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const isCloudConfigured = Boolean(url && publishableKey)

type Cloud = ReturnType<typeof import('./cloud').createCloud>
let cloud: Promise<Cloud> | undefined

export async function loadCloud(): Promise<Cloud> {
  if (!url || !publishableKey) throw new Error('La nube no está configurada')
  cloud ??= import('./cloud').then((m) => m.createCloud(url, publishableKey))
  // Sin señal la descarga falla. No se guarda el error, para poder reintentar.
  cloud.catch(() => (cloud = undefined))
  return cloud
}

export interface AuthCallback {
  code: string | null
  error: string | null
}

/**
 * Respuesta de Google. Con PKCE el código llega en `?code=` y no pisa las rutas
 * del hash; los errores pueden llegar en cualquiera de los dos lugares.
 */
export function readCallback(location: { search: string; hash: string }): AuthCallback | null {
  const query = new URLSearchParams(location.search)
  const hash = new URLSearchParams(location.hash.replace(/^#\/?/, ''))
  const error = query.get('error_description') ?? query.get('error') ?? hash.get('error_description') ?? hash.get('error')
  const code = query.get('code')
  return code || error ? { code, error } : null
}

let started: Promise<void> | undefined

/** Se llama al abrir la app. Supabase se carga solo si hay una sesión guardada o se vuelve de Google. */
export function startCloud(): Promise<void> {
  started ??= start().catch(() => {
    started = undefined
    setStatus({ phase: 'signed-out', message: 'No se pudo conectar con la nube. Probá de nuevo con señal.' })
  })
  return started
}

async function start(): Promise<void> {
  if (!isCloudConfigured) return
  const callback = readCallback(window.location)
  if (callback) {
    // El código sirve una sola vez: se saca de la dirección para que recargar no lo repita.
    history.replaceState(null, '', `${window.location.pathname}#/datos`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }
  if (!callback && localStorage.getItem(STORAGE_KEY) === null) {
    setStatus({ phase: 'signed-out', message: '' })
    return
  }
  await (await loadCloud()).start(callback)
}
