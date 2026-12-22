import { existsSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Illustration } from './Illustration'

const files = readdirSync('public/ejercicios').filter((f) => f.endsWith('.webp'))

it('cada dibujo tiene sus dos posiciones y un ejercicio que lo muestra', () => {
  expect(files.length).toBeGreaterThan(0)
  for (const file of files) {
    const [key] = file.split('-')
    expect(Illustration({ exerciseId: `seed-ex-${key}`, name: '' }), key).not.toBeNull()
    for (const step of [1, 2]) expect(existsSync(`public/ejercicios/${key}-${step}.webp`), key).toBe(true)
  }
})

it('sin dibujo no muestra nada', () => {
  expect(Illustration({ exerciseId: 'seed-ex-hipThrust', name: '' })).toBeNull()
  expect(Illustration({ exerciseId: 'propio', name: '' })).toBeNull()
})
