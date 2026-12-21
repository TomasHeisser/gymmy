import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { db } from '../../db/schema'
import { SETTINGS_ID } from '../../db/seed'
import { getOpenSession } from '../../db/workouts'

const supported = 'wakeLock' in navigator

/** Mantiene la pantalla encendida durante un entrenamiento, si está activado. */
export function useKeepScreenOn() {
  const active = useLiveQuery(async () => {
    const [settings, session] = await Promise.all([db.settings.get(SETTINGS_ID), getOpenSession(db)])
    return Boolean(settings?.keepScreenOn && session)
  }, [])

  useEffect(() => {
    if (!active || !supported) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    async function request() {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (cancelled) await next.release()
        else lock = next
      } catch {
        // iOS lo rechaza, por ejemplo, en modo de bajo consumo. No es un error para mostrar.
      }
    }
    void request()
    // El sistema lo suelta al cambiar de app: hay que pedirlo otra vez al volver.
    document.addEventListener('visibilitychange', request)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}

export function KeepScreenOnSwitch() {
  const on = useLiveQuery(async () => (await db.settings.get(SETTINGS_ID))?.keepScreenOn ?? false, [])
  if (!supported || on === undefined) return null
  return (
    <label className="mt-6 flex min-h-12 items-center justify-between gap-4 text-suave">
      Mantener la pantalla encendida al entrenar
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => void db.settings.update(SETTINGS_ID, { keepScreenOn: e.target.checked, updatedAt: new Date().toISOString() })}
        className="size-6 shrink-0 accent-acento"
      />
    </label>
  )
}
