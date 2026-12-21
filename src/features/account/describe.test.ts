import { expect, it } from 'vitest'
import { describeSync } from './describe'

it('no dice "todo sincronizado" si queda algo por subir', () => {
  expect(describeSync('idle', 0)).toBe('Todo sincronizado')
  expect(describeSync('idle', 1)).toBe('1 cambio sin subir')
  expect(describeSync('offline', 0)).toBe('Sin conexión')
  expect(describeSync('offline', 3)).toBe('Sin conexión · 3 cambios sin subir')
})
