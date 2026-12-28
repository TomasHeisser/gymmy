import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { Back } from '../../app/Back'
import { usePlace } from '../../app/history'
import {
  addExerciseToDay, createGym, deleteRoutine, duplicateRoutine, getRoutine, getRoutines, renameGym, renameRoutine, type RoutineView, setRoutineGym,
} from '../../db/routines'
import { db } from '../../db/schema'
import { ExercisePicker } from './Catalog'
import { AddDay, DayEditor } from './DayEditor'
import { ExerciseForm } from './ExerciseForm'
import { ADD, DATA, leaveTo, links, useSubpath } from './nav'
import { ActiveBadge, Confirm, ErrorText, Field, NameForm, Select, useAction } from './parts'
import { PlannedForm } from './PlannedForm'
import { RoutineBoard } from './RoutineBoard'
import { UseRoutine } from './UseRoutine'
import { dangerOutline, primary, secondary } from '../../ui/button-styles'
import { tab, tabRow } from '../../ui/tab-styles'
import { useVisibleTab } from '../../ui/use-visible-tab'
import { useIsWide } from '../../ui/use-wide'
import { Title } from '../../ui/Title'

export function RoutineScreen({ id }: { id: string }) {
  const [dayId, itemId, section] = useSubpath(2)
  const view = useLiveQuery(() => getRoutine(db, id), [id])
  const { error, run } = useAction()
  const isWide = useIsWide()
  // Con ancho de sobra, el ejercicio se edita al lado de la lista: sigue siendo la misma pantalla.
  const isOnBoard = isWide && itemId !== ADD && section !== DATA
  usePlace(isOnBoard ? '' : [itemId, section].join('/'))
  if (view === undefined) return null
  if (view === null) {
    return (
      <>
        <Back href={paths.routines}>Rutinas</Back>
        <p>Esta rutina ya no existe.</p>
      </>
    )
  }

  const day = view.days.find((d) => d.id === dayId) ?? view.days[0]
  const planned = day?.exercises.find((e) => e.id === itemId)

  if (day && itemId === ADD) {
    const add = (exerciseId: string) => void run(async () => leaveTo(links.planned(id, day.id, await addExerciseToDay(db, day.id, exerciseId))))
    return (
      <div className="lg:max-w-2xl">
        <Back href={links.day(id, day.id)}>{day.name}</Back>
        <ErrorText>{error}</ErrorText>
        <ExercisePicker title="Agregar ejercicio" used={new Set(day.exercises.map((e) => e.exerciseId))} onPick={add} onCreated={add} />
      </div>
    )
  }
  if (day && planned && section === DATA) {
    const back = links.planned(id, day.id, planned.id)
    return (
      <div className="lg:max-w-2xl">
        <Back href={back}>{day.name}</Back>
        <Title className="mb-4">{planned.exercise.name}</Title>
        <ExerciseForm
          key={planned.exercise.id}
          exercise={planned.exercise}
          // "Crear otro" no toca este ejercicio: se elige desde el catálogo.
          onSaved={(saved) => leaveTo(saved === planned.exercise.id ? back : links.addExercise(id, day.id))}
        />
      </div>
    )
  }
  if (isWide) {
    return <RoutineBoard view={view} day={view.days.find((d) => d.id === dayId)} planned={planned} header={<RoutineHeader view={view} />} />
  }
  if (day && planned) return <PlannedForm key={planned.id} routineId={id} day={day} planned={planned} />

  return (
    <>
      <RoutineHeader view={view} />
      <DayChips view={view} currentId={day?.id} />
      {day
        ? <DayEditor key={day.id} view={view} day={day} />
        : <p className="text-suave">Agregá un día para empezar.</p>}
    </>
  )
}

