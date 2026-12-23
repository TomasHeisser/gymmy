import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { getCatalog } from '../../db/routines'
import { db } from '../../db/schema'
import { matchesSearch } from '../../domain/routine-edits'
import { ExerciseForm } from './ExerciseForm'
import { MuscleFilter } from '../../ui/MuscleFilter'
import { isInGroup, type MuscleGroup, MUSCLES } from '../../ui/muscles'
import { EQUIPMENT, searchText } from './labels'
import { leaveTo, links, useScrollToTop } from './nav'
import { BackLink } from './parts'
import { button, input } from './styles'

export function Catalog() {
  return (
    <>
      <BackLink href={paths.routines}>Rutinas</BackLink>
      <ExercisePicker
        title="Ejercicios"
        onPick={(id) => { window.location.hash = links.catalogExercise(id) }}
        onCreated={() => {}}
      />
    </>
  )
}

export function EditExercise({ id }: { id: string }) {
  const exercise = useLiveQuery(async () => (await getCatalog(db)).find((e) => e.id === id) ?? null, [id])
  if (exercise === undefined) return null
  return (
    <>
      <BackLink href={links.catalog}>Ejercicios</BackLink>
      {exercise ? (
        <>
          <h1 className="mb-4 text-2xl font-bold leading-tight">{exercise.name}</h1>
          <ExerciseForm exercise={exercise} onSaved={() => leaveTo(links.catalog)} />
        </>
      ) : <p>Este ejercicio ya no existe.</p>}
    </>
  )
}

interface Props {
  title: string
  /** Ejercicios que ya están en el día. Sin esto, la lista es para editar. */
  used?: Set<string>
  onPick: (id: string) => void
  onCreated: (id: string) => void
}

/** Catálogo con buscador. Sirve para editarlo y para sumar un ejercicio a un día. */
export function ExercisePicker({ title, used, onPick, onCreated }: Props) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<MuscleGroup | null>(null)
  const [creating, setCreating] = useState(false)
  const catalog = useLiveQuery(() => getCatalog(db))
  useScrollToTop()
  if (!catalog) return null

  if (creating) {
    return (
      <>
        <h1 className="mb-4 text-2xl font-bold">Ejercicio nuevo</h1>
        <ExerciseForm
          name={query.trim()}
          onSaved={(id) => {
            setCreating(false)
            setQuery('')
            onCreated(id)
          }}
        />
        <button onClick={() => setCreating(false)} className={`${button} mt-3 w-full`}>Cancelar</button>
      </>
    )
  }

  const found = catalog.filter((e) => isInGroup(e.primaryMuscle, group) && matchesSearch(searchText(e), query))
  return (
    <>
      <h1 className="mb-3 text-2xl font-bold leading-tight">{title}</h1>
      <input
        type="search"
        aria-label="Buscar ejercicio"
        placeholder="Nombre, músculo o equipo"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={`${input} h-12`}
      />
      <MuscleFilter value={group} onChange={setGroup} />
      {found.length === 0 && <p role="status" className="text-suave">No hay ejercicios que coincidan.</p>}
      <ul className="space-y-2">
        {found.map((e) => (
          <li key={e.id}>
            <button
              onClick={() => onPick(e.id)}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-acento active:bg-linea"
            >
              <span className="min-w-0">
                <span className="block font-semibold leading-snug wrap-anywhere">{e.name}</span>
                <span className="text-suave">{MUSCLES[e.primaryMuscle]} · {EQUIPMENT[e.equipment]}{used?.has(e.id) && ' · ya está en el día'}</span>
              </span>
              <span aria-hidden className="text-suave">{used ? '+' : '›'}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* Al final: se llega acá después de buscar y no encontrarlo. */}
      <button onClick={() => setCreating(true)} className={`${button} mt-4 w-full`}>Crear ejercicio</button>
    </>
  )
}
