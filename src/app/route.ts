import { useSyncExternalStore } from 'react'

/**
 * Rutas en el hash (#/ejercicio/…): GitHub Pages solo conoce index.html, y así
 * el gesto de volver del iPhone funciona sin configurar un servidor.
 */
export type Route = { name: 'today' } | { name: 'exercise'; id: string } | { name: 'week' } | { name: 'data' }

export const paths = {
  today: '#/',
  exercise: (id: string) => `#/ejercicio/${encodeURIComponent(id)}`,
  week: '#/semana',
  data: '#/datos',
}

export function parseRoute(hash: string): Route {
  const [, name, id] = hash.split('/')
  if (name === 'ejercicio' && id) return { name: 'exercise', id: decodeURIComponent(id) }
  if (name === 'semana') return { name: 'week' }
  if (name === 'datos') return { name: 'data' }
  return { name: 'today' }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (notify) => {
      window.addEventListener('hashchange', notify)
      return () => window.removeEventListener('hashchange', notify)
    },
    () => window.location.hash,
  )
  return parseRoute(hash)
}
