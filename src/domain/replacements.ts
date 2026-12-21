import type { Muscle } from './types'

interface Candidate {
  id: string
  name: string
  primaryMuscle: Muscle
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** RF-26: opciones para reemplazar un ejercicio, separadas por si trabajan el mismo músculo primario. */
export function findReplacements<T extends Candidate>(catalog: T[], original: Candidate, search: string) {
  const words = normalize(search).split(/\s+/)
  const found = catalog
    .filter((e) => e.id !== original.id && words.every((w) => normalize(e.name).includes(w)))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return {
    sameMuscle: found.filter((e) => e.primaryMuscle === original.primaryMuscle),
    others: found.filter((e) => e.primaryMuscle !== original.primaryMuscle),
  }
}
