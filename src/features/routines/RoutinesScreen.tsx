import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { usePlace } from '../../app/history'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { activateRoutine, createRoutine, duplicateRoutine, getRoutines, type RoutineSummary } from '../../db/routines'
import { db } from '../../db/schema'
import { Catalog, EditExercise } from './Catalog'
import { CATALOG, links, useSubpath } from './nav'
import { ActiveBadge, ErrorText, NameForm, useAction } from './parts'
import { primary, secondary } from '../../ui/button-styles'

export function RoutinesScreen() {
  const [section, exerciseId] = useSubpath(1)
  if (section === CATALOG) return exerciseId ? <EditExercise key={exerciseId} id={exerciseId} /> : <Catalog />
  return <RoutineList />
}

/** Entrada de la pestaña: las rutinas, con la activa primero, y el catálogo. */
function RoutineList() {
  usePlace()
  const routines = useLiveQuery(() => getRoutines(db))
  const [creating, setCreating] = useState(false)
  if (!routines) return null

  return (
    <>
      <ScreenTitle>Rutinas</ScreenTitle>
      {routines.length === 0 && <p className="mb-4 text-suave">Todavía no tenés rutinas.</p>}
      <ul className="mb-5">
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
      <a href={links.catalog} className="mt-6 flex min-h-14 items-center justify-between border-y border-linea font-semibold active:bg-panel">
        Catálogo de ejercicios <span aria-hidden className="text-suave">›</span>
      </a>
    </>
  )
}

function RoutineCard({ routine: r }: { routine: RoutineSummary }) {
  const { error, run } = useAction()

  return (
    <li className="border-b border-linea py-3">
      <a href={paths.routine(r.id)} className="flex min-h-12 items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-lg font-semibold leading-tight wrap-anywhere">{r.name}</span>
          <span className="text-suave">{r.days === 1 ? '1 día' : `${r.days} días`} · {r.gymName}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {r.isActive && <ActiveBadge />}
          <span aria-hidden className="text-suave">›</span>
        </span>
      </a>
      <div className="mt-2 flex gap-2">
        {!r.isActive && (
          <button aria-label={`Activar ${r.name}`} onClick={() => void run(() => activateRoutine(db, r.id))} className={`${secondary} flex-1`}>Activar</button>
        )}
        <button aria-label={`Duplicar ${r.name}`} onClick={() => void run(() => duplicateRoutine(db, r.id))} className={`${secondary} flex-1`}>Duplicar</button>
      </div>
      <ErrorText>{error}</ErrorText>
    </li>
  )
}
