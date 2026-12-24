import { matchesSearch } from './routine-edits'
import type { Muscle } from './types'

interface Candidate {
  id: string
  name: string
  primaryMuscle: Muscle
}

/**
 * RF-26: opciones para reemplazar un ejercicio, separadas por si trabajan el mismo músculo primario.
 * `textOf` es el texto en el que se busca.
 */
export function findReplacements<T extends Candidate>(catalog: T[], original: Candidate, search: string, textOf: (e: T) => string) {
  const found = catalog
    .filter((e) => e.id !== original.id && matchesSearch(textOf(e), search))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return {
    sameMuscle: found.filter((e) => e.primaryMuscle === original.primaryMuscle),
    others: found.filter((e) => e.primaryMuscle !== original.primaryMuscle),
  }
}
