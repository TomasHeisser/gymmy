import { loadCloud } from '../sync/start'
import { holdAwake, isAwake, letSleep, stayAwake } from './awake'
import { type AlertMode, isCloudOff } from './mode'
import { showRestOver, subscribe } from './subscribe'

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
/** Cuánto antes del final se cancela el aviso de la nube si no hace falta: lo justo para que se entere. */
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
  if (isCloudOff()) return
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

const thisDevice = {
  setAwaited: (endsAt: string | null) => enqueue(async () => {
    if (!isCloudOff()) await setAwaited(endsAt)
  }),
  notify: showRestOver, isAwake, holdAwake, letSleep,
}

/**
 * Decide quién avisa que terminó el descanso. Con la app a la vista, nadie: el
 * timer se ve en todas las pantallas. Fuera de ella, la app si sigue despierta;
 * si iOS la durmió, este código no corre y avisa la nube.
 * Devuelve cómo dejar de vigilar.
 */
export function watchEnd({ endsAt, next }: Rest, mode: AlertMode, device = thisDevice, doc: Document = document): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let muted = false

  function update() {
    clearTimeout(timer)
    const left = Date.parse(endsAt) - Date.now()
    if (left <= 0) return device.letSleep()
    const isVisible = doc.visibilityState === 'visible'
    if (left > QUIET_MS) {
      timer = setTimeout(update, left - QUIET_MS)
      return
    }
    timer = setTimeout(() => void finish(), left)
    const mute = isVisible || device.isAwake()
    // Si se fue de la app en los últimos segundos y no quedó despierta, la nube lo vuelve a esperar.
    if (mute === muted) return
    muted = mute
    void device.setAwaited(mute ? null : endsAt).catch(console.error)
  }

  async function finish() {
    // Primero el aviso: al soltar el audio, iOS puede dormir la app en el acto.
    if (muted && doc.visibilityState !== 'visible') await device.notify(next, mode).catch(console.error)
    device.letSleep()
  }

  if (Date.parse(endsAt) > Date.now()) device.holdAwake()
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

/** La misma prueba, sin la nube. Como el audio tiene que empezar en el toque, no espera nada antes. */
export function testWithoutCloud(mode: AlertMode): number {
  stayAwake()
  holdAwake()
  setTimeout(() => void showRestOver(null, mode).catch(console.error).finally(letSleep), TEST_SECONDS * 1000)
  return TEST_SECONDS
}

async function send(alert: Omit<RestAlert, 'subscription'>): Promise<void> {
  const [subscription, cloud] = await Promise.all([subscribe(), loadCloud()])
  await cloud.sendRestAlert({ ...alert, subscription })
}
