import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useState } from 'react'
import { usePlace } from '../../app/history'
import { ICONS } from '../../app/icons'
import { paths } from '../../app/route'
import { ScreenTitle } from '../../app/ScreenTitle'
import { activateRoutine, createRoutine, getCatalog, getRoutines, type RoutineSummary } from '../../db/routines'
import { db } from '../../db/schema'
import { primary, secondary } from '../../ui/button-styles'
import { Catalog, EditExercise } from './Catalog'
import { CATALOG, COMPARE, DATA, links, useSubpath } from './nav'
import { ExerciseCard } from './ExerciseCard'
import { NameForm } from './parts'
import { UseRoutine } from './UseRoutine'

// Aparte: trae los cálculos de Progreso, que para armar una rutina no hacen falta.
const CompareRoutines = lazy(() => import('../progress/CompareRoutines').then((m) => ({ default: m.CompareRoutines })))

export function RoutinesScreen() {
  const [section, exerciseId, detail] = useSubpath(1)
  if (section === CATALOG && exerciseId) return detail === DATA ? <EditExercise key={exerciseId} id={exerciseId} /> : <ExerciseCard key={exerciseId} id={exerciseId} />
  if (section === CATALOG) return <Catalog />
  if (section === COMPARE) return <Suspense fallback={null}><CompareRoutines /></Suspense>
  return <RoutineList />
}

const next = <span aria-hidden className="shrink-0 text-suave [&_svg]:size-5">{ICONS.next}</span>
const heading = 'mb-2 mt-6 font-titulo text-2xl font-bold'

/** Entrada de la pestaña: la que se usa, las guardadas y el catálogo. */
function RoutineList() {
  usePlace()
  const data = useLiveQuery(async () => ({ routines: await getRoutines(db), exercises: (await getCatalog(db)).length }))
  const [creating, setCreating] = useState(false)
  const [target, setTarget] = useState<RoutineSummary | null>(null)
  /** La que se usaba antes de cambiar recién, para poder volver. */
  const [left, setLeft] = useState<string | null>(null)
  if (!data) return null
  const active = data.routines.find((r) => r.isActive)
  const saved = data.routines.filter((r) => !r.isActive)

  return (
    <>
      <ScreenTitle actions={data.routines.length > 0 && <button onClick={() => setCreating(true)} aria-label="Crear rutina" className="grid size-11 place-items-center">{ICONS.add}</button>}>Rutinas</ScreenTitle>
      {creating && (
        <div className="mt-3">
          <NameForm
            label="Nombre de la rutina"
            save="Crear"
            onCancel={() => setCreating(false)}
            onSave={async (name) => { window.location.hash = paths.routine(await createRoutine(db, name)) }}
          />
        </div>
      )}
      {data.routines.length === 0 && !creating && (
        <>
          <p className="my-4 text-suave">Todavía no tenés rutinas.</p>
          <button onClick={() => setCreating(true)} className={`${primary} w-full`}>Crear rutina</button>
        </>
      )}
      {active && (
        <section>
          <h2 className={heading}>La que usás</h2>
          <a href={paths.routine(active.id)} className="block rounded-2xl border-2 border-acento bg-panel p-4">
            <span className="flex items-center justify-between gap-3">
              <span className="min-w-0 font-titulo text-[2.125rem] font-bold leading-none wrap-anywhere">{active.name}</span>{next}
            </span>
            <span className="mt-1 block text-suave">{active.gymName}</span>
            <span className="mt-3 flex flex-wrap gap-1.5">
              {active.days.map((name, i) => <span key={i} className="rounded-lg bg-linea px-2.5 py-1 text-[0.9375rem]">{name}</span>)}
            </span>
          </a>
        </section>
      )}
      <div role="status">
        {left && active && (
          <p className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-texto py-1 pl-4 pr-2 text-fondo">
            <span>Ahora usás {active.name}</span>
            <button onClick={() => void activateRoutine(db, left).then(() => setLeft(null))} className="min-h-11 shrink-0 px-2 font-semibold">Deshacer</button>
          </p>
        )}
      </div>
      {saved.length > 0 && (
        <section>
          <h2 className={heading}>Guardadas</h2>
          <ul>
            {saved.map((r) => (
              <li key={r.id} className="flex min-h-19 items-center justify-between gap-3 border-b border-linea py-2">
                <a href={paths.routine(r.id)} className="flex min-h-12 min-w-0 grow flex-col justify-center">
                  <span className="font-semibold leading-tight wrap-anywhere">{r.name}</span>
                  <span className="text-[0.9375rem] text-suave">{r.gymName} · {r.days.length === 1 ? '1 día' : `${r.days.length} días`}</span>
                </a>
                <button aria-label={`Usar ${r.name}`} onClick={() => setTarget(r)} className={`${secondary} shrink-0`}>Usar esta</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <nav className="mt-6 rounded-2xl bg-panel px-3.5">
        <a href={links.catalog} className="flex min-h-14 items-center justify-between gap-3 font-semibold">
          Catálogo de ejercicios <span className="flex items-center gap-2 font-normal text-suave">{data.exercises}{next}</span>
        </a>
        {data.routines.length > 1 && (
          <a href={links.compare} className="flex min-h-14 items-center justify-between gap-3 border-t border-linea font-semibold">Comparar rutinas {next}</a>
        )}
      </nav>
      {target && <UseRoutine to={target} from={active} onDone={() => setLeft(active?.id ?? null)} onClose={() => setTarget(null)} />}
    </>
  )
}
