import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { activateRoutine, createRoutine, duplicateRoutine, getRoutines, type RoutineSummary } from '../../db/routines'
import { db } from '../../db/schema'
import { Catalog, EditExercise } from './Catalog'
import { ALL, CATALOG, useSubpath } from './nav'
import { ActiveBadge, BackLink, ErrorText, NameForm, useAction } from './parts'
import { RoutineScreen } from './RoutineScreen'
import { button, primary } from './styles'
import { Title } from '../../ui/Title'

export function RoutinesScreen() {
  const [section, exerciseId] = useSubpath(1)
  if (section === CATALOG) return exerciseId ? <EditExercise key={exerciseId} id={exerciseId} /> : <Catalog />
  return section === ALL ? <RoutineList /> : <ActiveRoutine />
}

/** La pestaña abre la rutina que se está haciendo. La lista solo hace falta para cambiarla. */
function ActiveRoutine() {
  const routines = useLiveQuery(() => getRoutines(db))
  if (!routines) return null
  const active = routines.find((r) => r.isActive)
  return active ? <RoutineScreen key={active.id} id={active.id} /> : <RoutineList />
}

function RoutineList() {
  const routines = useLiveQuery(() => getRoutines(db))
  const [creating, setCreating] = useState(false)
  if (!routines) return null

  return (
    <>
      <BackLink href={paths.routines}>Rutina</BackLink>
      <Title className="mb-4">Rutinas</Title>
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
    </>
  )
}

function RoutineCard({ routine: r }: { routine: RoutineSummary }) {
  const { error, run } = useAction()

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
      </div>
      <ErrorText>{error}</ErrorText>
    </li>
  )
}
