import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { paths } from '../../app/route'
import { getNextStep, type NextStep } from '../../db/next-step'
import { db } from '../../db/schema'
import { clearRest, getOpenSession } from '../../db/workouts'
import { restAt } from '../../domain/rest'
import { formatClock } from '../../ui/format'

interface Props {
  /** Ejercicio en pantalla: si lo que sigue es ahí, no hace falta llevar a ningún lado. */
  currentId: string | null
}

/** Descanso, solo visual (RF-16). */
export function RestBar(props: Props) {
  const [announcement, setAnnouncement] = useState('')
  return (
    <>
      {/* Siempre presente: un lector de pantalla solo anuncia lo que cambia adentro. */}
      <p role="status" className="sr-only">{announcement}</p>
      <Bar {...props} onAnnounce={setAnnouncement} />
    </>
  )
}

function Bar({ currentId, onAnnounce }: Props & { onAnnounce: (text: string) => void }) {
  const data = useLiveQuery(async () => {
    const session = await getOpenSession(db)
    return { session, next: session?.restEndsAt ? await getNextStep(db) : null }
  }, [])
  const { session, next } = data ?? {}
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
  const over = rest?.secondsLeft === 0
  const nextLabel = next?.label
  useEffect(() => {
    onAnnounce(!over ? '' : nextLabel ? `Descanso terminado. Sigue ${nextLabel}` : 'Descanso terminado')
  }, [over, nextLabel, onAnnounce])
  if (!rest) return null

  if (over) {
    return (
      <div className="bg-acento text-sobre-acento">
        <div className="mx-auto flex h-[min(6rem,28vw)] max-w-xl items-center justify-between gap-4 px-4 text-[min(1rem,4.6vw)]">
          <div className="min-w-0 grow">
            <p className="font-titulo text-[min(1.875rem,8vw)] font-bold uppercase leading-none">Descanso terminado</p>
            {next && <Next next={next} currentId={currentId} className="truncate" />}
          </div>
          <button onClick={() => void clearRest(db)} className="-mr-2 min-h-[min(3rem,14vw)] shrink-0 px-2 font-semibold">Cerrar</button>
        </div>
      </div>
    )
  }
  return (
    <div className="border-t border-linea">
      {/* El mismo alto que al terminar: el aviso no mueve lo que está arriba. */}
      <div className="mx-auto flex h-[min(6rem,28vw)] max-w-xl flex-col text-[min(1rem,4.6vw)] justify-center gap-[min(0.5rem,2vw)] px-4">
        <div className="flex items-center gap-4">
          <span role="timer" className="font-titulo text-[min(4rem,18vw)] font-bold leading-[0.85] tabular-nums">{formatClock(rest.secondsLeft)}</span>
          <div className="min-w-0 grow text-[min(0.9375rem,4.4vw)] leading-tight">
            <p className="text-suave">Descanso</p>
            {next && <Next next={next} currentId={currentId} className="line-clamp-2" />}
          </div>
          <button onClick={() => void clearRest(db)} className="-mr-2 min-h-[min(3rem,14vw)] shrink-0 px-2 font-semibold">Saltar</button>
        </div>
        <div className="h-[min(0.5rem,2vw)] shrink-0 bg-linea"><div className="h-full bg-acento" style={{ width: `${rest.progress * 100}%` }} /></div>
      </div>
    </div>
  )
}

/** Qué sigue. Si es en otra pantalla, un toque lleva ahí. */
function Next({ next, currentId, className }: Props & { next: NextStep; className: string }) {
  if (next.exerciseId === currentId) return <p className={`font-semibold ${className}`}>Sigue {next.label}</p>
  return (
    // El área de toque sobresale del texto, sin agrandar la barra.
    <a href={paths.exercise(next.exerciseId)} className="-my-3 flex min-h-12 items-center gap-1 py-3 font-semibold">
      <span className={`min-w-0 ${className}`}>Sigue {next.label}</span>
      <span aria-hidden>›</span>
    </a>
  )
}
