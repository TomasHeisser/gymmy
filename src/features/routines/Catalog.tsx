import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { Back } from '../../app/Back'
import { useKept, usePlace } from '../../app/history'
import { deleteExercise, getCatalog, getRoutinesWith } from '../../db/routines'
import { db } from '../../db/schema'
import { matchesSearch } from '../../domain/routine-edits'
import { ExerciseForm } from './ExerciseForm'
import { MuscleFilter } from '../../ui/MuscleFilter'
import { isInGroup, type MuscleGroup, MUSCLES } from '../../ui/muscles'
import { EQUIPMENT, searchText } from './labels'
import { leaveTo, links } from './nav'
import { Confirm, ErrorText, useAction } from './parts'
import { dangerOutline, secondary } from '../../ui/button-styles'
import { input } from './styles'
import { Title } from '../../ui/Title'

export function Catalog() {
  return (
    <>
      <Back href={paths.routines}>Rutinas</Back>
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
      <Back href={links.catalogExercise(id)}>Volver</Back>
      {exercise ? (
        <>
          <Title className="mb-4">{exercise.name}</Title>
          <ExerciseForm exercise={exercise} onSaved={(saved) => leaveTo(links.catalogExercise(saved))} />
          <DeleteExercise id={exercise.id} />
        </>
      ) : <p>Este ejercicio ya no existe.</p>}
    </>
  )
}

function DeleteExercise({ id }: { id: string }) {
  const [asking, setAsking] = useState(false)
  const { error, run } = useAction()
  const usedIn = useLiveQuery(() => getRoutinesWith(db, id), [id])
  if (!usedIn) return null
  if (usedIn.length > 0) return <p className="mt-6 text-suave">Para borrarlo, sacalo antes de: {usedIn.join(', ')}.</p>
  return (
    <div className="mt-6">
      {asking ? (
        <Confirm
          text="¿Borrar este ejercicio? Lo ya entrenado no se pierde."
          confirm="Borrar"
          onCancel={() => setAsking(false)}
          onConfirm={() => void run(async () => {
            await deleteExercise(db, id)
            leaveTo(links.catalog)
          })}
        />
      ) : (
        <button onClick={() => setAsking(true)} className={`${dangerOutline} w-full`}>Borrar ejercicio</button>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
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
  const [query, setQuery] = useKept('query', '')
  const [group, setGroup] = useKept<MuscleGroup | null>('group', null)
  const [creating, setCreating] = useState(false)
  const catalog = useLiveQuery(() => getCatalog(db))
  usePlace()
  if (!catalog) return null

  if (creating) {
    return (
      <>
        <Title className="mb-4">Ejercicio nuevo</Title>
        <ExerciseForm
          name={query.trim()}
          onSaved={(id) => {
            setCreating(false)
            setQuery('')
            onCreated(id)
          }}
        />
        <button onClick={() => setCreating(false)} className={`${secondary} mt-3 w-full`}>Cancelar</button>
      </>
    )
  }

  const found = catalog.filter((e) => isInGroup(e.primaryMuscle, group) && matchesSearch(searchText(e), query))
  return (
    <>
      <Title className="mb-4">{title}</Title>
      <input
        type="search"
        aria-label="Buscar ejercicio"
        placeholder="Nombre, músculo o equipo"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={`${input} h-12`}
      />
      <button onClick={() => setCreating(true)} className={`${secondary} mt-3 w-full`}>Crear ejercicio</button>
      <MuscleFilter value={group} onChange={setGroup} />
      {found.length === 0 && <p role="status" className="text-suave">No hay ejercicios que coincidan.</p>}
      <ul className="border-t border-linea">
        {found.map((e) => (
          <li key={e.id}>
            <button
              onClick={() => onPick(e.id)}
              className="flex min-h-14 w-full items-center justify-between gap-3 border-b border-linea py-2 text-left focus-visible:outline-2 focus-visible:outline-acento active:bg-panel"
            >
              <span className="min-w-0">
                <span className="block font-semibold leading-snug wrap-anywhere">{e.name}</span>
                <span className="text-[0.9375rem] text-suave">{MUSCLES[e.primaryMuscle]} · {EQUIPMENT[e.equipment]}{used?.has(e.id) && ' · ya está en el día'}</span>
              </span>
              <span aria-hidden className="text-suave">{used ? '+' : '›'}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
