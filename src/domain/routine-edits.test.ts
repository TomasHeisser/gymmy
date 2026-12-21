import { describe, expect, it } from 'vitest'
import {
  checkExercise, checkName, checkPrescription, type ExerciseValues, fitOpenSets, historyEffects, matchesSearch, moveExercise, tidyGroups, toggleLink,
} from './routine-edits'
import type { SetType } from './types'

/** 'a b1 c1' → a suelto, b y c en el grupo 1. */
const parse = (text: string) => text.split(' ').map((t) => ({ id: t[0]!, supersetGroup: t[1] ?? null }))
const print = (items: { id: string; supersetGroup: string | null }[]) => items.map((i) => i.id + (i.supersetGroup ?? '')).join(' ')

describe('validación', () => {
  it.each([
    [{ sets: 0, repsMin: 8, repsMax: 12 }, /series/],
    [{ sets: 11, repsMin: 8, repsMax: 12 }, /series/],
    [{ sets: null, repsMin: 8, repsMax: 12 }, /series/],
    [{ sets: 3, repsMin: null, repsMax: 12 }, /reps van/],
    [{ sets: 3, repsMin: 0, repsMax: 12 }, /reps van/],
    [{ sets: 3, repsMin: 13, repsMax: 12 }, /mínimas/],
  ])('rechaza %o', (values, message) => expect(() => checkPrescription(values)).toThrow(message))

  it('acepta los extremos', () => {
    expect(checkPrescription({ sets: 1, repsMin: 5, repsMax: 5 })).toEqual({ sets: 1, repsMin: 5, repsMax: 5 })
    expect(checkPrescription({ sets: 10, repsMin: 1, repsMax: 100 }).sets).toBe(10)
  })

  it('no acepta un nombre en blanco y recorta los espacios', () => {
    expect(() => checkName('  ')).toThrow('Falta el nombre')
    expect(checkName(' Lower ')).toBe('Lower')
  })

  const press: ExerciseValues = {
    name: 'Press', equipment: 'dumbbell', primaryMuscle: 'chest', secondaryMuscles: ['triceps'], isUnilateral: false,
    usesTwoDumbbells: true, weightStepKg: 2.5, defaultRestSeconds: 180, notes: '',
  }

  it('limpia combinaciones sin sentido del catálogo', () => {
    expect(checkExercise({ ...press, equipment: 'barbell', secondaryMuscles: ['chest', 'triceps'] }))
      .toMatchObject({ usesTwoDumbbells: false, secondaryMuscles: ['triceps'] })
    expect(() => checkExercise({ ...press, weightStepKg: 0 })).toThrow('incremento')
    expect(() => checkExercise({ ...press, weightStepKg: null })).toThrow('incremento')
  })

  it('RN-02: avisa qué cambia en el historial', () => {
    expect(historyEffects(press, { ...press })).toEqual([])
    expect(historyEffects({ ...press, usesTwoDumbbells: false }, { ...press, equipment: 'barbell' })).toEqual(['equipment'])
    expect(historyEffects(press, { ...press, equipment: 'smith' })).toEqual(['equipment', 'gym', 'volume'])
    expect(historyEffects(press, { ...press, isUnilateral: true })).toEqual(['volume'])
  })
})

it('el buscador ignora tildes, mayúsculas y orden', () => {
  expect(matchesSearch('Extensión de cuádriceps', 'CUADRICEPS exten')).toBe(true)
  expect(matchesSearch('Tirón', 'tirón')).toBe(true)
  expect(matchesSearch('Hack squat', 'press')).toBe(false)
  expect(matchesSearch('Hack squat', '')).toBe(true)
})

describe('superseries', () => {
  it.each([
    ['a b c', 'b', -1, 'b a c'],
    ['a b c', 'a', -1, 'a b c'],
    ['a b c', 'c', 1, 'a b c'],
    // Un ejercicio suelto saltea la superserie entera.
    ['a b1 c1 d', 'a', 1, 'b1 c1 a d'],
    ['a b1 c1 d', 'd', -1, 'a d b1 c1'],
    // Adentro cambia el orden; desde el extremo se mueve completa.
    ['a b1 c1 d', 'c', -1, 'a c1 b1 d'],
    ['a b1 c1 d', 'b', -1, 'b1 c1 a d'],
    ['a b1 c1 d2 e2', 'c', 1, 'a d2 e2 b1 c1'],
  ] as const)('mover en "%s" a %s (%i)', (items, id, step, expected) => {
    expect(print(moveExercise(parse(items), id, step))).toBe(expected)
  })

  it.each([
    ['a b c', 'a', 'aN bN c'],
    ['a1 b1 c', 'b', 'a1 b1 c1'],
    ['a b1 c1', 'a', 'a1 b1 c1'],
    ['a1 b1 c2 d2', 'b', 'a1 b1 c1 d1'],
    ['a1 b1 c', 'a', 'a b c'],
    ['a1 b1 c1', 'a', 'a bN cN'],
    ['a1 b1 c1 d1', 'b', 'a1 b1 cN dN'],
    ['a b', 'b', 'a b'],
  ])('unir o separar en "%s" desde %s', (items, id, expected) => {
    expect(print(toggleLink(parse(items), id, 'N'))).toBe(expected)
  })

  it('no deja un grupo de uno solo ni partido', () => {
    expect(print(tidyGroups(parse('a1 b c')))).toBe('a b c')
    expect(print(tidyGroups(parse('a1 b1 c d1 e1')))).toBe('a1 b1 c d e')
    expect(print(tidyGroups(parse('a1 b1 c')))).toBe('a1 b1 c')
  })
})

describe('series de un entrenamiento abierto', () => {
  const sets = (text: string) => text.split(' ').map((t, i) => ({
    id: String(i), type: ({ w: 'working', d: 'drop', c: 'warmup' } as Record<string, SetType>)[t[0]!]!, completedAt: t[1] ? 'hecha' : null,
  }))
  const show = (list: ReturnType<typeof sets>) => list.map((s) => s.type[0] + (s.completedAt ? '!' : '')).join(' ')

  it('agrega series sin hacer', () => {
    const result = fitOpenSets<{ id: string | null; type: SetType; completedAt: string | null }>(sets('w! w!'), 3)
    expect(result[2]).toEqual({ id: null, type: 'working', completedAt: null })
  })

  it.each([
    ['w! w w', 2, 'w! w'],
    ['w! w! w!', 1, 'w! w! w!'],
    ['w w! w', 1, 'w!'],
    ['w! w! d! w d', 2, 'w! w! d!'],
    ['w! w d!', 1, 'w! w d!'],
  ])('recorta "%s" a %i sin perder lo hecho', (text, planned, expected) => {
    expect(show(fitOpenSets(sets(text), planned)).replaceAll('warmup', 'c')).toBe(expected)
  })
})
