import { loadCloud } from '../sync/start'
import type { AlertMode } from './mode'
import { subscribe } from './subscribe'

export interface Rest {
  sessionId: string
  startedAt: string
  endsAt: string
  next: string | null
}

/** Lo que espera la función `avisar-descanso`. */
export interface RestAlert extends Omit<Rest, 'sessionId'> {
  subscription: PushSubscriptionJSON
  sessionId: string | null
  silent: boolean
}

const TEST_SECONDS = 10
const REQUESTED_KEY = 'gymmy-aviso-pedido'

/** Un aviso por descanso, aunque la app se cierre y se vuelva a abrir. */
export const shouldRequest = (rest: Rest, mode: AlertMode, requested: string | null, now: number) =>
  mode !== 'off' && rest.endsAt !== requested && Date.parse(rest.endsAt) > now

let sending: string | null = null

export async function requestAlert(rest: Rest, mode: AlertMode): Promise<void> {
  if (sending === rest.endsAt || !shouldRequest(rest, mode, localStorage.getItem(REQUESTED_KEY), Date.now())) return
  sending = rest.endsAt
  try {
    await send({ ...rest, silent: mode === 'silent' })
    localStorage.setItem(REQUESTED_KEY, rest.endsAt)
  } finally {
    sending = null
  }
}

/** Devuelve en cuántos segundos llega. */
export async function requestTest(mode: AlertMode): Promise<number> {
  const now = Date.now()
  await send({
    sessionId: null, next: null, silent: mode === 'silent',
    startedAt: new Date(now).toISOString(), endsAt: new Date(now + TEST_SECONDS * 1000).toISOString(),
  })
  return TEST_SECONDS
}

async function send(alert: Omit<RestAlert, 'subscription'>): Promise<void> {
  const [subscription, cloud] = await Promise.all([subscribe(), loadCloud()])
  await cloud.sendRestAlert({ ...alert, subscription })
}
