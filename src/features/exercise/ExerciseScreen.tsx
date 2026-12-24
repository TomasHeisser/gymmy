import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, type ReactNode, Suspense, useRef, useState } from 'react'
import { OPTIONS, paths, PLAN } from '../../app/route'
import { useScrollToTop } from '../../app/use-scroll-to-top'
import { setCompleted } from '../../db/complete-set'
import { getNextUp } from '../../db/next-step'
import { db } from '../../db/schema'
import {
  changeSets, type ExerciseState, getActiveRoutine, getExercise, getOpenSession, getSessionExercises, getSuperset, isDeloadWeek, removeFromSession, replaceExercise,
  type SetState, type Superset,
} from '../../db/workouts'
import { applyDeload, suggestDeload } from '../../domain/deload'
import { improvement, pendingRaise, unusualFrom } from '../../domain/progression'
import { addDrop, addWarmup, applySuggestion, canConfirm, editSet, followWarmups, hasAssistance, isFailurePlanned, isRepeatedTap, lastDoneIndex, nextWarmup, raiseEach, setAssistance, setFailure, shiftWeights, type Tap } from '../../domain/set-edits'
import { stayAwake } from '../../push/awake'
import { getMode } from '../../push/mode'
import { AssistToggle } from '../../ui/AssistToggle'
import { secondary } from '../../ui/button-styles'
import { Check } from '../../ui/Check'
import { formatClock, formatKg, formatPlan } from '../../ui/format'
import { NumberField } from '../../ui/NumberField'
import { useSubpath } from '../routines/nav'
import { finishWorkout } from '../today/finish'
import { Illustration, ILLUSTRATION_ID } from './Illustration'
import { type Action, Options } from './Options'
import { ReplaceExercise } from './ReplaceExercise'
import { SupersetNav } from './SupersetNav'
import { Title } from '../../ui/Title'

/** Con letra grande no entran las cinco columnas: «Última vez» pasa abajo de los números. */
const ROW = 'grid grid-cols-[1rem_1fr_6.25rem_3.5rem_3rem] items-center gap-2 px-2 @max-[21rem]:grid-cols-[1rem_1fr_3.5rem_3rem] @max-[21rem]:gap-y-0'
const TYPE_LABEL = { warmup: 'Aproximación', working: 'Serie', drop: 'Drop' }

// Aparte: el formulario es de Rutina y no hace falta para registrar series.
const EditPlanned = lazy(() => import('../routines/EditPlanned').then((m) => ({ default: m.EditPlanned })))

interface Props {
  id: string
  /** El entrenamiento terminó desde acá. */
  onFinish: () => void
}

export function ExerciseScreen({ id, onFinish }: Props) {
  const [section] = useSubpath(2)
  return section === PLAN ? <Suspense fallback={null}><EditPlanned id={id} /></Suspense> : <Workout id={id} showOptions={section === OPTIONS} onFinish={onFinish} />
}

