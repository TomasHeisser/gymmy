import { loadCloud } from '../sync/start'
import type { AlertMode } from './mode'
import { subscribe } from './subscribe'

export interface Rest {
  endsAt: string
  next: string | null
}

/** Lo que espera la función `avisar-descanso`. */
export interface RestAlert extends Rest {
  subscription: PushSubscriptionJSON
  deviceId: string
  silent: boolean
}

const TEST_SECONDS = 10
/** Con la app a la vista, cuánto antes del final se cancela el aviso: lo justo para que la nube se entere. */
export const QUIET_MS = 4_000
/** Fijo y aparte: probar en medio de un descanso no cancela el aviso de verdad. */
const TEST_DEVICE = '00000000-0000-4000-8000-000000000000'
const DEVICE_KEY = 'gymmy-dispositivo'
const REQUESTED_KEY = 'gymmy-aviso-pedido'

function getDeviceId(): string {
  const saved = localStorage.getItem(DEVICE_KEY)
  if (saved) return saved
  const id = crypto.randomUUID()
  localStorage.setItem(DEVICE_KEY, id)
  return id
}

/** Un aviso por descanso, aunque la app se cierre y se vuelva a abrir. */
export const shouldRequest = (rest: Rest, mode: AlertMode, requested: string | null, now: number) =>
  mode !== 'off' && rest.endsAt !== requested && Date.parse(rest.endsAt) > now

let last: Promise<unknown> = Promise.resolve()

/** De a uno y en orden: si no, saltear un descanso recién empezado podría llegar antes que el pedido. */
function enqueue(task: () => Promise<void>): Promise<void> {
  const next = last.catch(() => undefined).then(task)
  last = next
  return next
}

export const requestAlert = (rest: Rest, mode: AlertMode) => enqueue(async () => {
  if (!shouldRequest(rest, mode, localStorage.getItem(REQUESTED_KEY), Date.now())) return
  await send({ ...rest, deviceId: getDeviceId(), silent: mode === 'silent' })
  localStorage.setItem(REQUESTED_KEY, rest.endsAt)
})

/** Se salteó el descanso o terminó el entrenamiento. Si falla, se puede volver a llamar. */
export const cancelAlert = () => enqueue(async () => {
  const requested = localStorage.getItem(REQUESTED_KEY)
  if (requested === null) return
  if (Date.parse(requested) > Date.now()) await setAwaited(null)
  localStorage.removeItem(REQUESTED_KEY)
})

const setAwaited = async (endsAt: string | null) => (await loadCloud()).setAwaitedRest(getDeviceId(), endsAt)

/**
 * Con la app a la vista el aviso está de más: el timer se ve en todas las pantallas.
 * Devuelve cómo dejar de vigilar.
 */
export function muteWhileVisible(
  endsAt: string,
  setEndsAt: (endsAt: string | null) => Promise<void> = (value) => enqueue(() => setAwaited(value)),
  doc: Document = document,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let muted = false

  function update() {
    clearTimeout(timer)
    const left = Date.parse(endsAt) - Date.now()
    if (left <= 0) return
    const visible = doc.visibilityState === 'visible'
    if (visible && left > QUIET_MS) {
      timer = setTimeout(update, left - QUIET_MS)
      return
    }
    // Si se fue de la app en los últimos segundos, lo vuelve a esperar.
    if (visible === muted) return
    muted = visible
    void setEndsAt(visible ? null : endsAt).catch(console.error)
  }
  update()
  doc.addEventListener('visibilitychange', update)
  return () => {
    clearTimeout(timer)
    doc.removeEventListener('visibilitychange', update)
  }
}

/** Devuelve en cuántos segundos llega. */
export async function requestTest(mode: AlertMode): Promise<number> {
  await send({ deviceId: TEST_DEVICE, next: null, silent: mode === 'silent', endsAt: new Date(Date.now() + TEST_SECONDS * 1000).toISOString() })
  return TEST_SECONDS
}

async function send(alert: Omit<RestAlert, 'subscription'>): Promise<void> {
  const [subscription, cloud] = await Promise.all([subscribe(), loadCloud()])
  await cloud.sendRestAlert({ ...alert, subscription })
}
