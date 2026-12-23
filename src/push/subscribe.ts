/** Clave pública con la que el servicio de avisos reconoce a nuestro servidor. Sin ella no hay avisos. */
export const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

/** En iPhone solo existe con la app abierta desde el ícono. */
export const canNotify = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator

export type SubscribeError = 'denied' | 'not-installed'

/** Pide permiso y suscribe este dispositivo. Hay que llamarla directo desde un toque: si no, iOS no muestra la pregunta. */
export async function subscribe(key: string): Promise<PushSubscription | SubscribeError> {
  if ((await Notification.requestPermission()) !== 'granted') return 'denied'
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration?.active) return 'not-installed'
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
}
