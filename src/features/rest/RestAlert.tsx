import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { getNextStep } from '../../db/next-step'
import { db } from '../../db/schema'
import { getOpenSession } from '../../db/workouts'
import { setMode, useAlertMode } from '../../push/mode'
import { requestAlert, requestTest, type Rest } from '../../push/request'
import { askPermission, canNotify, clearNotifications, subscribe, vapidPublicKey } from '../../push/subscribe'
import { useCloudStatus } from '../../sync/status'
import { Switch } from '../../ui/Switch'

const supported = Boolean(vapidPublicKey) && canNotify()

/** Al empezar un descanso, le pide a la nube que avise cuando termine (RF-24, ADR 0010). */
export function useRestAlert() {
  const mode = useAlertMode()
  const rest = useLiveQuery(async (): Promise<Rest | null> => {
    const session = supported && mode !== 'off' ? await getOpenSession(db) : undefined
    if (!session?.restStartedAt || !session.restEndsAt) return null
    return { sessionId: session.id, startedAt: session.restStartedAt, endsAt: session.restEndsAt, next: await getNextStep(db) }
  }, [mode])

  useEffect(() => {
    if (!rest) return
    // Si falla no se muestra nada: el timer de la app sigue siendo el principal.
    const request = () => void requestAlert(rest, mode).catch(console.error)
    request()
    window.addEventListener('online', request)
    return () => window.removeEventListener('online', request)
  }, [rest, mode])

  useEffect(() => {
    if (!supported) return
    function clear() {
      if (document.visibilityState === 'visible') void clearNotifications().catch(console.error)
    }
    clear()
    document.addEventListener('visibilitychange', clear)
    return () => document.removeEventListener('visibilitychange', clear)
  }, [])
}

export function RestAlertSwitch() {
  const mode = useAlertMode()
  const cloud = useCloudStatus()
  const [message, setMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  if (!supported) return null

  async function turnOn() {
    if (cloud.phase !== 'signed-in') {
      setMessage('El aviso lo manda la nube: primero iniciá sesión en «Cuenta y datos», arriba a la derecha.')
      return
    }
    if (!(await askPermission())) {
      setMessage('Los avisos están bloqueados. Activalos en los ajustes del teléfono, en Notificaciones → Gymmy.')
      return
    }
    await subscribe()
    setMode('silent')
  }

  async function run(action: () => Promise<string | void>) {
    setIsBusy(true)
    setMessage('')
    try {
      const result = await action()
      if (result) setMessage(result)
    } catch (error) {
      console.error(error)
      setMessage('No se pudo. Revisá la conexión y probá de nuevo.')
    }
    setIsBusy(false)
  }

  function toggle(on: boolean) {
    setMessage('')
    if (on) void run(turnOn)
    else setMode('off')
  }

  return (
    <>
      <Switch label="Avisar el fin del descanso" hint="Aunque estés en otra app o con el teléfono bloqueado" on={mode !== 'off'} onChange={toggle} />
      {mode !== 'off' && (
        <>
          <Switch label="Con sonido y vibración" hint="Si está apagado, el aviso solo se ve" on={mode === 'sound'} onChange={(on) => setMode(on ? 'sound' : 'silent')} />
          <button
            disabled={isBusy}
            onClick={() => void run(async () => `Llega en ${await requestTest(mode)} segundos: bloqueá el teléfono o pasá a otra app.`)}
            className="-ml-2 min-h-12 px-2 font-semibold text-acento disabled:opacity-60"
          >
            Probar el aviso
          </button>
        </>
      )}
      <p role="status" className="text-suave">{message}</p>
    </>
  )
}
