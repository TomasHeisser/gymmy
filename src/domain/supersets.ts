import { needsRest, restAfter } from './set-edits'
import type { SetValues } from './types'

export interface SupersetMember {
  id: string
  restSeconds: number
  sets: (SetValues & { completedAt: string | null })[]
}

/** Separa los ejercicios de un día en bloques. Un ejercicio suelto es un bloque de uno. */
export function toBlocks<T extends { supersetGroup: string | null }>(exercises: T[]): T[][] {
  const blocks: T[][] = []
  for (const exercise of exercises) {
    const last = blocks.at(-1)
    if (last && exercise.supersetGroup !== null && last[0]?.supersetGroup === exercise.supersetGroup) last.push(exercise)
    else blocks.push([exercise])
  }
  return blocks
}

const working = (m: SupersetMember) => m.sets.filter((s) => s.type === 'working')
export const countDone = (m: SupersetMember) => working(m).filter((s) => s.completedAt !== null).length
const hasOpen = (m: SupersetMember) => countDone(m) < working(m).length

/** Un drop va pegado a la serie recién hecha: mientras falte, no se cambia de ejercicio. */
function owesDrop(m: SupersetMember): boolean {
  const last = m.sets.findLastIndex((s) => s.completedAt !== null)
  return last !== -1 && !needsRest(m.sets, last)
}

/**
 * Ejercicio al que le toca: el que lleva menos series efectivas, en el orden de
 * la rutina. Los que ya terminaron las suyas quedan afuera, así que con distinta
 * cantidad de series las que sobran se hacen seguidas, con descanso.
 */
export function supersetTurn(members: SupersetMember[]): string | null {
  const dropping = members.find(owesDrop)
  if (dropping) return dropping.id
  const open = members.filter(hasOpen)
  const fewest = Math.min(...open.map(countDone))
  return open.find((m) => countDone(m) === fewest)?.id ?? null
}

/** Segundos de descanso después de confirmar una serie. 0 si sigue otro ejercicio o un drop. */
export function supersetRest(members: SupersetMember[], id: string, index: number): number {
  const current = members.find((m) => m.id === id)
  if (!current || !needsRest(current.sets, index)) return 0
  if (current.sets[index]?.type === 'warmup') return restAfter(current.sets, index, current.restSeconds)
  // Solo espera a quien está una serie atrás: si está más lejos, se lo salteó y no hay vuelta que completar.
  const roundIsOpen = members.some((m) => m.id !== id && hasOpen(m) && countDone(m) === countDone(current) - 1)
  return roundIsOpen ? 0 : Math.max(...members.map((m) => m.restSeconds))
}
