/**
 * Edge Function de Supabase (corre en Deno, no en la app). Prueba de RF-24: manda
 * un aviso silencioso unos segundos después, con la app ya cerrada.
 * Un solo archivo, para poder pegarlo en el panel. Guía: docs/nube.md
 */
import webpush from 'npm:web-push@3.6.7'

const DELAY_SECONDS = 15
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}

interface Subscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (!(await isAllowed(request))) return reply(403, { error: 'Cuenta no autorizada' })
  const body = await request.json().catch(() => null)
  const subscription: Subscription | undefined = body?.subscription
  if (!subscription || !isPushService(subscription.endpoint)) return reply(400, { error: 'Suscripción inválida' })
  // Responde ya y sigue por su cuenta: al bloquear el teléfono, el pedido se puede cortar.
  EdgeRuntime.waitUntil(sendLater(subscription).catch((error) => console.error('No se pudo avisar', error)))
  return reply(200, { seconds: DELAY_SECONDS })
})

function reply(status: number, body: unknown) {
  return Response.json(body, { status, headers: CORS })
}

/** Lo decide la base, con la misma regla que protege los datos: sesión válida y mail autorizado. */
async function isAllowed(request: Request): Promise<boolean> {
  const authorization = request.headers.get('Authorization') ?? ''
  const user = readUser(authorization)
  if (!user) return false
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/sync_pull`, {
    method: 'POST',
    headers: { Authorization: authorization, apikey: request.headers.get('apikey') ?? '', 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_user: user, p_after: Number.MAX_SAFE_INTEGER, p_limit: 1 }),
  })
  return response.ok
}

/** Solo lee el id. Que el token sea auténtico, y de esa persona, lo comprueba la base. */
function readUser(authorization: string): string | null {
  try {
    const payload = authorization.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
    return JSON.parse(atob(payload)).sub ?? null
  } catch {
    return null
  }
}

/** Sin esto, la función serviría para mandar pedidos a cualquier dirección. */
function isPushService(endpoint: unknown): boolean {
  if (typeof endpoint !== 'string' || !URL.canParse(endpoint)) return false
  const { protocol, hostname } = new URL(endpoint)
  return protocol === 'https:' && (hostname === 'fcm.googleapis.com' ||
    ['.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com'].some((domain) => hostname.endsWith(domain)))
}

async function sendLater(subscription: Subscription): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, DELAY_SECONDS * 1000))
  const payload = {
    // Valor fijo del estándar: con él, Safari muestra el aviso sin ejecutar código de la app.
    web_push: 8030,
    notification: {
      title: 'Descanso terminado', body: 'Es una prueba. ¿Sonó o vibró?', lang: 'es', tag: 'descanso',
      silent: true, navigate: 'https://tomasheisser.github.io/gymmy/',
    },
  }
  const { endpoint, method, headers, body } = webpush.generateRequestDetails(subscription, JSON.stringify(payload), {
    vapidDetails: {
      subject: 'https://github.com/TomasHeisser/gymmy',
      publicKey: Deno.env.get('VAPID_PUBLIC_KEY')!, privateKey: Deno.env.get('VAPID_PRIVATE_KEY')!,
    },
    // Un aviso de descanso viejo no sirve: si no llega en un minuto, se descarta.
    TTL: 60, urgency: 'high', topic: 'descanso',
  })
  const response = await fetch(endpoint, { method, headers, body })
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`)
}
