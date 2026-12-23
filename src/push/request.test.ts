import { describe, expect, it } from 'vitest'
import { type Rest, shouldRequest } from './request'

const now = Date.parse('2026-12-23T20:00:00Z')
const rest: Rest = { sessionId: 's1', startedAt: '2026-12-23T19:59:00.000Z', endsAt: '2026-12-23T20:02:00.000Z', next: null }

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
