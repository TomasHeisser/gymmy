import { useSyncExternalStore } from 'react'

/**
 * Rutas en el hash (#/ejercicio/…): GitHub Pages solo conoce index.html, y así
 * el gesto de volver del iPhone funciona sin configurar un servidor.
 */
const SCREENS = {
  today: '',
  history: 'historial',
  routines: 'rutinas',
  progress: 'progreso',
  data: 'datos',
} as const

const DETAILS = {
  exercise: 'ejercicio',
  workout: 'entrenamiento',
  summary: 'resumen',
  routine: 'rutina',
  exerciseProgress: 'progreso-ejercicio',
} as const

/** Subpantallas de un ejercicio. El panel de opciones también va en la ruta: así volver lo cierra. */
export const PLAN = 'rutina'
export const OPTIONS = 'opciones'

type Screen = keyof typeof SCREENS
type Detail = keyof typeof DETAILS

/** `view` es la vista interna de una pantalla: va en la ruta para no perderla al volver atrás. */
export type Route = { name: Screen; view?: string } | { name: Detail; id: string }

const detail = (name: Detail) => (id: string) => `#/${DETAILS[name]}/${encodeURIComponent(id)}`

export const paths = {
  today: '#/',
  history: '#/historial',
  /** Abre ese día (AAAA-MM-DD). */
  historyDay: (date: string) => `#/historial/${date}`,
  routines: '#/rutinas',
  progress: '#/progreso',
  progressView: (view: string) => `#/progreso/${view}`,
  body: '#/progreso/cuerpo',
  data: '#/datos',
  exercise: detail('exercise'),
  /** Lo planeado en la rutina, sin salir del entrenamiento. */
  exercisePlan: (id: string) => `${detail('exercise')(id)}/${PLAN}`,
  exerciseOptions: (id: string) => `${detail('exercise')(id)}/${OPTIONS}`,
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
  return { name: findName(SCREENS, segment) ?? 'today', view: id }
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
