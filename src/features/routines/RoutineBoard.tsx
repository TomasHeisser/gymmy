import { type ReactNode, useState } from 'react'
import { type DayView, type PlannedExercise, type PlannedValues, removePlanned, type RoutineView, updatePlanned } from '../../db/routines'
import { db } from '../../db/schema'
import { plannedSets } from '../../domain/muscle-week'
import { isLinked } from '../../domain/routine-edits'
import { type Change, pushChange } from '../../domain/undo-stack'
import { BodyMap } from '../../ui/BodyMap'
import { dangerOutline, quiet, secondary } from '../../ui/button-styles'
import { formatKg, formatPlan } from '../../ui/format'
import { MUSCLES } from '../../ui/muscles'
import { AddDay, DayForm, OrderList } from './DayEditor'
import { leaveTo, links } from './nav'
import { Confirm, ErrorText, useAction } from './parts'
import { PlannedFields, valuesOf } from './PlannedFields'

interface Props {
  view: RoutineView
  /** Lo que se está cambiando a la derecha. Sin ninguno, el resumen de la rutina. */
  day: DayView | undefined
  planned: PlannedExercise | undefined
  header: ReactNode
}

/** La rutina con ancho de sobra: todos los días a la vista y, a la derecha, lo que se cambia. */
export function RoutineBoard({ view, day, planned, header }: Props) {
  const { routine, days } = view
  const [changes, setChanges] = useState<Change<PlannedValues>[]>([])
  // Al deshacer, el formulario suelta lo escrito y vuelve a lo guardado.
  const [undone, setUndone] = useState(0)
  const [adding, setAdding] = useState(false)
  const { error, run } = useAction()
  const all = days.flatMap((d) => d.exercises)
  // Uno quitado ya no se puede reponer desde acá.
  const last = changes.findLast((c) => all.some((e) => e.id === c.id))

  function undo() {
    if (!last) return
    void run(async () => {
      await updatePlanned(db, last.id, last.before)
      setChanges(changes.slice(0, changes.indexOf(last)))
      setUndone(undone + 1)
      const owner = days.find((d) => d.exercises.some((e) => e.id === last.id))
      if (owner && last.id !== planned?.id) leaveTo(links.planned(routine.id, owner.id, last.id))
    })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_17.5rem] items-start gap-5">
      <div>
        {header}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] items-start gap-2">
          {days.map((d) => <DayColumn key={d.id} routineId={routine.id} day={d} isSelected={!planned && d.id === day?.id} selectedId={planned?.id} />)}
        </div>
        <div className="mt-4 max-w-sm">
          {adding
            ? <AddDay routineId={routine.id} onClose={() => setAdding(false)} />
            : <button onClick={() => setAdding(true)} className={secondary}>Agregar día</button>}
        </div>
      </div>
      <aside aria-label="Cambiar" className="sticky top-6 flex max-h-[calc(100dvh-3rem)] flex-col border-l border-linea pl-5">
        {/* `-mr-1 pr-1` y `px-0.5`: el que se desplaza recorta el borde del foco. */}
        <div className="-mr-1 min-h-0 space-y-5 overflow-y-auto px-0.5 pb-5 pr-1">
          {changes.length > 0 && <button disabled={!last} onClick={undo} className={`${secondary} w-full`}>Deshacer último cambio</button>}
          <ErrorText>{error}</ErrorText>
          {day && planned ? (
            <PlannedPanel
              key={`${planned.id}-${undone}`} routineId={routine.id} day={day} planned={planned}
              onChanged={(field, before) => setChanges((list) => pushChange(list, { id: planned.id, field, before }))}
            />
          ) : day ? (
            <section key={day.id}>
              <h2 className="mb-3 font-titulo text-3xl font-bold uppercase leading-none wrap-anywhere">{day.name}</h2>
              <DayForm view={view} day={day} onClose={() => leaveTo(links.board(routine.id))} />
              {day.exercises.length > 1 && <OrderList exercises={day.exercises} />}
            </section>
          ) : (
            <>
              <p className="text-suave">Tocá un ejercicio para cambiarlo, o el nombre de un día para ordenarlo.</p>
              <WeeklySets exercises={all} />
            </>
          )}
        </div>
        {/* Fijo abajo: al cambiar las series se ve el efecto sin desplazarse. */}
        {planned && <WeeklySets exercises={all} selected={planned} />}
      </aside>
    </div>
  )
}

interface ColumnProps {
  routineId: string
  day: DayView
  isSelected: boolean
  selectedId: string | undefined
}

const item = 'block w-full rounded-lg px-2 py-1.5 text-left leading-tight hover:bg-linea aria-[current]:bg-acento aria-[current]:text-sobre-acento'

