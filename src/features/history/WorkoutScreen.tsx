import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { paths } from '../../app/route'
import { Back } from '../../app/Back'
import { replaceWith, useCameFrom, usePlace } from '../../app/history'
import {
  addDoneSet, correctSet, deleteWorkout, getWorkout, type PastSet, type PastWorkout, type PastWorkoutExercise,
  removeExercise, removeSet, reschedule, type ScheduleError, setPastBadDay, setPastFailure,
} from '../../db/history'
import { db } from '../../db/schema'
import { canConfirm, hasAssistance } from '../../domain/set-edits'
import { localDate, parseLocalDate } from '../../domain/week'
import { AssistToggle } from '../../ui/AssistToggle'
import { NumberField } from '../../ui/NumberField'
import { Switch } from '../../ui/Switch'
import { Confirm } from './Confirm'
import { Tags } from './Tags'
import { Title } from '../../ui/Title'
import { danger, dangerOutline, primary, secondary } from '../../ui/button-styles'

const TYPE_LABEL = { warmup: 'Aprox.', working: 'Serie', drop: 'Drop' }
const SCHEDULE_ERROR: Record<ScheduleError, string> = {
  invalid_date: 'Esa fecha no es válida.',
  invalid_minutes: 'La duración tiene que ser de 1 a 1440 minutos.',
  future: 'Con esos datos, el entrenamiento terminaría en el futuro.',
}
const longDate = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export function WorkoutScreen({ id }: { id: string }) {
  // `null` distingue "no existe" de "todavía cargando".
  const workout = useLiveQuery(async () => (await getWorkout(db, id)) ?? null, [id])
  const [isDeleting, setIsDeleting] = useState(false)
  usePlace()
  const from = useCameFrom({ href: workout ? paths.historyDay(workout.date) : paths.history, label: 'Historial' })
  if (workout === undefined) return null

  const back = <Back href={from.href}>{from.label}</Back>
  if (!workout) return <>{back}<p className="mt-2">Este entrenamiento no existe o todavía está en curso.</p></>

  async function remove() {
    await deleteWorkout(db, id)
    // Reemplaza la entrada: el gesto de volver no tiene que llevar a un entrenamiento borrado.
    replaceWith(from.href)
  }

  const isEmpty = workout.exercises.every((e) => e.sets.length === 0)

  return (
    <div className="lg:-mx-48">
      {back}
      <Title className="mb-1">{workout.dayName}</Title>
      <Schedule workout={workout} />

      {isEmpty && !isDeleting && (
        <div className="mb-4 rounded-xl border border-acento p-4">
          <p className="mb-3">Este entrenamiento no tiene series. Agregalas abajo o borralo.</p>
          <button onClick={() => void remove()} className={`${danger} w-full`}>Borrar entrenamiento</button>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {workout.exercises.map((exercise) => <Exercise key={exercise.id} exercise={exercise} />)}
      </div>

      <div className="mt-6 space-y-3">
        <Switch label="Día malo" hint="La próxima vez no trae estos pesos" on={workout.isBadDay} onChange={(on) => void setPastBadDay(db, id, on)} />
        {isDeleting ? (
          <Confirm
            text="Se borra el entrenamiento completo, con todas sus series."
            action="Borrar"
            onCancel={() => setIsDeleting(false)}
            onConfirm={() => void remove()}
          />
        ) : (
          <button onClick={() => setIsDeleting(true)} className={`${dangerOutline} w-full`}>Borrar entrenamiento</button>
        )}
      </div>
    </div>
  )
}

/** A diferencia de las series, se guarda con un botón: a medio escribir, "65" es 6 minutos y movería todas las horas. */
function Schedule({ workout }: { workout: PastWorkout }) {
  const [draft, setDraft] = useState<{ date: string; minutes: number | null } | null>(null)
  const [error, setError] = useState<ScheduleError | null>(null)

  if (!draft) {
    return (
      <div className="mb-4">
        <p className="text-suave first-letter:uppercase">{longDate.format(parseLocalDate(workout.date))} · {workout.minutes} min<Tags {...workout} /></p>
        <button onClick={() => setDraft({ date: workout.date, minutes: workout.minutes })} className="-ml-2 px-2 py-2.5 font-semibold text-acento">
          Cambiar fecha o duración
        </button>
      </div>
    )
  }

  function close() {
    setDraft(null)
    setError(null)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const problem = await reschedule(db, workout.id, draft!)
    if (problem) setError(problem)
    else close()
  }

  return (
    // noValidate: los errores se muestran en la pantalla, siempre en español.
    <form noValidate onSubmit={(e) => void save(e)} className="@container my-4 rounded-xl bg-panel p-4">
      <div className="grid grid-cols-1 gap-3 @min-[20rem]:grid-cols-[1fr_6rem]">
        <label className="min-w-0">
          <span className="mb-1 block text-suave">Fecha</span>
          <input
            type="date"
            value={draft.date}
            max={localDate(new Date())}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            className="h-12 w-full min-w-0 appearance-none rounded-lg border border-borde bg-fondo px-3 text-base focus:border-acento focus:outline-none"
          />
        </label>
        <div>
          <span aria-hidden className="mb-1 block text-suave">Minutos</span>
          <NumberField label="Duración en minutos" integer value={draft.minutes} onChange={(minutes) => setDraft({ ...draft, minutes })} />
        </div>
      </div>
      <p role="alert" className={error ? 'mt-3' : ''}>{error && SCHEDULE_ERROR[error]}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button type="button" onClick={close} className={secondary}>Cancelar</button>
        <button className={primary}>Guardar</button>
      </div>
    </form>
  )
}

/** Con letra grande no entran las cuatro columnas: el nombre de la serie pasa arriba. */
const ROW = 'grid grid-cols-[1fr_5.5rem_4.5rem_2.75rem] items-center gap-2 @max-[20rem]:grid-cols-[1fr_1fr_2.75rem]'
const NAME = '@max-[20rem]:col-span-3'

function Exercise({ exercise }: { exercise: PastWorkoutExercise }) {
  const { id, name, isUnilateral, isBodyweight, sets, nextSet } = exercise
  /** Id de lo que se está por quitar: el ejercicio o una de sus series. */
  const [removing, setRemoving] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  /** Solo afecta lo que se escriba: cambiarlo no toca las series ya hechas. */
  const [isAssisted, setIsAssisted] = useState(() => hasAssistance(sets))

  return (
    <section className="@container">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 py-2 text-lg font-semibold leading-snug wrap-anywhere">
          {name}{isUnilateral && <span className="font-normal text-suave"> · por lado</span>}
        </h2>
        <button onClick={() => setRemoving(id)} aria-label={`Quitar ${name}`} className="-mr-2 h-11 shrink-0 px-2 font-semibold text-suave">Quitar</button>
      </div>
      {removing === id && (
        <div className="mb-2">
          <Confirm text={`¿Quitar ${name} y sus series?`} action="Quitar" onCancel={() => setRemoving(null)} onConfirm={() => void removeExercise(db, id)} />
        </div>
      )}

      {isBodyweight && <AssistToggle isAssisted={isAssisted} onChange={setIsAssisted} />}
      {sets.length > 0 && (
        <div aria-hidden className={`${ROW} mb-1 text-center text-[0.9375rem] text-suave`}><span className="@max-[20rem]:hidden" /><span>kg</span><span>reps</span></div>
      )}
      <ol className="space-y-1">
        {sets.map((set, i) => {
          const label = `${TYPE_LABEL[set.type]} ${sets.slice(0, i + 1).filter((s) => s.type === set.type).length}`
          return (
            <li key={set.id}>
              {removing === set.id ? (
                <Confirm
                  text={`¿Quitar ${label} de ${name}?`}
                  action="Quitar"
                  onCancel={() => setRemoving(null)}
                  onConfirm={() => {
                    setRemoving(null)
                    void removeSet(db, set.id)
                  }}
                />
              ) : (
                <SetRow set={set} label={label} exerciseName={name} isAssisted={isAssisted} onRemove={() => setRemoving(set.id)} />
              )}
            </li>
          )
        })}
      </ol>
      {sets.length === 0 && !isAdding && <p className="mb-2 text-suave">Sin series hechas.</p>}

      {isAdding
        ? <NewSet exerciseId={id} initial={nextSet} isAssisted={isAssisted} onClose={() => setIsAdding(false)} />
        : <button onClick={() => setIsAdding(true)} aria-label={`Agregar serie a ${name}`} className={`${secondary} mt-2 w-full`}>Agregar serie</button>}
    </section>
  )
}

function SetRow({ set, label, exerciseName, isAssisted, onRemove }: { set: PastSet; label: string; exerciseName: string; isAssisted: boolean; onRemove: () => void }) {
  const field = `${exerciseName}, ${label}`
  return (
    <div className={`py-1 ${canConfirm(set) ? '' : 'rounded-xl border border-acento'}`}>
      <div className={ROW}>
        {set.type === 'warmup' ? <span className={`text-suave ${NAME}`}>{label}</span> : (
          <button
            aria-pressed={set.toFailure ?? false}
            aria-label={`${field}, al fallo`}
            onClick={() => void setPastFailure(db, set.id, !set.toFailure)}
            className={`min-h-12 text-left leading-tight text-suave ${NAME}`}
          >
            {label}
            {/* Con borde y otro texto: «Al fallo» a secas parecía un dato de la serie. */}
            <span className={`mt-1 block w-fit whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[0.875rem] ${set.toFailure ? 'border-acento bg-acento font-semibold text-sobre-acento' : 'border-borde'}`}>{set.toFailure ? 'Al fallo' : 'Marcar fallo'}</span>
          </button>
        )}
        {/* Al vaciar un campo no se guarda nada: al salir vuelve el valor anterior. */}
        <NumberField label={`${field}, kilos`} negative={isAssisted} value={set.weightKg} onChange={(weightKg) => { if (weightKg !== null) void correctSet(db, set.id, { weightKg }) }} />
        <NumberField label={`${field}, repeticiones`} integer value={set.reps} onChange={(reps) => { if (reps !== null) void correctSet(db, set.id, { reps }) }} />
        <button onClick={onRemove} aria-label={`Quitar ${field}`} className="grid size-11 place-items-center text-suave">✕</button>
      </div>
      {!canConfirm(set) && <p className="px-3 py-2">Completá el peso y las reps, o quitá la serie.</p>}
    </div>
  )
}

function NewSet({ exerciseId, initial, isAssisted, onClose }: { exerciseId: string; initial: PastWorkoutExercise['nextSet']; isAssisted: boolean; onClose: () => void }) {
  const [values, setValues] = useState(initial)

  async function add() {
    await addDoneSet(db, exerciseId, values)
    onClose()
  }

  return (
    <div className="mt-2 rounded-xl border border-acento px-3 py-2">
      <div className={ROW}>
        <span className={`text-suave ${NAME}`}>Nueva</span>
        <NumberField label="Serie nueva, kilos" negative={isAssisted} value={values.weightKg} onChange={(weightKg) => setValues({ ...values, weightKg })} />
        <NumberField label="Serie nueva, repeticiones" integer value={values.reps} onChange={(reps) => setValues({ ...values, reps })} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button onClick={onClose} className={secondary}>Cancelar</button>
        <button
          disabled={!canConfirm({ type: 'working', ...values })}
          onClick={() => void add()}
          className={primary}
        >
          Agregar
        </button>
      </div>
    </div>
  )
}