function Workout({ id, showOptions, onFinish }: Props & { showOptions: boolean }) {
  const data = useLiveQuery(async () => {
    const [state, active, open, superset, isDeload, nextUp] = await Promise.all([
      getExercise(db, id), getActiveRoutine(db), getOpenSession(db), getSuperset(db, id), isDeloadWeek(db), getNextUp(db),
    ])
    const isRecovered = open !== undefined && open.routineDayId !== state?.day.id
    // Los de la misma superserie tienen su propio botón: anterior y siguiente saltan el bloque.
    const inBlock = (other: string) => other !== id && superset?.members.some((m) => m.id === other)
    const siblings = isRecovered ? [] : active?.days.find((d) => d.id === state?.day.id)?.exercises.filter((e) => !inBlock(e.id)) ?? []
    const rows = open ? await getSessionExercises(db, [open.id]) : []
    const names = await db.exercises.bulkGet(siblings.map((s) => rows.find((r) => r.routineExerciseId === s.id)?.exerciseId ?? s.exerciseId))
    const index = siblings.findIndex((s) => s.id === id)
    const link = (i: number) => (siblings[i] ? { id: siblings[i].id, name: names[i]?.name ?? '' } : null)
    return { state, superset, isDeload, isRecovered, nextUp, previous: link(index - 1), next: link(index + 1) }
  }, [id])
  const [choosing, setChoosing] = useState<'today' | 'routine' | null>(null)
  const openedHere = useRef(false)
  const [showNotes, setShowNotes] = useState(false)
  useScrollToTop()

  if (!data) return null
  if (!data.state) return <a href={paths.today} className="text-acento">Volver a Hoy</a>
  const { state, superset, isDeload, isRecovered, nextUp, previous, next } = data
  const isStarted = state.sets.some((s) => s.completedAt !== null)
  if (choosing && !isStarted) return <ReplaceExercise state={state} scope={choosing} onClose={() => setChoosing(null)} />

  function openOptions() {
    openedHere.current = true
    window.location.hash = paths.exerciseOptions(id)
  }
  function closeOptions() {
    // Si la app se abrió directo en el panel, atrás no está el ejercicio.
    if (openedHere.current) window.history.back()
    else window.location.replace(paths.exercise(id))
  }

  function choose(action: Action) {
    // Reemplaza la entrada del panel: volver no tiene que llevar a un ejercicio que ya no está.
    if (action === 'remove') return void removeFromSession(db, id).then(() => window.location.replace(paths.today))
    // Después de cerrar: al volver, el navegador repone el lugar anterior de la pantalla.
    if (action === 'illustration') window.addEventListener('hashchange', scrollToIllustration, { once: true })
    closeOptions()
    if (action === 'notes') setShowNotes(true)
    if (action === 'replace') setChoosing('today')
    if (action === 'swap') setChoosing('routine')
  }

  return (
    <>
      <Header
        state={state}
        superset={superset}
        isRecovered={isRecovered}
        isStarted={isStarted}
        showNotes={showNotes}
        onHideNotes={() => setShowNotes(false)}
        onOptions={openOptions}
      />
      <Sets key={state.exercise.id} state={state} superset={superset} isDeload={isDeload} nextUp={nextUp} onFinish={onFinish} />
      <nav className="mt-6 flex justify-between gap-4">
        {previous ? <a href={paths.exercise(previous.id)} className="py-3 text-suave">‹ {previous.name}</a> : <span />}
        {next && <a href={paths.exercise(next.id)} className="py-3 text-right font-semibold text-acento">{next.name} ›</a>}
      </nav>
      <Illustration exerciseId={state.exercise.id} name={state.exercise.name} />
      {showOptions && <Options state={state} isStarted={isStarted} isRecovered={isRecovered} onChoose={choose} onClose={closeOptions} />}
    </>
  )
}

const scrollToIllustration = () => document.getElementById(ILLUSTRATION_ID)?.scrollIntoView({ behavior: 'smooth', block: 'center' })

interface HeaderProps {
  state: ExerciseState
  superset: Superset | null
  isRecovered: boolean
  isStarted: boolean
  showNotes: boolean
  onHideNotes: () => void
  onOptions: () => void
}

function Header({ state, superset, isRecovered, isStarted, showNotes, onHideNotes, onOptions }: HeaderProps) {
  const { exercise, replaced, planned, day, restSeconds } = state
  return (
    <header className="mb-4">
      <div className="flex justify-between">
        <a href={paths.today} className="-ml-2 px-2 py-2.5 font-semibold text-acento">‹ {isRecovered ? 'Hoy' : day.name}</a>
        <button onClick={onOptions} aria-haspopup="dialog" className="-mr-2 px-2 py-2.5 font-semibold text-acento">Opciones</button>
      </div>
      <Title className="mb-1">{exercise.name}</Title>
      <p className="text-suave">
        {formatPlan(planned)}{exercise.isUnilateral && ' por lado'}{isRecovered && ` · de ${day.name}`} · descanso {formatClock(superset?.restSeconds ?? restSeconds)}{superset && ' por vuelta'}
      </p>
      {replaced && (
        <p className="flex min-h-11 items-center justify-between gap-3 text-suave">
          <span>Hoy, en lugar de {replaced.name}</span>
          {!isStarted && (
            <button onClick={() => void replaceExercise(db, planned.id, replaced.id)} className="-mr-2 min-h-11 shrink-0 px-2 font-semibold text-acento">Deshacer</button>
          )}
        </p>
      )}
      {showNotes && (
        <div className="mt-3">
          <textarea
            key={exercise.id}
            aria-label="Notas del ejercicio"
            defaultValue={exercise.notes}
            placeholder="Por ejemplo: asiento en 4, agarre neutro"
            rows={3}
            onChange={(e) => void db.exercises.update(exercise.id, { notes: e.target.value, updatedAt: new Date().toISOString() })}
            className="w-full rounded-xl border border-linea bg-panel p-3 text-base"
          />
          <button onClick={onHideNotes} className="-ml-2 min-h-11 px-2 font-semibold text-acento">Ocultar notas</button>
        </div>
      )}
    </header>
  )
}

