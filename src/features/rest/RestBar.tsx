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

  if (over) {
    return (
      <div className="bg-acento text-sobre-acento">
        <div className="mx-auto flex h-24 max-w-xl items-center justify-between gap-4 px-4">
          <span className="font-titulo text-3xl font-bold uppercase leading-none">Descanso terminado</span>
          <button onClick={() => void clearRest(db)} className="-mr-2 min-h-12 px-2 font-semibold">Cerrar</button>
        </div>
      </div>
    )
  }
  return (
    <div className="border-t border-linea">
      {/* El mismo alto que al terminar: el aviso no mueve lo que está arriba. */}
      <div className="mx-auto flex h-24 max-w-xl flex-col justify-center gap-2 px-4">
        <div className="flex items-center gap-4">
          <span role="timer" className="font-titulo text-[4rem] font-bold leading-[0.85] tabular-nums">{formatClock(rest.secondsLeft)}</span>
          <span className="min-w-0 grow text-[0.9375rem] text-suave">Descanso</span>
          <button onClick={() => void clearRest(db)} className="-mr-2 min-h-12 px-2 font-semibold text-acento">Saltar</button>
        </div>
        <div className="h-2 bg-linea"><div className="h-full bg-acento" style={{ width: `${rest.progress * 100}%` }} /></div>
      </div>
    </div>
  )
}
