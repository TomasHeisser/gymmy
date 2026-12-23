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
  deviceId: string
  endsAt: string
  /** Qué sigue, para mostrarlo en el aviso. */
  next: string | null
  silent: boolean
  /** Lo manda otro proceso de esta función, que no llegó a ver terminar el descanso. */
  isHandoff?: boolean
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  const alert: Alert | null = await request.json().catch(() => null)
  if (!isPushService(alert?.subscription?.endpoint)) return reply(400, { error: 'Suscripción inválida' })
  const left = Date.parse(alert!.endsAt) - Date.now()
  if (!(left > -60_000 && left < MAX_REST_MS)) return reply(400, { error: 'Descanso inválido' })
  // También es el control de acceso: la base solo acepta sesiones válidas de cuentas autorizadas (RLS).
  // El relevo no anota de nuevo, porque desharía una cancelación.
  const isAccepted = alert!.isHandoff ? await isAwaited(alert!, request) : await register(alert!, request)
  if (!isAccepted) return reply(403, { error: 'Cuenta no autorizada o descanso cancelado' })
  // Responde ya y sigue por su cuenta: al bloquear el teléfono, el pedido se puede cortar.
  EdgeRuntime.waitUntil(waitAndSend(alert!, request).catch((error) => console.error('No se pudo avisar', error)))
  return reply(200, { ok: true })
})

/** Espera el final del descanso. Si no llega a verlo terminar, se llama a sí misma y sigue otro proceso. */
async function waitAndSend(alert: Alert, request: Request): Promise<void> {
  const untilEnd = Date.parse(alert.endsAt) - Date.now()
  const untilHandoff = Math.max(bornAt + HANDOFF_MS - Date.now(), MIN_WAIT_MS)
  await new Promise((resolve) => setTimeout(resolve, Math.min(untilEnd, untilHandoff)))
  if (!(await isAwaited(alert, request))) return
  if (untilEnd <= untilHandoff) return send(alert)
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/avisar-descanso`, {
    method: 'POST', headers: forwardHeaders(request), body: JSON.stringify({ ...alert, isHandoff: true }),
  })
  // 403: se canceló justo en el medio.
  if (!response.ok && response.status !== 403) throw new Error(`No se pudo pasar la posta: ${response.status}`)
}

const TABLE = '/rest/v1/rest_alerts'

/** Anota qué descanso espera el dispositivo. Reemplaza al anterior. */
async function register({ deviceId, endsAt }: Alert, request: Request): Promise<boolean> {
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}${TABLE}`, {
    method: 'POST',
    headers: { ...forwardHeaders(request), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ device_id: deviceId, ends_at: endsAt }),
  })
  if (!response.ok) console.error('No se pudo anotar el descanso', response.status, await response.text())
  return response.ok
}

/** Deja de esperarlo si se salteó, si empezó otro descanso o si la app está a la vista. */
async function isAwaited({ deviceId, endsAt }: Alert, request: Request): Promise<boolean> {
  const query = new URLSearchParams({ select: 'ends_at', device_id: `eq.${deviceId}` })
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}${TABLE}?${query}`, { headers: forwardHeaders(request) })
  if (!response.ok) throw new Error(`No se pudo consultar el descanso: ${response.status}`)
  const [row]: { ends_at: string | null }[] = await response.json()
  return Date.parse(row?.ends_at ?? '') === Date.parse(endsAt)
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
