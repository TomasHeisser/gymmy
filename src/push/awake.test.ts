import { afterEach, beforeEach, expect, it, vi } from 'vitest'

class FakeAudio {
  static created = 0
  paused = true
  loop = false
  constructor() { FakeAudio.created++ }
  play() { this.paused = false; return Promise.resolve() }
  pause() { this.paused = true }
}

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  FakeAudio.created = 0
  vi.stubGlobal('Audio', FakeAudio)
  vi.stubGlobal('navigator', { audioSession: { type: 'auto' } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('si el toque no inicia un descanso, suelta el audio', async () => {
  const { stayAwake, isAwake } = await import('./awake')
  stayAwake()
  expect(isAwake()).toBe(true)
  vi.advanceTimersByTime(3_000)
  expect(isAwake()).toBe(false)
})

it('durante el descanso sigue despierta, aunque se corrija otra serie', async () => {
  const { stayAwake, holdAwake, letSleep, isAwake } = await import('./awake')
  stayAwake()
  holdAwake()
  vi.advanceTimersByTime(60_000)
  stayAwake()
  vi.advanceTimersByTime(60_000)
  expect(isAwake()).toBe(true)
  letSleep()
  expect(isAwake()).toBe(false)
  stayAwake()
  expect(FakeAudio.created).toBe(1)
})

it('sin forma de mezclarse con la música, no reproduce nada', async () => {
  vi.stubGlobal('navigator', {})
  const { stayAwake, isAwake } = await import('./awake')
  stayAwake()
  expect(isAwake()).toBe(false)
  expect(FakeAudio.created).toBe(0)
})
