import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { muteWhileVisible, type Rest, shouldRequest } from './request'

const now = Date.parse('2026-12-23T20:00:00Z')
const rest: Rest = { endsAt: '2026-12-23T20:02:00.000Z', next: null }

describe('shouldRequest', () => {
  it('pide un aviso por descanso', () => {
    expect(shouldRequest(rest, 'silent', null, now)).toBe(true)
    expect(shouldRequest(rest, 'sound', '2026-12-23T19:50:00.000Z', now)).toBe(true)
    expect(shouldRequest(rest, 'silent', rest.endsAt, now)).toBe(false)
  })
  it('no pide nada si está apagado o el descanso ya terminó', () => {
    expect(shouldRequest(rest, 'off', null, now)).toBe(false)
    expect(shouldRequest(rest, 'silent', null, now + 180_000)).toBe(false)
  })
})

describe('muteWhileVisible', () => {
  beforeEach(() => void vi.useFakeTimers({ now }))
  afterEach(() => vi.useRealTimers())

  function open(visibilityState = 'visible') {
    const doc = Object.assign(new EventTarget(), { visibilityState })
    const awaited: (string | null)[] = []
    const stop = muteWhileVisible(rest.endsAt, async (value) => void awaited.push(value), doc as unknown as Document)
    const show = (state: string) => {
      doc.visibilityState = state
      doc.dispatchEvent(new Event('visibilitychange'))
    }
    return { awaited, stop, show }
  }

  it('mirando la app, cancela el aviso unos segundos antes', () => {
    const { awaited } = open()
    vi.advanceTimersByTime(115_000)
    expect(awaited).toEqual([])
    vi.advanceTimersByTime(1_000)
    expect(awaited).toEqual([null])
    vi.advanceTimersByTime(60_000)
    expect(awaited).toEqual([null])
  })

  it('fuera de la app no toca nada', () => {
    const { awaited, show } = open()
    show('hidden')
    vi.advanceTimersByTime(180_000)
    show('visible')
    expect(awaited).toEqual([])
  })

  it('si sale o vuelve en los últimos segundos, se corrige', () => {
    const { awaited, show } = open('hidden')
    vi.advanceTimersByTime(117_000)
    show('visible')
    expect(awaited).toEqual([null])
    show('hidden')
    expect(awaited).toEqual([null, rest.endsAt])
  })

  it('deja de vigilar al empezar otro descanso', () => {
    const { awaited, stop } = open()
    stop()
    vi.advanceTimersByTime(180_000)
    expect(awaited).toEqual([])
  })
})
