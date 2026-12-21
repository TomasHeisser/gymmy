import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { paths } from '../../app/route'
import { db } from '../../db/schema'
import { changeSets, clearRest, getActiveRoutine, getExercise, getOpenSession, startRest, type ExerciseState, type SetState } from '../../db/workouts'
import { suggestWeight } from '../../domain/progression'
import { addDrop, addWarmup, applySuggestion, canConfirm, editSet, needsRest, shiftWeights, toggleSet } from '../../domain/set-edits'
import { Check } from '../../ui/Check'
import { formatClock, formatKg, formatPlan } from '../../ui/format'
import { NumberField } from '../../ui/NumberField'

const TYPE_LABEL = { warmup: 'Calentamiento', working: 'Serie', drop: 'Drop' }

export function ExerciseScreen({ id }: { id: string }) {
  const data = useLiveQuery(async () => {
    const [state, active, open] = await Promise.all([getExercise(db, id), getActiveRoutine(db), getOpenSession(db)])
    const isRecovered = open !== undefined && open.routineDayId !== state?.day.id
    const siblings = isRecovered ? [] : active?.days.find((d) => d.id === state?.day.id)?.exercises ?? []
    const names = await db.exercises.bulkGet(siblings.map((s) => s.exerciseId))
    const index = siblings.findIndex((s) => s.id === id)
    const link = (i: number) => (siblings[i] ? { id: siblings[i].id, name: names[i]?.name ?? '' } : null)
    return { state, isRecovered, previous: link(index - 1), next: link(index + 1) }
  }, [id])

  if (!data) return null
  if (!data.state) return <a href={paths.today} className="text-acento">Volver a Hoy</a>
  const { state, isRecovered, previous, next } = data

  return (
    <>
      <Header state={state} isRecovered={isRecovered} />
      <Sets state={state} />
      <nav className="mt-6 flex justify-between gap-4">
        {previous ? <a href={paths.exercise(previous.id)} className="py-3 text-suave">‹ {previous.name}</a> : <span />}
        {next && <a href={paths.exercise(next.id)} className="py-3 text-right font-semibold text-acento">{next.name} ›</a>}
      </nav>
    </>
  )
}

function Header({ state, isRecovered }: { state: ExerciseState; isRecovered: boolean }) {
  const [showNotes, setShowNotes] = useState(false)
  const { exercise, planned, day, restSeconds } = state
  return (
    <header className="mb-4">
      <div className="flex justify-between">
        <a href={paths.today} className="-ml-2 px-2 py-2.5 font-semibold text-acento">‹ {isRecovered ? 'Hoy' : day.name}</a>
        <button onClick={() => setShowNotes(!showNotes)} aria-expanded={showNotes} className="-mr-2 px-2 py-2.5 font-semibold text-acento">Notas</button>
      </div>
      <h1 className="text-2xl font-bold leading-tight">{exercise.name}</h1>
      <p className="text-suave">
        {formatPlan(planned)}{exercise.isUnilateral && ' por lado'}{isRecovered && ` · de ${day.name}`} · descanso {formatClock(restSeconds)}
      </p>
      {showNotes && (
        <textarea
          aria-label="Notas del ejercicio"
          defaultValue={exercise.notes}
          placeholder="Por ejemplo: asiento en 4, agarre neutro"
          rows={3}
          onChange={(e) => void db.exercises.update(exercise.id, { notes: e.target.value, updatedAt: new Date().toISOString() })}
          className="mt-3 w-full rounded-xl border border-linea bg-panel p-3 text-base"
        />
      )}
    </header>
  )
}