/** Cuántas del mismo tipo hay antes. */
const nthOf = (sets: SetState[], index: number) => sets.slice(0, index).filter((s) => s.type === sets[index]?.type).length

interface SetsProps {
  state: ExerciseState
  superset: Superset | null
  isDeload: boolean
  nextUp: { id: string; name: string } | null
  onFinish: () => void
}

function Sets({ state, superset, isDeload, nextUp, onFinish }: SetsProps) {
  const { planned, exercise, prefill, sets } = state
  const step = exercise.weightStepKg
  const [choseAssisted, setChoseAssisted] = useState(() => hasAssistance(sets))
  const lastTap = useRef<Tap | null>(null)
  /** El drop o la aproximación que se quitó recién. Cualquier otro cambio lo olvida: su lugar ya no sería el mismo. */
  const [removed, setRemoved] = useState<{ set: SetState; index: number; name: string } | null>(null)
  const save = (edit: (sets: SetState[]) => SetState[]) => void changeSets(db, planned.id, (s) => followWarmups(s, edit(s), step))
  function change(edit: (sets: SetState[]) => SetState[]) {
    setRemoved(null)
    save(edit)
  }

  // En una descarga no tiene sentido proponer subir.
  const suggestion = isDeload ? null : pendingRaise(sets, prefill.previous, planned, step)
  const open = sets.filter((s) => s.type === 'working' && s.completedAt === null)
  const untouched = open.length > 0 && open.length === sets.filter((s) => s.type === 'working').length
  const deloadTo = isDeload && untouched ? suggestDeload(sets, prefill.sets, step) : null
  const current = sets.findIndex((s) => s.completedAt === null)
  // Mandan los kilos sin confirmar: subir de −2,5 puede terminar en lastre. Si no hay, lo elegido.
  const isAssisted = hasAssistance(open) || (choseAssisted && !open.some((s) => s.weightKg !== null && s.weightKg > 0))
  const lastDone = lastDoneIndex(sets)
  const canShift = open.some((s) => s.weightKg !== null)
  // En una superserie a medias, el paso siguiente ya lo da su propio botón.
  const isFinished = current === -1 && lastDone !== -1 && !superset?.turnId
  const previousKg = prefill.previous.filter((s) => s.type === 'working').map((s) => s.weightKg)
  const unusual = sets.flatMap((s, i) => {
    const usual = s.completedAt !== null && s.type === 'working' ? unusualFrom(s.weightKg, previousKg) : null
    return usual === null ? [] : [{ name: `Serie ${nthOf(sets, i) + 1}`, weightKg: s.weightKg!, usual }]
  })[0]

  return (
    <>
      {suggestion !== null && (
        <button
          onClick={() => change((s) => planned.repsBySet ? raiseEach(s, step, planned.repsBySet) : applySuggestion(s, suggestion, planned.repsMin))}
          className="mb-4 flex min-h-12 w-full items-center justify-between rounded-xl bg-acento/15 px-4 text-left"
        >
          <span>{planned.repsBySet ? 'Cumpliste todas las series' : `Llegaste a ${planned.repsMax} reps`}</span>
          <span className="font-semibold text-acento">{planned.repsBySet ? `Subir ${formatKg(step)} en cada una` : `Subir a ${formatKg(suggestion)}`}</span>
        </button>
      )}
      {deloadTo !== null && (
        <button
          onClick={() => change((s) => applyDeload(s, prefill.sets, step))}
          className="mb-4 flex min-h-12 w-full items-center justify-between rounded-xl bg-acento/15 px-4 text-left"
        >
          <span>Semana de descarga</span>
          <span className="font-semibold text-acento">Bajar a {formatKg(deloadTo)}</span>
        </button>
      )}
      {prefill.otherGymWeightKg !== null && (
        <p className="mb-4 rounded-xl bg-panel px-4 py-3 text-suave">En otro gimnasio usaste {formatKg(prefill.otherGymWeightKg)} kg.</p>
      )}

      {exercise.equipment === 'bodyweight' && (
        <AssistToggle
          isAssisted={isAssisted}
          onChange={(on) => {
            setChoseAssisted(on)
            // Sin kilos no hay nada que cambiar, y guardar empezaría el entrenamiento.
            if (sets.some((s) => s.completedAt === null && s.weightKg)) change((s) => setAssistance(s, on))
          }}
        />
      )}

      <div className="-mx-2 @container">
        <div aria-hidden className={`${ROW} mb-1.5 text-center text-[0.9375rem] text-suave`}>
          <span className="col-span-2 pl-6 text-left @max-[21rem]:hidden">Última vez</span><span className="@max-[21rem]:col-start-2">kg</span><span>reps</span>
        </div>
        <ol className="space-y-1">
          {sets.map((set, i) => {
            const nth = nthOf(sets, i)
            const last = prefill.previous.filter((s) => s.type === set.type)[nth]
            const name = `${TYPE_LABEL[set.type]} ${nth + 1}`
            const done = set.completedAt !== null
            const isCurrent = i === current
            const aimsToFail = !done && !isDeload && (set.toFailure ?? isFailurePlanned(sets, i, planned.failureGoal))
            const soft = isCurrent ? 'text-sobre-acento-suave' : 'text-suave'
            const look = isCurrent ? 'current' : 'set'
            // Un peso que parece mal escrito no se festeja como mejora.
            const better = done && set.type === 'working' && unusualFrom(set.weightKg, previousKg) === null ? improvement(last, set) : null
            const result = [
              better && ('kg' in better ? `+${formatKg(better.kg)} kg` : `+${better.reps} ${better.reps === 1 ? 'rep' : 'reps'}`),
              done && set.toFailure && 'fallo',
            ].filter(Boolean).join(' · ')
            return (
              <li
                // Por posición: el id aparece al guardar la primera tecla y cambiarlo cerraría el teclado.
                key={i}
                aria-current={isCurrent ? 'step' : undefined}
                // Lo que toca cambia de color, nunca de tamaño: al marcar, nada se mueve de lugar.
                className={`${ROW} min-h-18 rounded-xl @max-[21rem]:py-2 ${isCurrent ? 'bg-acento text-sobre-acento' : ''}`}
              >
                <span aria-hidden className={`font-titulo text-[1.375rem] font-semibold ${soft}`}>{set.type === 'working' && nth + 1}</span>
                <div className={`min-w-0 text-[0.9375rem] leading-tight @max-[21rem]:order-last @max-[21rem]:col-span-3 @max-[21rem]:col-start-2 ${soft}`}>
                  {set.type !== 'working' && (
                    <button
                      onClick={() => {
                        save((s) => s.toSpliced(i, 1))
                        setRemoved({ set, index: i, name })
                      }}
                      aria-label={`Quitar ${name}`}
                      className={`-my-1 block min-h-11 text-left font-semibold ${isCurrent ? 'text-sobre-acento' : 'text-texto'}`}
                    >
                      {set.type === 'drop' ? 'Drop' : 'Aprox.'} <span className={soft}>✕</span>
                    </button>
                  )}
                  {set.type === 'working' && <span className="hidden @max-[21rem]:inline">Última vez </span>}
                  {last && last.weightKg !== null && <span className="whitespace-nowrap tabular-nums">{formatKg(last.weightKg)} × {last.reps}</span>}
                  {!last && set.type === 'working' && '—'}
                  {/* Antes de hacerla, cómo terminó la última vez; después, lo de hoy. */}
                  {!done && last?.toFailure && <span className="block">al fallo</span>}
                  {aimsToFail && <span className={`block whitespace-nowrap font-semibold ${isCurrent ? 'text-sobre-acento' : 'text-acento'}`}>Hoy al fallo</span>}
                  {result && <span className="block whitespace-nowrap font-semibold text-acento">{result}</span>}
                </div>
                <NumberField label={`${name}, kilos`} look={look} negative={isAssisted} value={set.weightKg} onChange={(weightKg) => change((s) => editSet(s, i, { weightKg }))} />
                <NumberField label={`${name}, repeticiones`} look={look} integer value={set.reps} onChange={(reps) => change((s) => editSet(s, i, { reps }))} />
                <button
                  aria-label={`${done ? 'Desmarcar' : 'Confirmar'} ${name}`}
                  aria-pressed={done}
                  onClick={(e) => {
                    if (done || canConfirm(set)) {
                      const tap = { index: i, at: e.timeStamp }
                      if (isRepeatedTap(lastTap.current, tap)) return
                      lastTap.current = tap
                      setRemoved(null)
                      if (!done && getMode() !== 'off') stayAwake()
                      return void setCompleted(db, planned.id, i, !done)
                    }
                    // Falta un dato: lleva a escribirlo en vez de no hacer nada.
                    const fields = [...e.currentTarget.closest('li')!.querySelectorAll('input')]
                    fields[set.weightKg === null ? 0 : 1]?.focus()
                  }}
                  className={`grid size-12 place-items-center ${isCurrent ? '' : 'text-suave'} ${done || canConfirm(set) ? '' : 'opacity-40'}`}
                >
                  <Check on={done} />
                </button>
              </li>
            )
          })}
        </ol>
      </div>
      {/* Siempre presente: un lector de pantalla solo anuncia lo que cambia adentro. */}
      <div role="status">
        {unusual && (
          <p className="mt-3 rounded-xl bg-panel px-4 py-3">
            {unusual.name}: <strong className="font-semibold">{formatKg(unusual.weightKg)} kg</strong>. La última vez fueron {formatKg(unusual.usual)}. Si es un error, tocá el número y corregilo.
          </p>
        )}
        {removed && (
          <p className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2">
            <span>Quitaste {removed.name}</span>
            <button onClick={() => change((s) => s.toSpliced(removed.index, 0, removed.set))} className="-mr-2 min-h-11 shrink-0 px-2 font-semibold text-acento">Deshacer</button>
          </p>
        )}
      </div>
      {superset && <SupersetNav superset={superset} currentId={planned.id} />}
      {prefill.source === 'empty' && untouched && <p className="mt-3 text-suave">Es la primera vez: escribí el peso, corregí las reps y tocá el círculo. Las demás series se completan solas.</p>}

      {isFinished
        ? <Continue nextUp={nextUp} onFinish={onFinish} />
        : (
          <Group title="Peso de las que faltan">
            <button disabled={!canShift} onClick={() => change((s) => shiftWeights(s, -step, isAssisted))} className={secondary}>− {formatKg(step)}</button>
            <button disabled={!canShift} onClick={() => change((s) => shiftWeights(s, step, isAssisted))} className={secondary}>+ {formatKg(step)}</button>
          </Group>
        )}
      <Group title="Última serie hecha">
        <button
          disabled={lastDone === -1}
          aria-pressed={sets[lastDone]?.toFailure ?? false}
          onClick={() => change((s) => setFailure(s, lastDone, !s[lastDone]?.toFailure))}
          className={`${secondary} col-span-2 flex items-center justify-center gap-3`}
        >
          {lastDone === -1 ? 'Llegué al fallo' : `${TYPE_LABEL[sets[lastDone]!.type]} ${nthOf(sets, lastDone) + 1}: llegué al fallo`}
          <Check on={sets[lastDone]?.toFailure ?? false} />
        </button>
      </Group>
      <Group title="Agregar serie">
        {!isFinished && <button disabled={nextWarmup(sets, step) === null} onClick={() => change((s) => addWarmup(s, step))} className={secondary}>Aproximación</button>}
        <button onClick={() => change((s) => addDrop(s, step))} className={`${secondary} ${isFinished ? 'col-span-2' : ''}`}>Drop</button>
      </Group>
    </>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="mt-5">
      <p className="mb-2 text-[0.9375rem] text-suave">{title}</p>
      <div className="grid grid-cols-2 gap-2">{children}</div>
    </div>
  )
}

/** Con el ejercicio completo: el que toca, aunque se haya dejado antes, o el cierre. */
function Continue({ nextUp, onFinish }: Pick<SetsProps, 'nextUp' | 'onFinish'>) {
  const look = 'mt-5 grid min-h-14 w-full place-items-center rounded-xl bg-acento px-4 py-2 text-center text-lg font-semibold leading-tight text-sobre-acento'
  return nextUp
    ? <a href={paths.exercise(nextUp.id)} className={look}>Seguir con {nextUp.name}</a>
    : <button onClick={() => void finishWorkout(onFinish)} className={look}>Finalizar entrenamiento</button>
}
