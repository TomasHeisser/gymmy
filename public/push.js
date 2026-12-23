// Lo carga el service worker (vite.config.ts). Safari muestra solo los avisos con
// `web_push: 8030`; los demás navegadores, como Chrome en Android, necesitan esto.
self.addEventListener('push', (event) => {
  if (event.notification || !event.data) return
  const { title, navigate, ...options } = event.data.json().notification
  // Con `renotify` vuelve a avisar aunque el anterior siga en pantalla. En silencio, el navegador rechaza `vibrate`.
  const alert = options.silent ? {} : { renotify: true, vibrate: [200, 100, 200] }
  event.waitUntil(self.registration.showNotification(title, { ...options, ...alert, icon: 'icon-192.png', data: { navigate } }))
})

self.addEventListener('notificationclick', (event) => {
  const { navigate } = event.notification.data ?? {}
  if (!navigate) return
  event.notification.close()
  event.waitUntil((async () => {
    // Si la app ya está abierta, vuelve a donde estaba: recargarla perdería la pantalla.
    const [open] = await self.clients.matchAll({ type: 'window' })
    return open ? open.focus() : self.clients.openWindow(navigate)
  })())
})
