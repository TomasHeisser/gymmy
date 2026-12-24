import { expect, it } from 'vitest'
import { findReplacements } from './replacements'

const hack = { id: '1', name: 'Hack squat', primaryMuscle: 'quads' as const }
const catalog = [
  hack,
  { id: '2', name: 'Prensa', primaryMuscle: 'quads' as const },
  { id: '3', name: 'Extensión de cuádriceps', primaryMuscle: 'quads' as const },
  { id: '4', name: 'Extensión de tríceps', primaryMuscle: 'triceps' as const },
]
const find = (search: string) => {
  const { sameMuscle, others } = findReplacements(catalog, hack, search, (e) => e.name)
  return [sameMuscle.map((e) => e.id), others.map((e) => e.id)]
}

it('separa los del mismo músculo, en orden alfabético y sin el original', () => expect(find('')).toEqual([['3', '2'], ['4']]))
it('busca sin tildes ni mayúsculas y en cualquier orden', () => {
  expect(find('EXTENSION')).toEqual([['3'], ['4']])
  expect(find('triceps ext')).toEqual([[], ['4']])
})
