import { useState } from 'react'
import { paths } from '../../app/route'
import { addDay, type DayView, deleteDay, moveDay, movePlanned, type PlannedExercise, type RoutineView, toggleSuperset, updateDay } from '../../db/routines'
import { db } from '../../db/schema'
import { isLinked, type Step } from '../../domain/routine-edits'
import { formatClock, formatPlan } from '../../ui/format'
import { weekdayName } from './labels'
import { leaveTo, links } from './nav'
import { Confirm, ErrorText, Field, NameForm, Select, TextInput, useAction } from './parts'
import { dangerOutline, primary, secondary } from '../../ui/button-styles'

interface Props {
  view: RoutineView
  day: DayView
}

export function DayEditor({ view, day }: Props) {
  const [mode, setMode] = useState<'list' | 'order' | 'day'>('list')
  const { routine } = view
  const toggle = (next: 'order' | 'day') => setMode(mode === next ? 'list' : next)

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-3">
        <button aria-expanded={mode === 'day'} onClick={() => toggle('day')} className={secondary}>{mode === 'day' ? 'Cerrar' : 'Editar día'}</button>
        <button aria-pressed={mode === 'order'} disabled={day.exercises.length < 2} onClick={() => toggle('order')} className={`${secondary} disabled:opacity-40`}>
          {mode === 'order' ? 'Listo' : 'Ordenar y agrupar'}
        </button>
      </div>
      {mode === 'day' && <DayForm view={view} day={day} onClose={() => setMode('list')} />}

      {day.exercises.length === 0 && (
        <p className="mb-3 text-suave">Este día no tiene ejercicios. Agregá uno para poder entrenarlo.</p>
      )}
      {mode === 'order' ? <OrderList exercises={day.exercises} /> : (
        <ul className="border-t border-linea">
          {day.exercises.map((e, i) => {
            const inGroup = e.supersetGroup !== null
            const startsGroup = inGroup && !isLinked(day.exercises[i - 1], e)
            return (
              <li key={e.id} className={inGroup ? 'border-l-3 border-acento pl-3' : ''}>
                {startsGroup && <p className="pt-2 text-[0.9375rem] font-semibold">Superserie</p>}
                <a href={links.planned(routine.id, day.id, e.id)} className="flex min-h-15 items-center justify-between gap-3 border-b border-linea py-1.5 active:bg-panel">
                  <Summary planned={e} />
                  <span aria-hidden className="text-suave">›</span>
                </a>
              </li>
            )
          })}
        </ul>
      )}
      {mode !== 'order' && <a href={links.addExercise(routine.id, day.id)} className={`${primary} mt-5 grid place-items-center`}>Agregar ejercicio</a>}
    </>
  )
}

export function Summary({ planned: p }: { planned: PlannedExercise }) {
  return (
    <span className="min-w-0">
      <span className="block text-lg font-semibold leading-tight wrap-anywhere">{p.exercise.name}</span>
      <span className="text-[0.9375rem] text-suave">{formatPlan(p)} · {formatClock(p.restSeconds ?? p.exercise.defaultRestSeconds)}</span>
    </span>
  )
}

/**
 * Botones en vez de arrastrar: el dedo no compite con el scroll, sirve igual
 * con teclado y lector de pantalla, y cada toque queda guardado.
 */
