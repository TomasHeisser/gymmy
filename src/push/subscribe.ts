import type { AlertMode } from './mode'

/** Clave pública con la que el servicio de avisos reconoce a nuestro servidor. Sin ella no hay avisos. */
export const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

/** En iPhone solo existe con la app abierta desde el ícono. */
export const canNotify = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator

/** Hay que llamarla directo desde un toque: si no, iOS no muestra la pregunta. */
export const askPermission = async () => (await Notification.requestPermission()) === 'granted'

/** Devuelve la suscripción de este dispositivo; la crea si no existe. */
export async function subscribe(): Promise<PushSubscriptionJSON> {
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration?.active) throw new Error('El service worker todavía no está activo')
  return (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidPublicKey })).toJSON()
}

/** El mismo aviso que manda la nube (`avisar-descanso`), pero sin internet. */
export async function showRestOver(next: string | null, mode: AlertMode): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration()
  await registration?.showNotification('Descanso terminado', {
    body: next ? `Sigue ${next}` : '¡A entrenar!', lang: 'es', tag: 'descanso', icon: 'icon-192.png',
    silent: mode === 'silent', data: { navigate: registration.scope },
  })
}

/** Saca de la pantalla bloqueada los avisos que ya no sirven. */
export async function clearNotifications(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration()
  for (const notification of (await registration?.getNotifications?.({ tag: 'descanso' })) ?? []) notification.close()
}
