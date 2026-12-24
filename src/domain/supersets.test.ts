import { describe, expect, it } from 'vitest'
import { supersetRest, type SupersetMember, supersetTurn, toBlocks } from './supersets'
import type { SetType } from './types'

const set = (done: boolean, type: SetType = 'working') => ({ type, weightKg: 20, reps: 10, completedAt: done ? '2026-12-21T12:00:00Z' : null })
/** `done` de `total` series efectivas. */
const member = (id: string, done: number, total: number, restSeconds = 120): SupersetMember =>
  ({ id, restSeconds, sets: Array.from({ length: total }, (_, i) => set(i < done)) })

describe('toBlocks', () => {
  const blocks = (...groups: (string | null)[]) => toBlocks(groups.map((supersetGroup) => ({ supersetGroup }))).map((b) => b.length)
  it('junta los contiguos con el mismo valor', () => expect(blocks(null, 'a', 'a', 'b', 'b', 'b', null)).toEqual([1, 2, 3, 1]))
  it('los sueltos no se juntan entre sí', () => expect(blocks(null, null)).toEqual([1, 1]))
  it('un grupo de uno o separado queda suelto', () => expect(blocks('a', null, 'a')).toEqual([1, 1, 1]))
})

describe('vuelta de la superserie', () => {
  it('después de A sigue B sin descanso', () => {
    const members = [member('a', 1, 3), member('b', 0, 3)]
    expect(supersetTurn(members)).toBe('b')
    expect(supersetRest(members, 'a', 0)).toBe(0)
  })

  it('al completar la vuelta descansa lo que pide el más exigente y vuelve a A', () => {
    const members = [member('a', 1, 3, 180), member('b', 1, 3, 90)]
    expect(supersetTurn(members)).toBe('a')
    expect(supersetRest(members, 'b', 0)).toBe(180)
  })

  it('se puede empezar por B', () => {
    const members = [member('a', 0, 3), member('b', 1, 3)]
    expect(supersetTurn(members)).toBe('a')
    expect(supersetRest(members, 'b', 0)).toBe(0)
  })

  it('con tres ejercicios pasa por todos antes de descansar', () => {
    expect(supersetTurn([member('a', 1, 2), member('b', 1, 2), member('c', 0, 2)])).toBe('c')
    expect(supersetRest([member('a', 1, 2), member('b', 1, 2), member('c', 0, 2)], 'b', 0)).toBe(0)
    expect(supersetRest([member('a', 1, 2), member('b', 1, 2), member('c', 1, 2)], 'c', 0)).toBe(120)
  })

  it('las series que sobran se hacen seguidas, con descanso', () => {
    const members = [member('a', 2, 2), member('b', 3, 4)]
    expect(supersetTurn(members)).toBe('b')
    expect(supersetRest(members, 'b', 2)).toBe(120)
    expect(supersetRest([member('a', 4, 4), member('b', 3, 3)], 'a', 3)).toBe(120)
  })

  it('si se saltea B, A vuelve a tener descanso', () => expect(supersetRest([member('a', 2, 3), member('b', 0, 3)], 'a', 1)).toBe(120))
  it('sin series por hacer no le toca a nadie', () => expect(supersetTurn([member('a', 2, 2), member('b', 2, 2)])).toBeNull())

  it('un drop se hace antes de pasar a B', () => {
    const b = member('b', 0, 2)
    const pending = { ...member('a', 0, 0), sets: [set(true), set(false, 'drop'), set(false)] }
    expect(supersetTurn([pending, b])).toBe('a')
    expect(supersetRest([pending, b], 'a', 0)).toBe(0)

    const dropped = { ...pending, sets: [set(true), set(true, 'drop'), set(false)] }
    expect(supersetTurn([dropped, b])).toBe('b')
    expect(supersetRest([dropped, b], 'a', 1)).toBe(0)
  })

  it('un drop en B completa la vuelta', () => {
    const b = { ...member('b', 0, 0), sets: [set(true), set(true, 'drop'), set(false)] }
    expect(supersetRest([member('a', 1, 2), b], 'b', 1)).toBe(120)
  })

  it('un drop olvidado no traba la superserie', () => {
    const a = { ...member('a', 0, 0), sets: [set(true), set(false, 'drop'), set(true), set(false)] }
    expect(supersetTurn([a, member('b', 1, 2)])).toBe('b')
  })

  it('una aproximación descansa 1:30, o menos si el ejercicio descansa menos', () => {
    const a = (rest: number) => ({ ...member('a', 0, 0, rest), sets: [set(true, 'warmup'), set(false)] })
    expect(supersetRest([a(180), member('b', 0, 2, 180)], 'a', 0)).toBe(90)
    expect(supersetRest([a(60), member('b', 0, 2, 180)], 'a', 0)).toBe(60)
  })
})
