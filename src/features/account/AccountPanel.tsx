import { useLiveQuery } from 'dexie-react-hooks'
import { type ReactNode, useEffect, useState } from 'react'
import { db } from '../../db/schema'
import { countPending } from '../../sync/engine'
import { loadCloud, startCloud } from '../../sync/start'
import { getMeta, SyncDb } from '../../sync/state'
import { useCloudStatus } from '../../sync/status'
import { describeSync, formatPending } from './describe'

const device = { db, state: new SyncDb() }
const primary = 'min-h-12 rounded-xl bg-acento px-4 font-semibold text-sobre-acento disabled:opacity-60'
const danger = 'min-h-12 rounded-xl bg-peligro px-4 font-semibold text-fondo disabled:opacity-60'
const secondary = 'min-h-12 rounded-xl border border-linea px-4 font-semibold disabled:opacity-60'

type Cloud = Awaited<ReturnType<typeof loadCloud>>

export function AccountPanel() {
  const status = useCloudStatus()
  const pending = useLiveQuery(() => countPending(device), []) ?? 0
  const lastSyncAt = useLiveQuery(async () => (await getMeta(device.state)).lastSyncAt, [])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [confirming, setConfirming] = useState<'sign-out' | 'replace' | null>(null)

  useEffect(() => void startCloud(), [])

  async function run(action: (cloud: Cloud) => Promise<unknown>) {
    setBusy(true)
    setFailed(false)
    try {
      await action(await loadCloud())
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
    setConfirming(null)
    setBusy(false)
  }
  const error = failed && <p role="alert" className="mt-3">No se pudo completar. Revisá la conexión y probá de nuevo.</p>

  if (status.phase === 'loading') return null
  if (status.phase === 'signed-out') {
    return (
      <Section>
        <p className="mb-3 text-suave">Guardá tus datos en la nube y usalos en tus otros dispositivos. Sin conexión, la app sigue funcionando igual.</p>
        {status.message && <p role="alert" className="mb-3">{status.message}</p>}
        <button disabled={busy} onClick={() => void run((c) => c.signIn())} className={`${primary} w-full`}>Iniciar sesión con Google</button>
        {error}
      </Section>
    )
  }

  const { activity, email, message } = status
  const signOut = () => void run((c) => c.signOut())

  return (
    <Section>
      {email && <p className="truncate font-semibold">{email}</p>}
      <p role="status" className="text-suave">{describeSync(activity, pending)}</p>
      {message && <p className="mt-1 text-suave">{message}</p>}
      {activity === 'idle' && lastSyncAt && (
        <p className="text-suave">Última vez: {new Date(lastSyncAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</p>
      )}

      {activity === 'other-account' && (
        <Choice text={`Este dispositivo tiene datos de otra cuenta. Para usar esta hay que borrarlos de acá${pending > 0 ? `, y hay ${formatPending(pending)} que se perderían. Si te sirven, exportá antes un backup` : '; en la nube siguen guardados'}.`}>
          <button disabled={busy} onClick={signOut} className={secondary}>Cancelar y salir</button>
          <button disabled={busy} onClick={() => void run((c) => c.useThisAccount())} className={danger}>Borrar y usar esta</button>
        </Choice>
      )}

      {activity === 'restored' && confirming !== 'replace' && (
        <div className="mt-4 space-y-5">
          <p>El backup que importaste es más viejo que lo guardado en la nube. Elegí con qué te quedás:</p>
          <Option
            text="Suma lo del backup y lo de la nube. Si algo está en los dos, queda lo más nuevo. No borra entrenamientos."
            button={<button disabled={busy} onClick={() => void run((c) => c.restore('merge'))} className={`${primary} w-full`}>Juntar los dos (recomendado)</button>}
          />
          <Option
            text="Vuelve todo a como estaba en el backup, también en la nube y en tus otros dispositivos. Lo que hiciste después se borra."
            button={<button disabled={busy} onClick={() => setConfirming('replace')} className={`${secondary} w-full`}>Usar solo el backup</button>}
          />
        </div>
      )}
      {activity === 'restored' && confirming === 'replace' && (
        <Choice text="¿Seguro? Lo que hiciste después del backup se borra de este dispositivo, de la nube y de los demás.">
          <button disabled={busy} onClick={() => setConfirming(null)} className={secondary}>Cancelar</button>
          <button disabled={busy} onClick={() => void run((c) => c.restore('replace'))} className={primary}>Usar el backup</button>
        </Choice>
      )}

      {confirming === 'sign-out' && (
        <Choice text={`Hay ${formatPending(pending)}. Quedan en este dispositivo y se suben cuando vuelvas a entrar.`}>
          <button onClick={() => setConfirming(null)} className={secondary}>Cancelar</button>
          <button disabled={busy} onClick={signOut} className={primary}>Cerrar sesión</button>
        </Choice>
      )}

      {activity !== 'other-account' && activity !== 'restored' && confirming === null && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button disabled={busy} onClick={() => (pending > 0 && activity !== 'not-allowed' ? setConfirming('sign-out') : signOut())} className={secondary}>Cerrar sesión</button>
          <button disabled={busy || activity === 'syncing'} onClick={() => void run((c) => c.syncNow())} className={primary}>
            {activity === 'not-allowed' ? 'Reintentar' : 'Sincronizar ahora'}
          </button>
        </div>
      )}
      {error}
    </Section>
  )
}

function Section({ children }: { children: ReactNode }) {
  return (
    <section className="mb-6 border-b border-linea pb-6">
      <h2 className="mb-2 text-xl font-bold">Cuenta</h2>
      {children}
    </section>
  )
}

function Choice({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="mt-4">
      <p className="mb-3">{text}</p>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </div>
  )
}

function Option({ text, button }: { text: string; button: ReactNode }) {
  return (
    <div>
      {button}
      <p className="mt-2 text-suave">{text}</p>
    </div>
  )
}
