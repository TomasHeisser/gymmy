import { describe, expect, it } from 'vitest'
import { keyboardHeight } from './keyboard-height'

describe('keyboardHeight', () => {
  it('sin teclado no hay nada tapado', () => {
    expect(keyboardHeight(874, { height: 874, offsetTop: 0, scale: 1 })).toBe(0)
  })

  it('mide lo que tapa el teclado', () => {
    expect(keyboardHeight(874, { height: 514, offsetTop: 0, scale: 1 })).toBe(360)
  })

  it('descuenta lo que el teléfono ya corrió la página', () => {
    expect(keyboardHeight(874, { height: 514, offsetTop: 100, scale: 1 })).toBe(260)
  })

  it('no confunde ampliar con los dedos con un teclado', () => {
    expect(keyboardHeight(874, { height: 437, offsetTop: 0, scale: 2 })).toBe(0)
  })
})
