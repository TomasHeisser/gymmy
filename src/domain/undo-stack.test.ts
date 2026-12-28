import { expect, it } from 'vitest'
import { pushChange } from './undo-stack'

it('escribir de corrido en un campo se deshace de una vez, hasta el valor del principio', () => {
  const typing = pushChange(pushChange([], { id: 'a', field: 'repsMax', before: 10 }), { id: 'a', field: 'repsMax', before: 1 })
  expect(typing).toEqual([{ id: 'a', field: 'repsMax', before: 10 }])
})

it('otro campo u otro ejercicio son cambios aparte', () => {
  const first = pushChange([], { id: 'a', field: 'sets', before: 3 })
  expect(pushChange(first, { id: 'a', field: 'repsMin', before: 6 })).toHaveLength(2)
  expect(pushChange(first, { id: 'b', field: 'sets', before: 3 })).toHaveLength(2)
})
