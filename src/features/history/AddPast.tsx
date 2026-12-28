import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { paths } from '../../app/route'
import { addPastWorkout } from '../../db/past-workout'
import { db } from '../../db/schema'
import { getActiveRoutine } from '../../db/workouts'
import { parseLocalDate } from '../../domain/week'
import { formatDay } from '../../ui/format'
import { secondary } from '../../ui/button-styles'

/** Un día pasado sin entrenamiento: permite cargarlo (RF-49). */
export function AddPast({ date }: { date: string }) {
  const routine = useLiveQuery(() => getActiveRoutine(db), [])
  const [isSaving, setIsSaving] = useState(false)
  const days = routine?.days.filter((d) => d.exercises.length > 0) ?? []

  async function add(dayId: string) {
    setIsSaving(true)
    const id = await addPastWorkout(db, dayId, date)
    if (id) window.location.hash = paths.workout(id)
    else setIsSaving(false)
  }

  const panel = useRef<HTMLDivElement>(null)
  const isLoaded = routine !== undefined
  // Recién con los botones en pantalla: antes no se sabe cuánto ocupa.
  useEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [isLoaded])

  if (!routine) return null
  return (
    <div ref={panel} className="rounded-2xl bg-panel p-3.5 scroll-mb-[calc(env(safe-area-inset-bottom)+6rem)]">
      <h2 className="text-lg font-semibold">{formatDay(parseLocalDate(date))}</h2>
      {days.length === 0 ? <p className="text-suave">Tu rutina todavía no tiene ejercicios.</p> : (
        <>
          <p className="mb-3 text-suave">No hay nada cargado. ¿Qué hiciste? Viene con los pesos de la vez anterior, para que corrijas lo que cambió.</p>
          <div className="grid grid-cols-2 gap-2">
            {days.map((d) => (
              <button key={d.id} disabled={isSaving} onClick={() => void add(d.id)} className={`${secondary} py-2 wrap-anywhere`}>
                {d.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