function Sets({ state }: { state: ExerciseState }) {
  const { planned, exercise, prefill, sets, restSeconds } = state
  const step = exercise.weightStepKg
  const change = (edit: (sets: SetState[]) => SetState[]) => void changeSets(db, planned.id, edit)

  async function toggle(index: number, wasDone: boolean) {
    await changeSets(db, planned.id, (s) => toggleSet(s, index, new Date().toISOString()))
    if (wasDone) return
    if (needsRest(sets, index)) await startRest(db, restSeconds)
    else await clearRest(db)
  }

  const suggestion = suggestWeight(prefill.previous, planned, step)
  const open = sets.filter((s) => s.type === 'working' && s.completedAt === null)
  const untouched = open.length > 0 && open.length === sets.filter((s) => s.type === 'working').length
  const showSuggestion = suggestion !== null && untouched && open.some((s) => (s.weightKg ?? 0) < suggestion)
  const current = sets.findIndex((s) => s.completedAt === null)
  const canShift = open.some((s) => s.weightKg !== null)
  const button = 'h-12 rounded-xl border border-linea bg-panel font-semibold disabled:opacity-40'

  return (
    <>
      {showSuggestion && (
        <button
          onClick={() => change((s) => applySuggestion(s, suggestion, planned.repsMin))}
          className="mb-4 flex min-h-12 w-full items-center justify-between rounded-xl bg-acento/15 px-4 text-left"
        >
          <span>Llegaste a {planned.repsMax} reps</span>
          <span className="font-semibold text-acento">Subir a {formatKg(suggestion)}</span>
        </button>
      )}
      {prefill.otherGymWeightKg !== null && (
        <p className="mb-4 rounded-xl bg-panel px-4 py-3 text-suave">En otro gimnasio usaste {formatKg(prefill.otherGymWeightKg)} kg.</p>
      )}

      <div aria-hidden className="mb-1 grid grid-cols-[1fr_5.5rem_4.5rem_3rem] gap-2 px-3 text-center text-sm text-suave">
        <span className="text-left">Última vez</span><span>kg</span><span>reps</span>
      </div>
      <ol className="space-y-2">
        {sets.map((set, i) => {
          const nth = sets.slice(0, i).filter((s) => s.type === set.type).length
          const last = prefill.previous.filter((s) => s.type === set.type)[nth]
          const name = `${TYPE_LABEL[set.type]} ${nth + 1}`
          const done = set.completedAt !== null
          return (
            <li
              // Por posición: el id aparece al guardar la primera tecla y cambiarlo cerraría el teclado.
              key={i}
              className={`grid grid-cols-[1fr_5.5rem_4.5rem_3rem] items-center gap-2 rounded-xl border bg-panel px-3 py-2 ${i === current ? 'border-acento' : 'border-transparent'}`}
            >
              <div className="min-w-0 text-suave">
                {set.type !== 'working' && (
                  <button onClick={() => change((s) => s.toSpliced(i, 1))} aria-label={`Quitar ${name}`} className="block min-h-11 text-left text-sm font-semibold text-texto">
                    {set.type === 'drop' ? 'Drop' : 'Calent.'} <span className="text-suave">✕</span>
                  </button>
                )}
                {last && last.weightKg !== null && <span className="whitespace-nowrap tabular-nums">{formatKg(last.weightKg)} × {last.reps}</span>}
                {!last && set.type === 'working' && '—'}
              </div>
              <NumberField label={`${name}, kilos`} value={set.weightKg} onChange={(weightKg) => change((s) => editSet(s, i, { weightKg }))} />
              <NumberField label={`${name}, repeticiones`} integer value={set.reps} onChange={(reps) => change((s) => editSet(s, i, { reps }))} />
              <button
                aria-label={`${done ? 'Desmarcar' : 'Confirmar'} ${name}`}
                aria-pressed={done}
                disabled={!done && !canConfirm(set)}
                onClick={() => void toggle(i, done)}
                className="grid size-12 place-items-center disabled:opacity-40"
              >
                <Check on={done} />
              </button>
            </li>
          )
        })}
      </ol>
      {prefill.source === 'empty' && untouched && <p className="mt-3 text-suave">Es la primera vez: cargá la primera serie y las demás se completan solas.</p>}

      <p className="mb-2 mt-5 text-sm text-suave">Series sin confirmar</p>
      <div className="grid grid-cols-2 gap-3">
        <button disabled={!canShift} onClick={() => change((s) => shiftWeights(s, -step))} className={button}>− {formatKg(step)}</button>
        <button disabled={!canShift} onClick={() => change((s) => shiftWeights(s, step))} className={button}>+ {formatKg(step)}</button>
        <button onClick={() => change((s) => addWarmup(s, step))} className={button}>Calentamiento</button>
        <button onClick={() => change((s) => addDrop(s, step))} className={button}>Drop</button>
      </div>
    </>
  )
}
