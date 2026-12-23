import { useEffect, useSyncExternalStore } from 'react'
import { paths } from '../../app/route'

/**
 * Subpantallas en el hash, después de la ruta que conoce App: así el gesto de
 * volver del iPhone va del formulario a la lista y no sale de la sección.
 */
const join = (base: string, ...parts: string[]) => [base, ...parts.map(encodeURIComponent)].join('/')

export const CATALOG = 'ejercicios'
export const ALL = 'todas'
export const ADD = 'agregar'
export const DATA = 'datos'

export const links = {
  all: join(paths.routines, ALL),
  catalog: join(paths.routines, CATALOG),
  catalogExercise: (id: string) => join(paths.routines, CATALOG, id),
  day: (routineId: string, dayId: string) => join(paths.routine(routineId), dayId),
  addExercise: (routineId: string, dayId: string) => join(paths.routine(routineId), dayId, ADD),
  planned: (routineId: string, dayId: string, id: string) => join(paths.routine(routineId), dayId, id),
  plannedData: (routineId: string, dayId: string, id: string) => join(paths.routine(routineId), dayId, id, DATA),
}

function subscribe(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

/** Partes del hash después de los primeros `skip` segmentos, sin contar el `#`. */
export function useSubpath(skip: number): string[] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return hash.split('/').slice(skip + 1).map(decodeURIComponent)
}

/** Reemplaza la pantalla actual, para que volver no abra un formulario ya guardado. */
export const leaveTo = (hash: string) => window.location.replace(hash)

/** Al cambiar solo el hash, el navegador deja el scroll donde estaba y un formulario se abriría por el final. */
export function useScrollToTop(): void {
  // Con llaves: en navegadores nuevos scrollTo devuelve una promesa, y React la tomaría como función de limpieza.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
}
