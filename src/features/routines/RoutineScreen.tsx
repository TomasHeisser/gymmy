import { useLiveQuery } from 'dexie-react-hooks'
import { type ReactNode, useState } from 'react'
import { ScreenTitle } from '../../app/ScreenTitle'
import {
  activateRoutine, addDay, addExerciseToDay, createGym, deleteRoutine, getRoutine, renameGym, renameRoutine, type RoutineView, setRoutineGym,
} from '../../db/routines'
import { db } from '../../db/schema'
import { ExercisePicker } from './Catalog'
import { DayEditor } from './DayEditor'
import { ExerciseForm } from './ExerciseForm'
import { ADD, DATA, leaveTo, links, useSubpath } from './nav'
import { BackLink, Confirm, ErrorText, Field, NameForm, Select, useAction } from './parts'
import { PlannedForm } from './PlannedForm'
import { button, primary } from './styles'

export function RoutineScreen({ id }: { id: string }) {
  const [dayId, itemId, section] = useSubpath(2)
  const view = useLiveQuery(() => getRoutine(db, id), [id])
  const { error, run } = useAction()
  if (view === undefined) return null
  if (view === null) {
    return (
      <>
        <BackLink href={links.all}>Rutinas</BackLink>
        <p>Esta rutina ya no existe.</p>
      </>
    )
  }

  const day = view.days.find((d) => d.id === dayId) ?? view.days[0]
  const planned = day?.exercises.find((e) => e.id === itemId)

  if (day && itemId === ADD) {
    const add = (exerciseId: string) => void run(async () => leaveTo(links.planned(id, day.id, await addExerciseToDay(db, day.id, exerciseId))))
    return (
      <>
        <BackLink href={links.day(id, day.id)}>{day.name}</BackLink>
        <ErrorText>{error}</ErrorText>
        <ExercisePicker title="Agregar ejercicio" used={new Set(day.exercises.map((e) => e.exerciseId))} onPick={add} onCreated={add} />
      </>
    )
  }
  if (day && planned && section === DATA) {
    const back = links.planned(id, day.id, planned.id)
    return (
      <>
        <BackLink href={back}>{day.name}</BackLink>
        <h1 className="mb-4 text-2xl font-bold leading-tight">{planned.exercise.name}</h1>
        <ExerciseForm
          key={planned.exercise.id}
          exercise={planned.exercise}
          // "Crear otro" no toca este ejercicio: se elige desde el catálogo.
          onSaved={(saved) => leaveTo(saved === planned.exercise.id ? back : links.addExercise(id, day.id))}
        />
      </>
    )
  }
  if (day && planned) return <PlannedForm key={planned.id} routineId={id} day={day} planned={planned} />

  return (
    <>
      <RoutineHeader view={view} />
      <DayChips view={view} currentId={day?.id} />
      {day
        ? <DayEditor key={day.id} view={view} day={day} />
        : <p className="text-suave">Agregá un día para empezar.</p>}
      {view.isActive && (
        <nav aria-label="Más de rutinas" className="mt-8 space-y-2">
          <MoreLink href={links.all}>Cambiar o crear rutina</MoreLink>
          <MoreLink href={links.catalog}>Catálogo de ejercicios</MoreLink>
        </nav>
      )}
    </>
  )
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="flex min-h-14 items-center justify-between rounded-xl bg-panel px-4 font-semibold active:bg-linea">
      {children} <span aria-hidden className="text-suave">›</span>
    </a>
  )
}

function RoutineHeader({ view: { routine, isActive, gyms, days } }: { view: RoutineView }) {
  const [editing, setEditing] = useState(false)
  const { error, run } = useAction()
  const [deleting, setDeleting] = useState(false)
  const gym = gyms.find((g) => g.id === routine.gymId)
  const hasExercises = days.some((d) => d.exercises.length > 0)
  const edit = (
    <button onClick={() => setEditing(!editing)} aria-expanded={editing} className="-mr-2 px-2 py-2.5 font-semibold text-acento">
      {editing ? 'Listo' : 'Editar'}
    </button>
  )

  return (
    <header className="mb-4">
      {isActive ? (
        <>
          <ScreenTitle>{routine.name}</ScreenTitle>
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-suave wrap-anywhere">{gym?.name}</p>
            {edit}
          </div>
        </>
      ) : (
        <>
          <div className="flex justify-between">
            <BackLink href={links.all}>Rutinas</BackLink>
            {edit}
          </div>
          <h1 className="text-3xl font-bold leading-tight wrap-anywhere">{routine.name}</h1>
          <p className="text-suave">{gym?.name}</p>
          <div className="mt-3 rounded-xl bg-panel p-4">
            <p>{hasExercises ? 'Todavía no la estás usando.' : 'Agregá los ejercicios de cada día. Después vas a poder usarla en Hoy.'}</p>
            {hasExercises && (
              <button onClick={() => void run(() => activateRoutine(db, routine.id))} className={`${primary} mt-3 w-full`}>Usar esta rutina</button>
            )}
          </div>
        </>
      )}
      <ErrorText>{error}</ErrorText>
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
          {/* La activa no se puede borrar: primero hay que activar otra. */}
          {!isActive && (deleting ? (
            <Confirm
              text="¿Borrar esta rutina? Lo ya entrenado no se pierde."
              confirm="Borrar"
              onCancel={() => setDeleting(false)}
              onConfirm={() => void run(async () => {
                await deleteRoutine(db, routine.id)
                leaveTo(links.all)
              })}
            />
          ) : (
            <button onClick={() => setDeleting(true)} className={`${button} w-full`}>Borrar rutina</button>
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
    <div className="rounded-xl bg-panel p-4">
      <Field label="Gimnasio" hint="Máquinas, Smith y poleas guardan un historial por gimnasio.">
        <Select value={gymId} options={gyms.map((g) => [g.id, g.name])} onChange={(id) => void run(() => setRoutineGym(db, routineId, id))} />
      </Field>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button onClick={() => setNaming('rename')} className={button}>Renombrar</button>
        <button onClick={() => setNaming('new')} className={button}>Crear otro</button>
      </div>
    </div>
  )
}

function DayChips({ view: { routine, days }, currentId }: { view: RoutineView; currentId: string | undefined }) {
  const [adding, setAdding] = useState(false)
  const chip = 'min-h-11 max-w-full rounded-full px-4 font-semibold wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento'

  return (
    <div className="mb-4">
      <nav aria-label="Días" className="flex flex-wrap gap-2">
        {days.map((d) => (
          <button
            key={d.id}
            // Sin sumar al historial: volver sale de la rutina, no recorre los días mirados.
            onClick={() => leaveTo(links.day(routine.id, d.id))}
            aria-current={d.id === currentId ? 'true' : undefined}
            className={`${chip} bg-panel aria-[current]:bg-acento aria-[current]:text-sobre-acento`}
          >
            {d.name}
          </button>
        ))}
        {!adding && <button onClick={() => setAdding(true)} className={`${chip} border border-linea text-acento`}>+ Día</button>}
      </nav>
      {adding && (
        <div className="mt-3">
          <NameForm
            label="Nombre del día"
            save="Agregar"
            onCancel={() => setAdding(false)}
            onSave={async (name) => {
              const id = await addDay(db, routine.id, name)
              setAdding(false)
              leaveTo(links.day(routine.id, id))
            }}
          />
        </div>
      )}
    </div>
  )
}
