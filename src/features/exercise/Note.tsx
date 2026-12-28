import { useState } from 'react'
import { ICONS } from '../../app/icons'
import { db, type Exercise } from '../../db/schema'

/** La nota del ejercicio, cerrada hasta que se la toca: entrenando no hace falta verla siempre. */
export function Note({ exercise }: { exercise: Exercise }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <section className="mt-4">
      <button onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="flex min-h-13 w-full items-center justify-between font-semibold">
        {exercise.notes ? 'Ver nota' : 'Agregar nota'}
        <span aria-hidden className={`text-suave [&_svg]:size-5 ${isOpen ? '-rotate-90' : 'rotate-90'}`}>{ICONS.next}</span>
      </button>
      {isOpen && (
        <textarea
          autoFocus={!exercise.notes}
          aria-label="Nota del ejercicio"
          defaultValue={exercise.notes}
          placeholder="Por ejemplo: asiento en 4, agarre neutro"
          rows={3}
          onChange={(e) => void db.exercises.update(exercise.id, { notes: e.target.value, updatedAt: new Date().toISOString() })}
          className="w-full rounded-xl border border-borde bg-panel p-3 text-base focus:border-acento focus:outline-none"
        />
      )}
    </section>
  )
}
