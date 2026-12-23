import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { activateRoutine, createRoutine, deleteRoutine, duplicateRoutine, getRoutines, type RoutineSummary } from '../../db/routines'
import { db } from '../../db/schema'
import { Catalog, EditExercise } from './Catalog'
import { CATALOG, links, useSubpath } from './nav'
import { ActiveBadge, Confirm, ErrorText, NameForm, useAction } from './parts'
import { button, primary } from './styles'

export function RoutinesScreen() {
  const [section, exerciseId] = useSubpath(1)
  if (section !== CATALOG) return <RoutineList />
  return exerciseId ? <EditExercise key={exerciseId} id={exerciseId} /> : <Catalog />
}

function RoutineList() {
  const routines = useLiveQuery(() => getRoutines(db))
  const [creating, setCreating] = useState(false)
  if (!routines) return null

  return (
    <>
      <div className="mb-4"><ScreenTitle>Rutinas</ScreenTitle></div>
      {routines.length === 0 && <p className="mb-4 text-suave">Todavía no tenés rutinas.</p>}
      <ul className="mb-3 space-y-3">
        {routines.map((r) => <RoutineCard key={r.id} routine={r} />)}
      </ul>
      {creating ? (
        <NameForm
          label="Nombre de la rutina"
          save="Crear"
          onCancel={() => setCreating(false)}
          onSave={async (name) => { window.location.hash = paths.routine(await createRoutine(db, name)) }}
        />
      ) : (
        <button onClick={() => setCreating(true)} className={`${primary} w-full`}>Crear rutina</button>
      )}
      <a href={links.catalog} className="mt-6 flex min-h-14 items-center justify-between rounded-xl bg-panel px-4 font-semibold active:bg-linea">
        Catálogo de ejercicios <span aria-hidden className="text-suave">›</span>
      </a>
    </>
  )
}

function RoutineCard({ routine: r }: { routine: RoutineSummary }) {
  const [deleting, setDeleting] = useState(false)
  const { error, run } = useAction()
  const remove = () => void run(() => deleteRoutine(db, r.id))

  return (
    <li className="rounded-xl bg-panel p-3">
      <a href={paths.routine(r.id)} className="flex min-h-12 items-center justify-between gap-3 px-1">
        <span className="min-w-0">
          <span className="block text-lg font-semibold leading-snug wrap-anywhere">{r.name}</span>
          <span className="text-suave">{r.days === 1 ? '1 día' : `${r.days} días`} · {r.gymName}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {r.isActive && <ActiveBadge />}
          <span aria-hidden className="text-suave">›</span>
        </span>
      </a>
      <div className="mt-2 flex gap-2">
        {!r.isActive && (
          <button aria-label={`Activar ${r.name}`} onClick={() => void run(() => activateRoutine(db, r.id))} className={`${button} flex-1`}>Activar</button>
        )}
        <button aria-label={`Duplicar ${r.name}`} onClick={() => void run(() => duplicateRoutine(db, r.id))} className={`${button} flex-1`}>Duplicar</button>
        {/* Con la activa no se pregunta: deleteRoutine explica por qué no se puede. */}
        <button aria-label={`Borrar ${r.name}`} onClick={r.isActive ? remove : () => setDeleting(true)} className={`${button} flex-1`}>Borrar</button>
      </div>
      {deleting && (
        <Confirm text="¿Borrar esta rutina? Lo ya entrenado no se pierde." confirm="Borrar" onCancel={() => setDeleting(false)} onConfirm={remove} />
      )}
      <ErrorText>{error}</ErrorText>
    </li>
  )
}
