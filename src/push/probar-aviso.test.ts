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
const token = `x.${Buffer.from(JSON.stringify({ sub: 'ana' })).toString('base64url')}.x`
const call = (body: unknown, authorization = `Bearer ${token}`) =>
  handler(new Request('https://p.supabase.co/functions/v1/probar-aviso', { method: 'POST', headers: { Authorization: authorization, apikey: 'publica' }, body: JSON.stringify(body) }))

const server = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
let allowed = true

beforeAll(async () => {
  const env: Record<string, string> = { SUPABASE_URL: 'https://p.supabase.co', VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey }
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] }, serve: (h: typeof handler) => { handler = h } })
  vi.stubGlobal('EdgeRuntime', { waitUntil: (promise: Promise<unknown>) => { later = promise } })
  vi.stubGlobal('fetch', server)
  // En una variable, para que TypeScript no revise un archivo de Deno.
  const file = '../../supabase/functions/probar-aviso/index.ts'
  await import(/* @vite-ignore */ file)
})

beforeEach(() => {
  vi.useFakeTimers()
  allowed = true
  later = undefined
  server.mockReset().mockImplementation(async (url) => new Response('[]', { status: url.includes('/rpc/') && !allowed ? 403 : 200 }))
})
afterEach(() => vi.useRealTimers())

describe('probar-aviso', () => {
  it('responde enseguida y avisa a los 15 segundos, cifrado y firmado', async () => {
    const response = await call({ subscription: subscription() })
    expect(await response.json()).toEqual({ seconds: 15 })
    expect(server).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(15_000)
    await later
    const [url, { headers, body }] = server.mock.calls[1]!
    expect(url).toBe('https://web.push.apple.com/abc')
    expect(headers).toMatchObject({ TTL: 60, Urgency: 'high', Topic: 'descanso', 'Content-Encoding': 'aes128gcm', Authorization: expect.stringMatching(/^vapid t=/) })
    expect(String(body)).not.toContain('Descanso')
  })

  it('le pregunta a la base si la cuenta está autorizada, con el token de quien llama', async () => {
    allowed = false
    expect((await call({ subscription: subscription() })).status).toBe(403)
    expect(server.mock.calls[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${token}` }, body: expect.stringContaining('"p_user":"ana"') })
    expect(later).toBeUndefined()
  })

  it('sin sesión no consulta nada', async () => {
    expect((await call({ subscription: subscription() }, '')).status).toBe(403)
    expect(server).not.toHaveBeenCalled()
  })

  it('no manda pedidos a direcciones que no son de avisos', async () => {
    for (const endpoint of ['https://example.com/x', 'http://web.push.apple.com/x', 'https://push.apple.com.example.com/x', 'x']) {
      expect((await call({ subscription: subscription(endpoint) })).status).toBe(400)
    }
    expect((await call({})).status).toBe(400)
    expect(later).toBeUndefined()
  })
})

describe('push.js', () => {
  const listeners: Record<string, (event: unknown) => void> = {}
  const showNotification = vi.fn(async () => undefined)
  const waitUntil = (promise: Promise<unknown>) => { later = promise }
  const data = { json: () => ({ web_push: 8030, notification: { title: 'Hola', silent: true, tag: 'descanso', navigate: 'https://x/' } }) }
  beforeAll(() => {
    const self = { addEventListener: (type: string, listener: (event: unknown) => void) => { listeners[type] = listener }, registration: { showNotification } }
    new Function('self', readFileSync('public/push.js', 'utf8'))(self)
  })

  it('muestra el aviso en silencio donde el navegador no lo hace solo', async () => {
    listeners.push!({ data, waitUntil })
    await later
    expect(showNotification).toHaveBeenCalledWith('Hola', expect.objectContaining({ silent: true, tag: 'descanso', data: { navigate: 'https://x/' } }))
  })
  it('no lo repite en Safari', () => {
    showNotification.mockClear()
    listeners.push!({ data, notification: {}, waitUntil })
    expect(showNotification).not.toHaveBeenCalled()
  })
})
