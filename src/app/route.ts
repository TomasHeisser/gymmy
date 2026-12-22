import { useSyncExternalStore } from 'react'

/**
 * Rutas en el hash (#/ejercicio/…): GitHub Pages solo conoce index.html, y así
 * el gesto de volver del iPhone funciona sin configurar un servidor.
 */
const SCREENS = {
  today: '',
  week: 'semana',
  history: 'historial',
  routines: 'rutinas',
  progress: 'progreso',
  body: 'cuerpo',
  data: 'datos',
} as const

const DETAILS = {
  exercise: 'ejercicio',
  workout: 'entrenamiento',
  summary: 'resumen',
  routine: 'rutina',
  exerciseProgress: 'progreso-ejercicio',
} as const

type Screen = keyof typeof SCREENS
type Detail = keyof typeof DETAILS

export type Route = { name: Screen } | { name: Detail; id: string }

const detail = (name: Detail) => (id: string) => `#/${DETAILS[name]}/${encodeURIComponent(id)}`

export const paths = {
  today: '#/',
  week: '#/semana',
  history: '#/historial',
  routines: '#/rutinas',
  progress: '#/progreso',
  body: '#/cuerpo',
  data: '#/datos',
  exercise: detail('exercise'),
  workout: detail('workout'),
  summary: detail('summary'),
  routine: detail('routine'),
  exerciseProgress: detail('exerciseProgress'),
}

const findName = <T extends string>(map: Record<T, string>, segment: string) =>
  (Object.keys(map) as T[]).find((name) => map[name] === segment)

export function parseRoute(hash: string): Route {
  const [, segment = '', id] = hash.split('/')
  const detailName = findName(DETAILS, segment)
  if (detailName && id) return { name: detailName, id: decodeURIComponent(id) }
  return { name: findName(SCREENS, segment) ?? 'today' }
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
