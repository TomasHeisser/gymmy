/**
 * Lo que cambió en esta versión, para quien ya usaba la app. Hasta tres renglones,
 * solo de lo que se nota al usarla. Si no hay nada para contar, no se toca: el
 * aviso aparece una vez por cada `id`.
 */
export const CHANGES = {
  id: '2026-12-28',
  lines: [
    'El peso sube recién cuando lo confirmás dos veces.',
    'En Historial, tocá un día para ver qué hiciste.',
    'Progreso muestra qué ejercicios suben y cuánto te falta por músculo.',
  ],
}

const KEY = 'gymmy-novedades'

/** Sin almacenamiento (navegación privada), mejor no mostrarlo que mostrarlo siempre. */
export function hasUnseenChanges(): boolean {
  try {
    return localStorage.getItem(KEY) !== CHANGES.id
  } catch {
    return false
  }
}

export function markChangesSeen(): void {
  try {
    localStorage.setItem(KEY, CHANGES.id)
  } catch { /* Ver arriba. */ }
}
