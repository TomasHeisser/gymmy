/**
 * Edge Function de Supabase (corre en Deno, no en la app). Avisa el fin del descanso
 * con la app cerrada (RF-24, ADR 0010).
 * Un solo archivo, para poder pegarlo en el panel. Guía: docs/nube.md
 */
import webpush from 'npm:web-push@3.6.7'

const MAX_REST_MS = 15 * 60_000
/** El servidor apaga cada proceso a los 150 s de nacer, aunque esté esperando. Antes de eso se pasa la posta. */
const HANDOFF_MS = 110_000
const MIN_WAIT_MS = 2_000
const bornAt = Date.now()

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}

interface Alert {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } }
  startedAt: string
  endsAt: string
  /** `null` en el aviso de prueba, que no depende de un entrenamiento. */
  sessionId: string | null
  /** Qué sigue, para mostrarlo en el aviso. */
  next: string | null
  silent: boolean
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (!(await isAllowed(request))) return reply(403, { error: 'Cuenta no autorizada' })
  const alert: Alert | null = await request.json().catch(() => null)
  if (!isPushService(alert?.subscription?.endpoint)) return reply(400, { error: 'Suscripción inválida' })
  const left = Date.parse(alert!.endsAt) - Date.now()
  if (!(left > -60_000 && left < MAX_REST_MS)) return reply(400, { error: 'Descanso inválido' })
  // Responde ya y sigue por su cuenta: al bloquear el teléfono, el pedido se puede cortar.
  EdgeRuntime.waitUntil(waitAndSend(alert!, request).catch((error) => console.error('No se pudo avisar', error)))
  return reply(200, { ok: true })
})

/** Espera el final del descanso. Si no llega a verlo terminar, se llama a sí misma y sigue otro proceso. */
async function waitAndSend(alert: Alert, request: Request): Promise<void> {
  const untilEnd = Date.parse(alert.endsAt) - Date.now()
  const untilHandoff = Math.max(bornAt + HANDOFF_MS - Date.now(), MIN_WAIT_MS)
  await new Promise((resolve) => setTimeout(resolve, Math.min(untilEnd, untilHandoff)))
  if (await isCancelled(alert, request)) return
  if (untilEnd <= untilHandoff) return send(alert)
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/avisar-descanso`, {
    method: 'POST', headers: forwardHeaders(request), body: JSON.stringify(alert),
  })
  if (!response.ok) throw new Error(`No se pudo pasar la posta: ${response.status}`)
}

/**
 * Se canceló si la nube tiene un cambio posterior con otro descanso: se salteó, empezó
 * otro o terminó el entrenamiento. Si no hay novedades, avisa: quizás faltó señal.
 */
async function isCancelled({ sessionId, startedAt, endsAt }: Alert, request: Request): Promise<boolean> {
  if (sessionId === null) return false
  const query = new URLSearchParams({ select: 'rest_ends_at', id: `eq.${sessionId}`, updated_at: `gt.${startedAt}` })
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/sessions?${query}`, { headers: forwardHeaders(request) })
  if (!response.ok) throw new Error(`No se pudo consultar el descanso: ${response.status}`)
  const [session]: { rest_ends_at: string | null }[] = await response.json()
  return session !== undefined && Date.parse(session.rest_ends_at ?? '') !== Date.parse(endsAt)
}

/** Actúa siempre con la sesión de quien llamó: la función no tiene más permisos que esa persona. */
function forwardHeaders(request: Request) {
  return {
    Authorization: request.headers.get('Authorization') ?? '',
    apikey: request.headers.get('apikey') ?? '',
    'Content-Type': 'application/json',
  }
}

function reply(status: number, body: unknown) {
  return Response.json(body, { status, headers: CORS })
}

/** Lo decide la base, con la misma regla que protege los datos: sesión válida y mail autorizado. */
async function isAllowed(request: Request): Promise<boolean> {
  const user = readUser(request.headers.get('Authorization') ?? '')
  if (!user) return false
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/sync_pull`, {
    method: 'POST',
    headers: forwardHeaders(request),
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

async function send({ subscription, next, silent }: Alert): Promise<void> {
  const payload = {
    // Valor fijo del estándar: con él, Safari muestra el aviso sin ejecutar código de la app.
    web_push: 8030,
    notification: {
      title: 'Descanso terminado', body: next ? `Sigue ${String(next).slice(0, 80)}` : '¡A entrenar!', lang: 'es', tag: 'descanso',
      silent, navigate: 'https://tomasheisser.github.io/gymmy/',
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
