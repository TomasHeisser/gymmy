import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Rest, shouldRequest, watchEnd } from './request'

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

describe('watchEnd', () => {
  beforeEach(() => void vi.useFakeTimers({ now }))
  afterEach(() => vi.useRealTimers())

  function open(visibilityState = 'visible', awake = false) {
    const doc = Object.assign(new EventTarget(), { visibilityState })
    const log: (string | null)[] = []
    const state = { awake }
    const stop = watchEnd({ ...rest, next: 'la serie 2' }, 'sound', {
      setAwaited: async (value) => void log.push(value && 'nube'),
      notify: async (next, mode) => {
        await Promise.resolve()
        log.push(`avisa ${next} (${mode})${state.awake ? '' : ', dormida'}`)
      },
      isAwake: () => state.awake,
      holdAwake: () => {},
      letSleep: () => { state.awake = false },
    }, doc as unknown as Document)
    const show = (value: string) => {
      doc.visibilityState = value
      doc.dispatchEvent(new Event('visibilitychange'))
    }
    return { log, stop, show, state }
  }

  it('mirando la app, cancela el aviso de la nube unos segundos antes y no avisa', () => {
    const { log, state } = open('visible', true)
    vi.advanceTimersByTime(115_000)
    expect(log).toEqual([])
    vi.advanceTimersByTime(1_000)
    expect(log).toEqual([null])
    vi.advanceTimersByTime(60_000)
    expect(log).toEqual([null])
    expect(state.awake).toBe(false)
  })

  it('fuera de la app y despierta, avisa ella en lugar de la nube y recién después suelta el audio', async () => {
    const { log, state } = open('hidden', true)
    vi.advanceTimersByTime(119_000)
    expect(log).toEqual([null])
    await vi.advanceTimersByTimeAsync(1_000)
    expect(log).toEqual([null, 'avisa la serie 2 (sound)'])
    expect(state.awake).toBe(false)
  })

  it('fuera de la app y sin audio, deja que avise la nube', () => {
    const { log, show } = open('hidden')
    vi.advanceTimersByTime(180_000)
    show('visible')
    expect(log).toEqual([])
  })

  it('si iOS la durmió y despierta tarde, no avisa de nuevo', () => {
    const { log, show, state } = open('hidden', true)
    // Dormida no corre ningún timer: al volver ya pasó la hora.
    vi.setSystemTime(now + 180_000)
    show('visible')
    vi.runAllTimers()
    expect(log).toEqual([])
    expect(state.awake).toBe(false)
  })

  it('si sale o vuelve en los últimos segundos, se corrige', () => {
    const { log, show } = open('hidden')
    vi.advanceTimersByTime(117_000)
    show('visible')
    expect(log).toEqual([null])
    show('hidden')
    expect(log).toEqual([null, 'nube'])
    vi.advanceTimersByTime(60_000)
    expect(log).toEqual([null, 'nube'])
  })

  it('deja de vigilar al empezar otro descanso', () => {
    const { log, stop } = open('hidden', true)
    stop()
    vi.advanceTimersByTime(180_000)
    expect(log).toEqual([])
  })
})
