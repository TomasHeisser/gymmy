import { createECDH, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import webpush from 'web-push'

// La función corre en Deno, que no está en las pruebas: se le da lo mínimo que usa.
let handler: (request: Request) => Promise<Response>
let later: Promise<unknown> | undefined
const vapid = webpush.generateVAPIDKeys()
const phone = createECDH('prime256v1')
const subscription = (endpoint = 'https://web.push.apple.com/abc') =>
  ({ endpoint, keys: { p256dh: phone.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') } })
const token = 'token-de-ana'
const call = (body: unknown, authorization = `Bearer ${token}`) =>
  handler(new Request('https://p.supabase.co/functions/v1/probar-aviso', { method: 'POST', headers: { Authorization: authorization, apikey: 'publica' }, body: JSON.stringify(body) }))

const START = Date.parse('2026-12-23T20:00:00.000Z')
const iso = (seconds: number) => new Date(START + seconds * 1000).toISOString()
const rest = (seconds: number, changes: object = {}) =>
  ({ subscription: subscription(), deviceId: 'iphone', endsAt: iso(seconds), next: 'la serie 2', silent: true, ...changes })

const server = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
const calls = (part: string) => server.mock.calls.filter(([url]) => url.includes(part))
let allowed = true
/** La fila del dispositivo en `rest_alerts`. */
let awaited: string | null | undefined

beforeAll(async () => {
  vi.useFakeTimers({ now: START })
  const env: Record<string, string> = { SUPABASE_URL: 'https://p.supabase.co', VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey }
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] }, serve: (h: typeof handler) => { handler = h } })
  vi.stubGlobal('EdgeRuntime', { waitUntil: (promise: Promise<unknown>) => { later = promise } })
  vi.stubGlobal('fetch', server)
  // En una variable, para que TypeScript no revise un archivo de Deno.
  const file = '../../supabase/functions/avisar-descanso/index.ts'
  await import(/* @vite-ignore */ file)
})

beforeEach(() => {
  vi.useFakeTimers({ now: START })
  allowed = true
  awaited = undefined
  later = undefined
  server.mockReset().mockImplementation(async (url, init) => {
    if (!url.includes('/rest/v1/rest_alerts')) return new Response('{}')
    if (!allowed) return new Response('', { status: 403 })
    if (init.method !== 'POST') return Response.json(awaited === undefined ? [] : [{ ends_at: awaited }])
    awaited = JSON.parse(String(init.body)).ends_at
    return new Response(null, { status: 201 })
  })
})
afterEach(() => vi.useRealTimers())

async function pass(seconds: number) {
  await vi.advanceTimersByTimeAsync(seconds * 1000)
}

describe('avisar-descanso', () => {
  it('responde enseguida y avisa justo al terminar, cifrado y firmado', async () => {
    expect((await call(rest(90))).status).toBe(200)
    await pass(89)
    expect(calls('push.apple.com')).toHaveLength(0)
    await pass(1)
    await later
    const [, { headers, body }] = calls('push.apple.com')[0]!
    expect(headers).toMatchObject({ TTL: 60, Urgency: 'high', Topic: 'descanso', 'Content-Encoding': 'aes128gcm', Authorization: expect.stringMatching(/^vapid t=/) })
    expect(String(body)).not.toContain('serie')
  })

  it('un descanso más largo que el proceso lo termina otro, con los mismos datos', async () => {
    const alert = rest(180)
    await call(alert)
    await pass(110)
    await later
    const [[url, init]] = calls('/functions/v1/') as [[string, RequestInit]]
    expect(url).toBe('https://p.supabase.co/functions/v1/avisar-descanso')
    expect(JSON.parse(String(init.body))).toEqual({ ...alert, isHandoff: true })
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${token}`, apikey: 'publica' })
    expect(calls('push.apple.com')).toHaveLength(0)
  })

  it('si la posta cae en un proceso por apagarse, espera poco y la vuelve a pasar', async () => {
    vi.setSystemTime(START + 115_000)
    await call(rest(180))
    await pass(2)
    await later
    expect(calls('/functions/v1/')).toHaveLength(1)
  })

  it.each([
    ['se salteó o se está mirando la app', null, 0],
    ['fue reemplazado por otro', iso(300), 0],
    ['sigue siendo el mismo, con otro formato de hora', '2026-12-23T20:01:30+00:00', 1],
  ])('descanso que %s', async (_, value, sent) => {
    await call(rest(90))
    expect(awaited).toBe(iso(90))
    awaited = value
    await pass(90)
    await later
    expect(calls('push.apple.com')).toHaveLength(sent)
  })

  it('el relevo no deshace una cancelación', async () => {
    awaited = null
    expect((await call(rest(60, { isHandoff: true }))).status).toBe(403)
    expect(awaited).toBeNull()
    expect(later).toBeUndefined()
  })

  it('actúa con la sesión de quien llama; si la base la rechaza, no espera ni avisa', async () => {
    allowed = false
    expect((await call(rest(90))).status).toBe(403)
    expect(server.mock.calls[0]![1].headers).toMatchObject({ Authorization: `Bearer ${token}`, apikey: 'publica' })
    expect(later).toBeUndefined()
  })

  it('no manda pedidos a direcciones que no son de avisos ni espera descansos imposibles', async () => {
    for (const endpoint of ['https://example.com/x', 'http://web.push.apple.com/x', 'https://push.apple.com.example.com/x', 'x']) {
      expect((await call(rest(90, { subscription: subscription(endpoint) }))).status).toBe(400)
    }
    for (const endsAt of [iso(-120), iso(3600), 'mañana']) expect((await call(rest(90, { endsAt }))).status).toBe(400)
    expect((await call(null)).status).toBe(400)
    expect(later).toBeUndefined()
  })
})

describe('push.js', () => {
  const listeners: Record<string, (event: unknown) => void> = {}
  const showNotification = vi.fn(async () => undefined)
  const waitUntil = (promise: Promise<unknown>) => { later = promise }
  const push = (silent = true) => ({ json: () => ({ web_push: 8030, notification: { title: 'Hola', silent, tag: 'descanso', navigate: 'https://x/' } }) })
  beforeAll(() => {
    const self = { addEventListener: (type: string, listener: (event: unknown) => void) => { listeners[type] = listener }, registration: { showNotification } }
    new Function('self', readFileSync('public/push.js', 'utf8'))(self)
  })

  it('muestra el aviso en silencio donde el navegador no lo hace solo', async () => {
    listeners.push!({ data: push(), waitUntil })
    await later
    expect(showNotification).toHaveBeenCalledWith('Hola', expect.objectContaining({ silent: true, tag: 'descanso', data: { navigate: 'https://x/' } }))
  })
  it('con sonido, también vibra y vuelve a avisar aunque el anterior siga en pantalla', async () => {
    listeners.push!({ data: push(false), waitUntil })
    await later
    expect(showNotification).toHaveBeenLastCalledWith('Hola', expect.objectContaining({ silent: false, renotify: true, vibrate: expect.any(Array) }))
  })
  it('no lo repite en Safari', () => {
    showNotification.mockClear()
    listeners.push!({ data: push(), notification: {}, waitUntil })
    expect(showNotification).not.toHaveBeenCalled()
  })
})
