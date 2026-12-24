import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { getNextStep } from '../../db/next-step'
import { db } from '../../db/schema'
import { getOpenSession } from '../../db/workouts'
import { setCloudOff, setMode, useAlertMode, useCloudOff } from '../../push/mode'
import { canStayAwake, letSleep } from '../../push/awake'
import { cancelAlert, requestAlert, requestTest, type Rest, testWithoutCloud, watchEnd } from '../../push/request'
import { askPermission, canNotify, clearNotifications, subscribe, vapidPublicKey } from '../../push/subscribe'
import { useCloudStatus } from '../../sync/status'
import { Switch } from '../../ui/Switch'

const supported = Boolean(vapidPublicKey) && canNotify()

/** Al empezar un descanso, se ocupa de avisar cuando termine: esta app si sigue despierta o, si no, la nube (RF-24, ADR 0010). */
export function useRestAlert() {
  const mode = useAlertMode()
  const rest = useLiveQuery(async (): Promise<Rest | null> => {
    const session = supported && mode !== 'off' ? await getOpenSession(db) : undefined
    return session?.restEndsAt ? { endsAt: session.restEndsAt, next: (await getNextStep(db))?.label ?? null } : null
  }, [mode])
  const endsAt = rest?.endsAt
  const next = rest?.next ?? null

  useEffect(() => {
    if (!supported || rest === undefined) return
    // Si falla no se muestra nada: el timer de la app sigue siendo el principal.
    const update = () => void (rest ? requestAlert(rest, mode) : cancelAlert()).catch(console.error)
    update()
    window.addEventListener('online', update)
    return () => window.removeEventListener('online', update)
  }, [rest, mode])

  useEffect(() => {
    if (endsAt) return watchEnd({ endsAt, next }, mode)
    letSleep()
  }, [endsAt, next, mode])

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
  const isCloudOff = useCloudOff()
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
      setMessage('No se pudo: para activarlo o probarlo hace falta internet.')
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
      <Switch label="Avisar el fin del descanso" hint="Si estás en otra app o con el teléfono bloqueado" on={mode !== 'off'} onChange={toggle} />
      {mode !== 'off' && (
        <>
          <Switch label="Con sonido y vibración" hint="Si está apagado, el aviso solo se ve" on={mode === 'sound'} onChange={(on) => setMode(on ? 'sound' : 'silent')} />
          {canStayAwake() && (
            <Switch
              label="Probar sin la nube"
              hint="Temporal: avisa solo el iPhone, aunque haya internet"
              on={isCloudOff}
              onChange={(off) => {
                setMessage('')
                setCloudOff(off)
                // Si ya le había pedido un aviso para este descanso, lo cancela.
                if (off) void cancelAlert().catch(console.error)
              }}
            />
          )}
          <button
            disabled={isBusy}
            onClick={() => void run(async () => `Llega en ${isCloudOff ? testWithoutCloud(mode) : await requestTest(mode)} segundos: bloqueá el teléfono o pasá a otra app.`)}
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