export function OrderList({ exercises }: { exercises: PlannedExercise[] }) {
  const { error, run } = useAction()
  const [moved, setMoved] = useState<string | null>(null)
  const position = exercises.findIndex((e) => e.id === moved)
  const hasGroups = exercises.some((e) => e.supersetGroup !== null)

  const arrow = (e: PlannedExercise, step: Step, atEnd: boolean) => (
    <button
      aria-label={`${step === -1 ? 'Subir' : 'Bajar'} ${e.exercise.name}`}
      // Con `disabled` se perdería el foco del teclado al llegar al extremo.
      aria-disabled={atEnd}
      onClick={() => {
        if (atEnd) return
        setMoved(e.id)
        void run(() => movePlanned(db, e.id, step))
      }}
      className={`${secondary} w-12 shrink-0 text-xl aria-disabled:opacity-40`}
    >
      <span aria-hidden>{step === -1 ? '↑' : '↓'}</span>
    </button>
  )

  return (
    <>
      <p className="mb-3 text-suave">
        {hasGroups ? 'Una superserie se mueve entera desde sus extremos.' : 'Tocá "Unir" entre dos ejercicios para hacerlos en superserie.'}
      </p>
      <ErrorText>{error}</ErrorText>
      <p role="status" className="sr-only">
        {position >= 0 && `${exercises[position]!.exercise.name}: ${position + 1} de ${exercises.length}`}
      </p>
      <ul>
        {exercises.map((e, i) => {
          const next = exercises[i + 1]
          const linked = isLinked(e, next)
          return (
            <li key={e.id} className={e.supersetGroup !== null ? 'border-l-3 border-acento pl-3' : ''}>
              <div className="flex min-h-15 items-center gap-2 border-t border-linea py-1.5">
                <span className="min-w-0 flex-1"><Summary planned={e} /></span>
                {arrow(e, -1, i === 0)}
                {arrow(e, 1, !next)}
              </div>
              {next && (
                <button
                  aria-label={`${linked ? 'Separar' : 'Unir'} ${e.exercise.name} y ${next.exercise.name}`}
                  onClick={() => void run(() => toggleSuperset(db, e.id))}
                  className={`mx-auto block h-11 px-6 font-semibold focus-visible:outline-2 focus-visible:outline-acento ${linked ? 'text-acento' : 'text-suave'}`}
                >
                  {linked ? 'Separar' : 'Unir'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

const WEEKDAYS: [string, string][] = [['', 'Sin día fijo'], ...[1, 2, 3, 4, 5, 6, 7].map((n): [string, string] => [String(n), weekdayName(n)])]

export function DayForm({ view: { routine, days }, day, onClose }: Props & { onClose: () => void }) {
  const [name, setName] = useState(day.name)
  const [weekday, setWeekday] = useState(day.plannedWeekday)
  const [deleting, setDeleting] = useState(false)
  const { error, run } = useAction()
  const index = days.findIndex((d) => d.id === day.id)

  return (
    <div className="mb-4 rounded-xl bg-panel p-4">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await updateDay(db, day.id, { name, plannedWeekday: weekday })
            onClose()
          })
        }}
      >
        <Field label="Nombre del día"><TextInput value={name} onChange={setName} /></Field>
        <Field label="Día planeado">
          <Select value={weekday === null ? '' : String(weekday)} options={WEEKDAYS} onChange={(v) => setWeekday(v === '' ? null : Number(v))} />
        </Field>
        <button className={`${primary} w-full`}>Guardar</button>
      </form>
      <p aria-live="polite" className="mb-2 mt-5 text-suave">Es el {index + 1} de {days.length}</p>
      <div className="grid grid-cols-2 gap-3">
        <button aria-disabled={index === 0} onClick={() => void run(() => moveDay(db, day.id, -1))} className={`${secondary} aria-disabled:opacity-40`}>Mover antes</button>
        <button aria-disabled={index === days.length - 1} onClick={() => void run(() => moveDay(db, day.id, 1))} className={`${secondary} aria-disabled:opacity-40`}>Mover después</button>
      </div>
      {deleting ? (
        <Confirm
          text="¿Borrar este día y sus ejercicios de la rutina? Lo ya entrenado no se pierde."
          confirm="Borrar"
          onCancel={() => setDeleting(false)}
          onConfirm={() => void run(async () => {
            await deleteDay(db, day.id)
            leaveTo(paths.routine(routine.id))
          })}
        />
      ) : (
        <button onClick={() => setDeleting(true)} className={`${dangerOutline} mt-3 w-full`}>Borrar día</button>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

export function AddDay({ routineId, onClose }: { routineId: string; onClose: () => void }) {
  return (
    <NameForm
      label="Nombre del día"
      save="Agregar"
      onCancel={onClose}
      onSave={async (name) => {
        const id = await addDay(db, routineId, name)
        onClose()
        leaveTo(links.day(routineId, id))
      }}
    />
  )
}
