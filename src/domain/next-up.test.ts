import { describe, expect, it } from 'vitest'
import { findNextUp } from './next-up'

const exercise = (id: string, done = 0, more: { doneOn?: string; supersetId?: string } = {}) =>
  ({ id, sets: 3, done, doneOn: null, supersetId: null, ...more })

describe('findNextUp', () => {
  it('propone el primero sin hacer', () => {
    expect(findNextUp([exercise('a', 3), exercise('b'), exercise('c')])).toBe('b')
  })

  it('prefiere el que quedó empezado, aunque esté más abajo', () => {
    expect(findNextUp([exercise('a'), exercise('b', 1), exercise('c')])).toBe('b')
  })

  it('saltea lo ya hecho en otro entrenamiento de la semana', () => {
    expect(findNextUp([exercise('a', 0, { doneOn: '2026-12-21' }), exercise('b')])).toBe('b')
  })

  it('en una superserie, pasa al que lleva menos series', () => {
    const s = { supersetId: 's' }
    expect(findNextUp([exercise('a', 1, s), exercise('b', 0, s)])).toBe('b')
    expect(findNextUp([exercise('a', 1, s), exercise('b', 1, s)])).toBe('a')
    expect(findNextUp([exercise('a', 3, s), exercise('b', 2, s)])).toBe('b')
  })

  it('no propone nada si está todo hecho', () => {
    expect(findNextUp([exercise('a', 3)])).toBeNull()
    expect(findNextUp([])).toBeNull()
  })
})
