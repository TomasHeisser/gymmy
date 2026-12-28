import { useSyncExternalStore } from 'react'
import { replaceWith } from '../../app/history'
import { allowLeaving } from '../../app/leave-guard'
import { paths } from '../../app/route'

/**
 * Subpantallas en el hash, después de la ruta que conoce App: así el gesto de
 * volver del iPhone va del formulario a la lista y no sale de la sección.
 */
const join = (base: string, ...parts: string[]) => [base, ...parts.map(encodeURIComponent)].join('/')

export const CATALOG = 'ejercicios'
export const COMPARE = 'comparar'
export const ADD = 'agregar'
export const DATA = 'datos'

export const links = {
  catalog: join(paths.routines, CATALOG),
  catalogExercise: (id: string) => join(paths.routines, CATALOG, id),
  catalogExerciseData: (id: string) => join(paths.routines, CATALOG, id, DATA),
  compare: join(paths.routines, COMPARE),
  /** Sin día elegido: en el teléfono abre el primero; con ancho de sobra, todos. */
  board: (routineId: string) => paths.routine(routineId),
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
export function leaveTo(hash: string): void {
  allowLeaving()
  replaceWith(hash)
}
