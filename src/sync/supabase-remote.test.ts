import { createClient } from '@supabase/supabase-js'
import { beforeAll, expect, it } from 'vitest'
import { supabaseRemote } from './supabase-remote'
import { createServer, type TestServer } from './test-server'

let server: TestServer
beforeAll(async () => {
  server = await createServer()
})

/** supabase-js real contra el SQL real; solo se reemplaza la capa HTTP que pondría Supabase. */
const connect = (userId: string) => supabaseRemote(createClient('https://proyecto.example.com', 'sb_publishable_prueba', {
  accessToken: async () => 'token',
  global: {
    async fetch(input, init) {
      const name = new URL(String(input)).pathname.replace('/rest/v1/rpc/', '')
      const args = Object.entries(JSON.parse(String(init?.body)) as Record<string, unknown>)
      const params = args.map(([arg], i) => `${arg} => $${i + 1}`).join(', ')
      try {
        const [row] = await server.as<{ result: unknown }>(userId, `select public.${name}(${params}) as result`,
          args.map(([, value]) => (typeof value === 'object' ? JSON.stringify(value) : value)))
        return Response.json(row!.result)
      } catch (error) {
        const { code, message } = error as { code: string; message: string }
        return Response.json({ code, message, details: null, hint: null }, { status: 400 })
      }
    },
  },
}))

it('sube y baja con los nombres de parámetros que espera el SQL', async () => {
  const user = await server.addUser('ana@example.com')
  const at = '2026-12-21T21:00:00.000Z'
  const row = { id: 'g', name: 'Gimnasio', created_at: at, updated_at: at, deleted_at: null }
  expect(await connect(user).push(user, [{ table: 'gyms', base: null, row }])).toMatchObject([{ status: 'ok' }])
  expect(await connect(user).pull(user, 0, 10)).toMatchObject([{ table: 'gyms', row: { id: 'g', name: 'Gimnasio' } }])
})

it('reconoce una cuenta no autorizada y un cambio de cuenta', async () => {
  const eva = await server.addUser('eva@example.com', { allowed: false })
  await expect(connect(eva).pull(eva, 0, 10)).rejects.toMatchObject({ kind: 'not-allowed' })
  await expect(connect(eva).pull(crypto.randomUUID(), 0, 10)).rejects.toMatchObject({ kind: 'account-changed' })
})

it('distingue la falta de señal de un error del servidor', async () => {
  const failing = (fetch: typeof globalThis.fetch) =>
    supabaseRemote(createClient('https://proyecto.example.com', 'k', { accessToken: async () => 'token', global: { fetch } })).pull('x', 0, 10)
  await expect(failing(() => Promise.reject(new TypeError('Load failed')))).rejects.toMatchObject({ kind: 'network' })
  await expect(failing(async () => new Response('caído', { status: 500 }))).rejects.toMatchObject({ kind: 'server' })
})