function RoutineHeader({ view: { routine, isActive, gyms, days } }: { view: RoutineView }) {
  const [editing, setEditing] = useState(false)
  const { error, run } = useAction()
  const [deleting, setDeleting] = useState(false)
  const [switching, setSwitching] = useState(false)
  const current = useLiveQuery(async () => (await getRoutines(db)).find((r) => r.isActive))
  const gym = gyms.find((g) => g.id === routine.gymId)
  const hasExercises = days.some((d) => d.exercises.length > 0)

  return (
    <header className="mb-4">
      <div className="flex justify-between">
        <Back href={paths.routines}>Rutinas</Back>
        <button onClick={() => setEditing(!editing)} aria-expanded={editing} className="-mr-2 px-2 py-2.5 font-semibold">
          {editing ? 'Listo' : 'Editar'}
        </button>
      </div>
      <Title className="mb-1">{routine.name}</Title>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-suave wrap-anywhere">{gym?.name}</p>
        {isActive && <ActiveBadge />}
      </div>
      {!isActive && (
        <div className="mt-3 rounded-2xl bg-panel p-4">
          <p className="text-suave">{hasExercises ? 'Todavía no la estás usando.' : 'Agregá los ejercicios de cada día. Después vas a poder usarla en Hoy.'}</p>
          {hasExercises && (
            <button onClick={() => setSwitching(true)} className={`${primary} mt-3 w-full`}>Usar esta rutina</button>
          )}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      {switching && <UseRoutine to={{ ...routine, gymName: gym?.name ?? '' }} from={current} onClose={() => setSwitching(false)} />}
      {editing && (
        <div className="mt-3 space-y-3">
          <NameForm
            label="Nombre de la rutina"
            initial={routine.name}
            onCancel={() => setEditing(false)}
            onSave={async (name) => {
              await renameRoutine(db, routine.id, name)
              setEditing(false)
            }}
          />
          <GymEditor routineId={routine.id} gymId={routine.gymId} gyms={gyms} />
          <button onClick={() => void run(async () => { window.location.hash = paths.routine(await duplicateRoutine(db, routine.id)) })} className={`${secondary} w-full`}>Duplicar rutina</button>
          {/* La activa no se puede borrar: primero hay que activar otra. */}
          {!isActive && (deleting ? (
            <Confirm
              text="¿Borrar esta rutina? Lo ya entrenado no se pierde."
              confirm="Borrar"
              onCancel={() => setDeleting(false)}
              onConfirm={() => void run(async () => {
                await deleteRoutine(db, routine.id)
                leaveTo(paths.routines)
              })}
            />
          ) : (
            <button onClick={() => setDeleting(true)} className={`${dangerOutline} w-full`}>Borrar rutina</button>
          ))}
        </div>
      )}
    </header>
  )
}

function GymEditor({ routineId, gymId, gyms }: { routineId: string; gymId: string; gyms: RoutineView['gyms'] }) {
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null)
  const { error, run } = useAction()
  const current = gyms.find((g) => g.id === gymId)
  const close = () => setNaming(null)

  if (naming === 'new') {
    return (
      <NameForm
        label="Gimnasio nuevo"
        save="Crear"
        onCancel={close}
        onSave={async (name) => {
          await setRoutineGym(db, routineId, await createGym(db, name))
          close()
        }}
      />
    )
  }
  if (naming === 'rename' && current) {
    return (
      <NameForm
        label="Nombre del gimnasio"
        initial={current.name}
        onCancel={close}
        onSave={async (name) => {
          await renameGym(db, current.id, name)
          close()
        }}
      />
    )
  }
  return (
    <div className="rounded-2xl bg-panel p-4">
      <Field label="Gimnasio" hint="Máquinas, Smith y poleas guardan un historial por gimnasio.">
        <Select value={gymId} options={gyms.map((g) => [g.id, g.name])} onChange={(id) => void run(() => setRoutineGym(db, routineId, id))} />
      </Field>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button onClick={() => setNaming('rename')} className={secondary}>Renombrar</button>
        <button onClick={() => setNaming('new')} className={secondary}>Crear otro</button>
      </div>
    </div>
  )
}

function DayChips({ view: { routine, days }, currentId }: { view: RoutineView; currentId: string | undefined }) {
  const [adding, setAdding] = useState(false)
  const row = useVisibleTab<HTMLElement>(currentId)

  return (
    <div className="mb-4">
      <nav ref={row} aria-label="Días" className={tabRow}>
        {days.map((d) => (
          <button
            key={d.id}
            // Sin sumar al historial: volver sale de la rutina, no recorre los días mirados.
            onClick={() => leaveTo(links.day(routine.id, d.id))}
            aria-current={d.id === currentId ? 'true' : undefined}
            className={tab}
          >
            {d.name}
          </button>
        ))}
        {!adding && <button onClick={() => setAdding(true)} className={tab}>+ Día</button>}
      </nav>
      {adding && <div className="mt-3"><AddDay routineId={routine.id} onClose={() => setAdding(false)} /></div>}
    </div>
  )
}
