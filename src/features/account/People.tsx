import { type FormEvent, useEffect, useState } from 'react'
import type { Person } from '../../sync/cloud'
import { loadCloud } from '../../sync/start'
import { type SyncActivity, useCloudStatus } from '../../sync/status'

const secondary = 'min-h-12 rounded-xl border border-linea px-4 font-semibold disabled:opacity-60'
const primary = 'min-h-12 rounded-xl bg-acento px-4 font-semibold text-sobre-acento disabled:opacity-60'
const danger = 'min-h-12 rounded-xl bg-peligro px-4 font-semibold text-fondo disabled:opacity-60'

const HIDDEN_WHEN: SyncActivity[] = ['offline', 'not-allowed', 'other-account']

/** RF-54: quiénes pueden usar la nube. */
export function People() {
  const cloud = useCloudStatus()
  if (cloud.phase !== 'signed-in' || HIDDEN_WHEN.includes(cloud.activity)) return null
  return <PeopleList key={cloud.email} />
}

/** A quien no administra, el servidor le responde vacío y no ve nada. */
function PeopleList() {
  const [people, setPeople] = useState<Person[]>([])
  const [email, setEmail] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    let isCurrent = true
    // Si falla, la sección no se muestra: no hace falta para entrenar.
    loadCloud().then((c) => c.getPeople()).then((list) => { if (isCurrent) setPeople(list) }).catch(console.error)
    return () => { isCurrent = false }
  }, [])

  async function run(action: (cloud: Awaited<ReturnType<typeof loadCloud>>) => Promise<void>, done: string): Promise<boolean> {
    setIsBusy(true)
    setMessage('')
    try {
      const cloud = await loadCloud()
      await action(cloud)
      setPeople(await cloud.getPeople())
      setMessage(done)
      return true
    } catch (error) {
      console.error(error)
      setMessage((error as { code?: string }).code === 'GY004' ? 'Ese mail no es válido.' : 'No se pudo completar. Revisá la conexión y probá de nuevo.')
      return false
    } finally {
      setIsBusy(false)
    }
  }

  async function invite(event: FormEvent) {
    event.preventDefault()
    if (await run((c) => c.allowPerson(email), `Listo: ${email.trim().toLowerCase()} ya puede entrar con Google. Pasale el link de Gymmy.`)) setEmail('')
  }

  async function remove(person: string) {
    await run((c) => c.removePerson(person), `${person} ya no puede entrar.`)
    setRemoving(null)
  }

  if (people.length === 0) return null
  return (
    <section className="mb-6 border-b border-linea pb-6">
      <h2 className="mb-2 text-xl font-bold">Personas</h2>
      <p className="mb-3 text-suave">Quiénes pueden guardar sus datos en la nube. En la app, cada uno ve solo lo suyo.</p>
      {/* noValidate: los errores se muestran en la pantalla, siempre en español. */}
      <form noValidate onSubmit={(e) => void invite(e)} className="flex gap-3">
        <input
          type="email"
          aria-label="Mail de Google"
          placeholder="Mail de Google"
          autoComplete="off"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-xl border border-linea bg-fondo px-3 text-base focus:border-acento focus:outline-none"
        />
        <button disabled={isBusy || email.trim() === ''} className={primary}>Invitar</button>
      </form>
      <p role="status" className={message ? 'mt-3' : ''}>{message}</p>
      <ul className="mt-3">
        {people.map((p) => (
          <li key={p.email} className="border-b border-linea py-2 last:border-0">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-semibold wrap-anywhere">{p.email}</span>
                <span className="text-[0.9375rem] text-suave">{p.is_admin ? 'Administra' : p.has_joined ? 'Ya entró' : 'Todavía no entró'}</span>
              </span>
              {!p.is_admin && removing !== p.email && (
                <button onClick={() => setRemoving(p.email)} aria-label={`Quitar ${p.email}`} className="-mr-2 min-h-11 shrink-0 px-2 font-semibold text-suave">Quitar</button>
              )}
            </div>
            {removing === p.email && (
              <div className="mb-1 mt-2">
                <p className="mb-3">Deja de sincronizar. Lo que tiene en su teléfono y en la nube no se borra, y se puede volver a invitar.</p>
                <div className="grid grid-cols-2 gap-3">
                  <button onClick={() => setRemoving(null)} className={secondary}>Cancelar</button>
                  <button disabled={isBusy} onClick={() => void remove(p.email)} className={danger}>Quitar</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
