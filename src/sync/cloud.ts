import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js'
import { db } from '../db/schema'
import type { RestAlert } from '../push/request'
import { chooseRestore, countPending, resetDevice, sync } from './engine'
import { onLocalChange } from './local-changes'
import { RemoteError } from './remote'
import { createScheduler, type Outcome } from './scheduler'
import { type AuthCallback, STORAGE_KEY } from './start'
import { type RestoreMode, SyncDb } from './state'
import { supabaseRemote } from './supabase-remote'
import { getStatus, setStatus, type SyncActivity } from './status'

const device = { db, state: new SyncDb() }

export interface Person {
  email: string
  is_admin: boolean
  has_joined: boolean
}

export function createCloud(url: string, publishableKey: string) {
  const client = createClient(url, publishableKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: false, storageKey: STORAGE_KEY },
  })
  const remote = supabaseRemote(client)
  const scheduler = createScheduler(run)
  let email: string | null = null
  let listening = false

  const show = (activity: SyncActivity, message = '') => setStatus({ phase: 'signed-in', email, activity, message })

  async function run(): Promise<Outcome> {
    const { data, error } = navigator.onLine ? await client.auth.getSession() : { data: null, error: null }
    if (!navigator.onLine || (error && isAuthRetryableFetchError(error))) {
      show('offline')
      return 'retry'
    }
    if (!data?.session) {
      setStatus({ phase: 'signed-out', message: 'La sesión de tu cuenta venció. Volvé a entrar.' })
      return 'stop'
    }
    const { user } = data.session
    email = user.email ?? null
    show('syncing')
    try {
      // Una sola pestaña a la vez: comparten los datos y el estado.
      const result = await navigator.locks.request('gymmy-sync', () => sync(device, remote, user.id))
      // Mientras sincronizaba se pudo haber cerrado la sesión.
      if (getStatus().phase === 'signed-out') return 'stop'
      if (result.status !== 'done') {
        show(result.status)
        return 'stop'
      }
      if (result.rejected.length > 0) {
        console.error('Filas rechazadas por la nube', result.rejected)
        show('error', 'La nube rechazó algunos cambios. Siguen guardados en este dispositivo.')
        return 'done'
      }
      show('idle')
      return (await countPending(device)) > 0 ? 'more' : 'done'
    } catch (e) {
      if (getStatus().phase === 'signed-out') return 'stop'
      const kind = e instanceof RemoteError ? e.kind : 'server'
      if (kind === 'not-allowed') {
        show('not-allowed')
        return 'stop'
      }
      if (kind === 'network') show('offline')
      else {
        console.error(e)
        show('error', 'No se pudo sincronizar. Se vuelve a intentar solo.')
      }
      return 'retry'
    }
  }

  function listen() {
    if (listening) return
    listening = true
    onLocalChange(db, () => scheduler.changed())
    const ifSignedIn = (action: () => void) => () => {
      if (getStatus().phase === 'signed-in') action()
    }
    window.addEventListener('online', ifSignedIn(() => void scheduler.now()))
    window.addEventListener('offline', ifSignedIn(() => show('offline')))
    document.addEventListener('visibilitychange', ifSignedIn(() => {
      if (document.visibilityState === 'visible') void scheduler.now()
      else scheduler.flush()
    }))
    client.auth.onAuthStateChange((event) => {
      // Cierre desde otra pestaña, o sesión anulada en el servidor.
      if (event !== 'SIGNED_OUT') return
      scheduler.stop()
      if (getStatus().phase !== 'signed-out') setStatus({ phase: 'signed-out', message: '' })
    })
  }

  return {
    async start(callback: AuthCallback | null) {
      listen()
      if (callback) {
        const { error } = callback.code ? await client.auth.exchangeCodeForSession(callback.code) : { error: callback.error }
        const { data } = await client.auth.getSession()
        if (error && !data.session) {
          console.error(error)
          setStatus({ phase: 'signed-out', message: 'No se pudo iniciar sesión. Probá de nuevo desde esta misma app.' })
          return
        }
      }
      await scheduler.now()
    },

    async signIn() {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          // Sin hash: Supabase agrega ?code= y la app vuelve sola a esta pantalla.
          redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (error) throw error
    },

    /** Los datos quedan en el dispositivo, asociados a la misma cuenta. */
    async signOut() {
      scheduler.stop()
      setStatus({ phase: 'signed-out', message: '' })
      email = null
      await client.auth.signOut({ scope: 'local' })
    },

    syncNow: () => scheduler.now(),

    async sendRestAlert(alert: RestAlert): Promise<void> {
      const { data } = await client.auth.getSession()
      // La función usa esta sesión hasta que termina el descanso: que no venza en el medio.
      if (data.session && (data.session.expires_at ?? 0) * 1000 < Date.now() + 20 * 60_000) await client.auth.refreshSession()
      const { error } = await client.functions.invoke('avisar-descanso', { body: alert })
      if (error) throw error
    },

    /** Qué descanso tiene que avisar la nube en este dispositivo. `null`: ninguno. */
    async setAwaitedRest(deviceId: string, endsAt: string | null): Promise<void> {
      const { error } = await client.from('rest_alerts').upsert({ device_id: deviceId, ends_at: endsAt })
      if (error) throw error
    },

    /** Quiénes están autorizados. Vacío si esta cuenta no administra. */
    async getPeople(): Promise<Person[]> {
      const { data, error } = await client.rpc('allowed_people')
      if (error) throw error
      return data as Person[]
    },

    async allowPerson(email: string): Promise<void> {
      const { error } = await client.rpc('allow_person', { p_email: email })
      if (error) throw error
    },

    async removePerson(email: string): Promise<void> {
      const { error } = await client.rpc('remove_person', { p_email: email })
      if (error) throw error
    },

    async restore(mode: RestoreMode) {
      await chooseRestore(device, mode)
      await scheduler.now()
    },

    async useThisAccount() {
      await navigator.locks.request('gymmy-sync', () => resetDevice(device))
      await scheduler.now()
    },
  }
}
