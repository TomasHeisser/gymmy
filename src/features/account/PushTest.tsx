import { useState } from 'react'
import { canNotify, subscribe, type SubscribeError, vapidPublicKey } from '../../push/subscribe'
import { loadCloud } from '../../sync/start'

const ERROR: Record<SubscribeError, string> = {
  denied: 'Los avisos están bloqueados. Activalos en los ajustes del teléfono, en Notificaciones → Gymmy.',
  'not-installed': 'La app todavía se está instalando. Cerrala, volvé a abrirla y probá de nuevo.',
}

/** Prueba de RF-24: si el aviso llega sin sonido, se construye el definitivo. Si no, esto se borra. */
export function PushTest() {
  const [message, setMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  if (!vapidPublicKey) return null

  async function send(key: string) {
    setIsBusy(true)
    setMessage('')
    try {
      const result = await subscribe(key)
      if (typeof result === 'string') setMessage(ERROR[result])
      else {
        const seconds = await (await loadCloud()).sendTestPush(result.toJSON())
        setMessage(`Bloqueá el teléfono ahora. El aviso llega en ${seconds} segundos.`)
      }
    } catch (error) {
      console.error(error)
      setMessage('No se pudo mandar. Revisá la conexión y probá de nuevo.')
    }
    setIsBusy(false)
  }

  return (
    <section className="mb-8">
      <h2 className="mb-2 text-xl font-bold">Prueba del aviso de descanso</h2>
      {canNotify() ? (
        <>
          <p className="mb-3 text-suave">Para saber si avisa sin sonar, sacá el modo silencio, tocá el botón y bloqueá el teléfono.</p>
          <button disabled={isBusy} onClick={() => void send(vapidPublicKey!)} className="min-h-12 w-full rounded-xl border border-linea px-4 font-semibold disabled:opacity-60">Mandar un aviso de prueba</button>
        </>
      ) : <p className="text-suave">Abrí Gymmy desde el ícono de la pantalla de inicio para poder probarlo.</p>}
      <p role="status" className={message && 'mt-3'}>{message}</p>
    </section>
  )
}
