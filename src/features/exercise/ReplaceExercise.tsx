import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { alive, db, type Exercise } from '../../db/schema'
import { swapPlanned } from '../../db/routines'
import { type ExerciseState, replaceExercise } from '../../db/workouts'
import { findReplacements } from '../../domain/replacements'
import { MuscleFilter } from '../../ui/MuscleFilter'
import { isInGroup, type MuscleGroup } from '../../ui/muscles'
import { Title } from '../../ui/Title'
import { searchText } from '../routines/labels'

interface Props {
  state: ExerciseState
  /** Solo para hoy (RF-26) o para siempre en la rutina (RF-34). */
  scope: 'today' | 'routine'
  onClose: () => void
}

/** Elegir otro ejercicio del catálogo. */
export function ReplaceExercise({ state, scope, onClose }: Props) {
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState<MuscleGroup | null>(null)
  const catalog = useLiveQuery(() => db.exercises.filter(alive).toArray(), [])
  // Se abre desde el final de la pantalla.
  // Con llaves: en navegadores nuevos scrollTo devuelve una promesa, y React la tomaría como función de limpieza.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  if (!catalog) return null

  const original = state.replaced ?? state.exercise
  const { sameMuscle, others } = findReplacements(catalog.filter((e) => e.id !== state.exercise.id && isInGroup(e.primaryMuscle, group)), original, search, searchText)

  async function choose(exercise: Exercise) {
    await (scope === 'today' ? replaceExercise : swapPlanned)(db, state.planned.id, exercise.id)
    onClose()
  }

  return (
    <>
      <header className="mb-4">
        <button onClick={onClose} className="-ml-2 min-h-11 px-2 font-semibold text-acento">‹ Cancelar</button>
        <Title className="mb-1">{`${scope === 'today' ? 'Reemplazar' : 'Cambiar'} ${original.name}`}</Title>
        <p className="text-suave">{scope === 'today' ? 'Solo por hoy. La rutina no cambia.' : 'Queda en la rutina, con las mismas series y reps. Lo ya entrenado no se pierde.'}</p>
      </header>
      <input
        type="search"
        aria-label="Buscar ejercicio"
        placeholder="Buscar"
        autoComplete="off"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="h-12 w-full rounded-xl border border-linea bg-panel px-4 text-base focus:border-acento focus:outline-none"
      />
      <MuscleFilter value={group} onChange={setGroup} />
      <Options title="Mismo músculo" exercises={sameMuscle} onChoose={choose} />
      <Options title="Otros" exercises={others} onChoose={choose} />
      {sameMuscle.length + others.length === 0 && <p className="mt-4 text-suave">No hay ejercicios que coincidan.</p>}
    </>
  )
}

function Options({ title, exercises, onChoose }: { title: string; exercises: Exercise[]; onChoose: (e: Exercise) => Promise<void> }) {
  if (exercises.length === 0) return null
  return (
    <section className="mt-5">
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      <ul>
        {exercises.map((e) => (
          <li key={e.id}>
            <button onClick={() => void onChoose(e)} className="min-h-13 w-full border-b border-linea py-2 text-left font-semibold active:bg-panel">
              {e.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