function DayColumn({ routineId, day, isSelected, selectedId }: ColumnProps) {
  return (
    <section className="rounded-2xl bg-panel p-1.5">
      <h2>
        {/* Reemplaza la entrada, como las pestañas de días: volver sale de la rutina. */}
        <button aria-current={isSelected ? 'true' : undefined} onClick={() => leaveTo(links.day(routineId, day.id))} className={`${item} font-titulo text-2xl font-bold wrap-anywhere`}>{day.name}</button>
      </h2>
      <ul>
        {day.exercises.map((e, i) => (
          <li key={e.id} className={e.supersetGroup !== null ? 'border-l-3 border-borde' : ''}>
            {e.supersetGroup !== null && !isLinked(day.exercises[i - 1], e) && <p className="px-2 pt-1 text-[0.8125rem] font-semibold text-suave">Superserie</p>}
            <button aria-current={e.id === selectedId ? 'true' : undefined} onClick={() => leaveTo(links.planned(routineId, day.id, e.id))} className={`${item} group`}>
              <span className="block text-[0.9375rem] font-semibold wrap-anywhere">{e.exercise.name}</span>
              <span className="text-[0.875rem] text-suave group-aria-[current]:text-sobre-acento-suave">{formatPlan(e)}</span>
            </button>
          </li>
        ))}
      </ul>
      <a href={links.addExercise(routineId, day.id)} aria-label={`Agregar ejercicio a ${day.name}`} className="flex min-h-10 items-center px-2 text-[0.9375rem] font-semibold text-suave">+ Agregar</a>
    </section>
  )
}

interface PanelProps {
  routineId: string
  day: DayView
  planned: PlannedExercise
  onChanged: (field: string, before: PlannedValues) => void
}

function PlannedPanel({ routineId, day, planned, onChanged }: PanelProps) {
  // Sin nada escrito, muestra lo guardado: así se actualiza al deshacer.
  const [draft, setDraft] = useState<PlannedValues | null>(null)
  const values = draft ?? valuesOf(planned)
  const [removing, setRemoving] = useState(false)
  const { error, run } = useAction()

  function change(part: Partial<PlannedValues>) {
    const next = { ...values, ...part }
    const before = valuesOf(planned)
    setDraft(next)
    // Lo que queda a medias, como un campo vacío, no se guarda: se avisa y sigue lo anterior.
    void run(async () => {
      await updatePlanned(db, planned.id, next)
      onChanged(Object.keys(part)[0]!, before)
    })
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-titulo text-3xl font-bold uppercase leading-none wrap-anywhere">{planned.exercise.name}</h2>
        <p className="mt-1 text-[0.9375rem] text-suave">{day.name} · se guarda solo</p>
        <ErrorText>{error}</ErrorText>
      </div>
      <PlannedFields exercise={planned.exercise} values={values} onChange={change} />
      <a href={links.plannedData(routineId, day.id, planned.id)} className={`${quiet} flex items-center justify-between`}>
        Datos del ejercicio <span aria-hidden className="text-suave">›</span>
      </a>
      {removing ? (
        <Confirm
          text={`¿Quitarlo de ${day.name}? Lo ya entrenado no se pierde.`}
          confirm="Quitar"
          onCancel={() => setRemoving(false)}
          onConfirm={() => void run(async () => {
            await removePlanned(db, planned.id)
            leaveTo(links.day(routineId, day.id))
          })}
        />
      ) : <button onClick={() => setRemoving(true)} className={`${dangerOutline} w-full`}>Quitar del día</button>}
    </section>
  )
}

/** Cuánto trabaja cada músculo en la semana: para armar la rutina viendo el efecto de cada cambio. */
function WeeklySets({ exercises, selected }: { exercises: PlannedExercise[]; selected?: PlannedExercise }) {
  const sets = plannedSets(
    exercises.map((e) => e.exercise),
    exercises.map((e) => ({ routineExerciseId: e.id, exerciseId: e.exerciseId, sets: e.sets })),
  )
  const max = sets[0]?.sets ?? 0
  if (max === 0) return null
  const own = selected && new Set([selected.exercise.primaryMuscle, ...selected.exercise.secondaryMuscles])
  return (
    <section className="shrink-0 border-t border-linea pt-4">
      <h2 className="font-semibold">Series por semana</h2>
      <p className="mb-3 text-[0.9375rem] text-suave">Toda la rutina. Más ámbar, más series</p>
      <BodyMap levels={new Map(sets.map((m) => [m.muscle, m.sets / max]))} className={own ? 'h-28' : undefined} />
      <dl className="mt-2">
        {sets.filter((m) => !own || own.has(m.muscle)).map((m) => (
          <div key={m.muscle} className="flex min-h-8 items-center justify-between gap-3">
            <dt>{MUSCLES[m.muscle]}</dt>
            <dd className="font-titulo text-xl font-bold tabular-nums">{formatKg(m.sets)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
