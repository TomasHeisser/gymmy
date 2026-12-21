import { expect, it } from 'vitest'
import { restAt } from './rest'
import { needsRest } from './set-edits'

const start = '2026-12-21T12:00:00.000Z'
const end = '2026-12-21T12:02:00.000Z'
const at = (seconds: number) => Date.parse(start) + seconds * 1000
const set = (type: 'working' | 'drop', completedAt: string | null = null) => ({ id: null, type, weightKg: 10, reps: 10, completedAt })

it('calcula lo que falta por diferencia de horas', () => {
  expect(restAt(start, end, at(0))).toEqual({ secondsLeft: 120, progress: 0 })
  expect(restAt(start, end, at(90))).toEqual({ secondsLeft: 30, progress: 0.75 })
})

it('sigue bien si la app estuvo pausada', () => expect(restAt(start, end, at(300))).toEqual({ secondsLeft: 0, progress: 1 }))
it('se oculta 10 minutos después de terminar', () => expect(restAt(start, end, at(121 + 600))).toBeNull())
it('sin descanso no muestra nada', () => expect(restAt(null, null, at(0))).toBeNull())

it('no descansa entre una serie y su drop', () => {
  expect(needsRest([set('working'), set('drop')], 0)).toBe(false)
  expect(needsRest([set('working'), set('working')], 0)).toBe(true)
  expect(needsRest([set('working')], 0)).toBe(true)
})
