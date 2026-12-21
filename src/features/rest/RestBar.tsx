import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../../db/schema'
import { clearRest, getOpenSession } from '../../db/workouts'
import { restAt } from '../../domain/rest'
import { formatClock } from '../../ui/format'

/** Descanso, solo visual (RF-16). */
export function RestBar() {
  const session = useLiveQuery(() => getOpenSession(db), [])
  const endsAt = session?.restEndsAt ?? null
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endsAt) return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [endsAt])

  const rest = restAt(session?.restStartedAt ?? null, endsAt, now)
  if (!rest) return null
  const over = rest.secondsLeft === 0

  return (
    <div className="fixed inset-x-0 bottom-0 bg-fondo px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-2">
      <div className={`relative mx-auto grid h-16 max-w-xl grid-cols-3 items-center overflow-hidden rounded-xl border px-4 ${over ? 'border-ok bg-ok text-[#0c1a11]' : 'border-linea bg-panel'}`}>
        <span className={over ? 'col-span-2 text-lg font-bold' : 'text-suave'}>{over ? 'Descanso terminado' : 'Descanso'}</span>
        {!over && <span role="timer" className="text-center text-3xl font-bold tabular-nums">{formatClock(rest.secondsLeft)}</span>}
        <button onClick={() => void clearRest(db)} className={`h-full text-right font-semibold ${over ? '' : 'text-acento'}`}>{over ? 'Cerrar' : 'Saltar'}</button>
        {!over && <div className="absolute bottom-0 left-0 h-1 bg-acento" style={{ width: `${rest.progress * 100}%` }} />}
      </div>
    </div>
  )
}
