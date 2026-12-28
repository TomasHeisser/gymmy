import { useCallback, useEffect, useState } from 'react'
import { parseRoute, paths, type Route } from './route'

/**
 * Memoria de cada pantalla visitada: dónde se había bajado y qué se había buscado.
 * Va por entrada del historial y no por dirección, así entrar de nuevo por una
 * pestaña empieza de cero y volver atrás, no. Sin la API de navegación (iOS 26.1 o
 * anterior), todo funciona igual, pero las pantallas abren desde arriba.
 */
const navigation = typeof window === 'undefined' ? undefined : window.navigation
const places = new Map<string, number>()
const values = new Map<string, unknown>()
const currentId = () => navigation?.currentEntry?.id ?? null

if (navigation) {
  // El navegador lo intenta antes de que la pantalla tenga contenido, y queda arriba.
  window.history.scrollRestoration = 'manual'
  navigation.addEventListener('currententrychange', (event) => places.set(event.from.id, window.scrollY))
}

/** Cuánto se cuida el lugar: alcanza para que cargue la lista y el teléfono termine de acomodar la pantalla. */
const RESTORE_LIMIT_MS = 1000

/**
 * Deja la pantalla en `top`. Con una sola orden no alcanza: la lista puede no haber
 * cargado, y el iPhone a veces repone después el lugar de la pantalla anterior.
 */
function restore(top: number): () => void {
  function keep() {
    if (Math.abs(window.scrollY - top) >= 1) window.scrollTo(0, top)
  }
  const observer = new ResizeObserver(keep)
  // Si la persona ya está moviendo la pantalla, manda ella.
  const events = ['touchstart', 'pointerdown', 'wheel', 'keydown'] as const
  const timer = setTimeout(stop, RESTORE_LIMIT_MS)
  function stop() {
    clearTimeout(timer)
    observer.disconnect()
    window.removeEventListener('scroll', keep)
    events.forEach((name) => window.removeEventListener(name, stop))
  }
  window.addEventListener('scroll', keep, { passive: true })
  events.forEach((name) => window.addEventListener(name, stop, { passive: true }))
  observer.observe(document.body)
  keep()
  return stop
}

/**
 * Va en cada pantalla: una nueva abre desde arriba; al volver, donde se había dejado.
 * Si un componente muestra varias pantallas sin desmontarse, `screen` dice cuál es.
 */
export function usePlace(screen = ''): void {
  useEffect(() => restore(places.get(currentId() ?? '') ?? 0), [screen])
}

/** Como `useState`, pero al volver atrás conserva el valor. Para búsquedas y filtros. */
export function useKept<T>(name: string, initial: T): [T, (value: T) => void] {
  const [key] = useState(() => `${currentId()}/${name}`)
  const [value, setValue] = useState<T>(() => (currentId() && values.has(key) ? (values.get(key) as T) : initial))
  const change = useCallback((next: T) => {
    values.set(key, next)
    setValue(next)
  }, [key])
  return [value, change]
}

/** Dirección (`#/…`) de la pantalla anterior, o `null` si no hay o no se sabe. */
function previousHash(): string | null {
  const index = navigation?.currentEntry?.index ?? 0
  const url = index > 0 ? navigation?.entries()[index - 1]?.url : null
  return url ? new URL(url).hash || paths.today : null
}

/** Si esa pantalla es la anterior, vuelve a ella tal como estaba; si no, la abre. */
export function goTo(hash: string): void {
  if (previousHash() === hash) window.history.back()
  else window.location.hash = hash
}

/** Reemplaza la pantalla actual, para que volver no abra algo que ya no existe. */
export function replaceWith(hash: string): void {
  if (previousHash() === hash) window.history.back()
  else window.location.replace(hash)
}

const NAMES: Partial<Record<Route['name'], string>> = {
  today: 'Hoy', history: 'Historial', routines: 'Rutinas', routine: 'Rutina', progress: 'Progreso', exerciseProgress: 'Progreso', summary: 'Resumen', exercise: 'Ejercicio',
}

/** El catálogo vive dentro de Rutinas, pero para volver tiene nombre propio. */
function nameOf(route: Route): string | undefined {
  return route.name === 'routines' && route.view === 'ejercicios' ? 'Ejercicios' : NAMES[route.name]
}

interface Target {
  href: string
  label: string
}

/** De dónde se vino. Si no se sabe, `fallback`. No cambia mientras la pantalla está abierta. */
export function useCameFrom(fallback: Target): Target {
  const [from] = useState((): Target | null => {
    const href = previousHash()
    const label = href && nameOf(parseRoute(href))
    return label ? { href, label } : null
  })
  return from ?? fallback
}
