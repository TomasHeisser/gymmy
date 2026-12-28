import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useRef, useState } from 'react'
import { CHANGE, paths, PLAN } from '../../app/route'
import { Back } from '../../app/Back'
import { usePlace } from '../../app/history'
import { setCompleted } from '../../db/complete-set'
import { getNextUp } from '../../db/next-step'
import { db } from '../../db/schema'
import {
  changeSets, type ExerciseState, getActiveRoutine, getExercise, getOpenSession, getSessionExercises, getSuperset, hasDoneSets, isDeloadWeek, moveSession, removeFromSession, replaceExercise,
  type SetState, type Superset,
} from '../../db/workouts'
import { improvement, unusualFrom } from '../../domain/progression'
import { addDrop, addWarmup, canConfirm, editSet, followWarmups, hasAssistance, isFailurePlanned, isRepeatedTap, lastDoneIndex, nextWarmup, setAssistance, setFailure, type Tap } from '../../domain/set-edits'
import { stayAwake } from '../../push/awake'
import { getMode } from '../../push/mode'
import { AssistToggle } from '../../ui/AssistToggle'
import { primary, secondary } from '../../ui/button-styles'
import { Check } from '../../ui/Check'
import { formatClock, formatKg, formatPlan } from '../../ui/format'
import { NumberField } from '../../ui/NumberField'
import { useSubpath } from '../routines/nav'
import { finishWorkout } from '../today/finish'
import { type Action, ChangeSheet } from './ChangeSheet'
import { Illustration } from './Illustration'
import { Note } from './Note'
import { ReplaceExercise } from './ReplaceExercise'
import { SupersetNav } from './SupersetNav'
import { WeightNotice } from './WeightNotice'
import { noticeRow, noticeText } from '../../ui/notice-styles'
import { Title } from '../../ui/Title'

/** Espacio que no corta el renglón: la flecha no queda sola. */
const NBSP = '\u00a0'

/** Con letra grande no entran las cuatro columnas: el nombre pasa arriba de los números. */
const ROW = 'grid grid-cols-[1fr_6rem_3.5rem_3rem] items-center gap-2 pl-3 pr-1 @max-[21rem]:grid-cols-[1fr_min(3.5rem,24cqw)_min(3rem,16cqw)] @max-[21rem]:gap-y-0'
const NAME = '@max-[21rem]:col-span-3'
const TYPE_LABEL = { warmup: 'Aproximación', working: 'Serie', drop: 'Drop' }

// Aparte: el formulario es de Rutina y no hace falta para registrar series.
const EditPlanned = lazy(() => import('../routines/EditPlanned').then((m) => ({ default: m.EditPlanned })))

interface Props {
  id: string
  /** El entrenamiento terminó desde acá, o quedó vacío: Hoy vuelve al día que toca. */
  onFinish: () => void
}

export function ExerciseScreen({ id, onFinish }: Props) {
  const [section] = useSubpath(2)
  return section === PLAN ? <Suspense fallback={null}><EditPlanned id={id} /></Suspense> : <Workout id={id} isChanging={section === CHANGE} onFinish={onFinish} />
}

function Workout({ id, isChanging, onFinish }: Props & { isChanging: boolean }) {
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
    // En el entrenamiento de otro día y sin haberlo sumado: puede que ese día se haya empezado sin querer.
    const strayDay = isRecovered && !rows.some((r) => r.routineExerciseId === id) && (await hasDoneSets(db, open.id)) ? open.dayName : null
    return { state, superset, isDeload, isRecovered, strayDay, nextUp, previous: link(index - 1), next: link(index + 1) }
  }, [id])
  // Se queda hasta responder: al confirmar una serie, nada se corre de lugar.
  const [strayDay, setStrayDay] = useState<string | null>(null)
  if (data?.strayDay && !strayDay) setStrayDay(data.strayDay)
  const [choosing, setChoosing] = useState<'today' | 'routine' | null>(null)
  const openedHere = useRef(false)
  usePlace(choosing ?? '')

  if (!data) return null
  if (!data.state) return <a href={paths.today} className="font-semibold">Volver a Hoy</a>
  const { state, superset, isDeload, isRecovered, nextUp, previous, next } = data
  const isStarted = state.sets.some((s) => s.completedAt !== null)
  if (choosing && !isStarted) return <ReplaceExercise state={state} scope={choosing} onClose={() => setChoosing(null)} />

  function openChange() {
    openedHere.current = true
    window.location.hash = paths.exerciseChange(id)
  }
  function closeChange() {
    // Si la app se abrió directo en el panel, atrás no está el ejercicio.
    if (openedHere.current) window.history.back()
    else window.location.replace(paths.exercise(id))
  }

  function choose(action: Action) {
    // Reemplaza la entrada del panel: volver no tiene que llevar a un ejercicio que ya no está.
    if (action === 'remove') return void removeFromSession(db, id).then(() => window.location.replace(paths.today))
    closeChange()
    setChoosing(action === 'replace' ? 'today' : 'routine')
  }

  return (
    <>
      <Header
        state={state}
        superset={superset}
        isRecovered={isRecovered}
        isStarted={isStarted}
        onChange={openChange}
      />
      {isRecovered && strayDay && (
        <div className="mb-4 rounded-2xl bg-panel p-4">
          <p className="mb-3">Tenés <strong>{strayDay}</strong> en curso. ¿Estás haciendo {state.day.name}?</p>
          <button onClick={() => void moveSession(db, state.day.id).then(onFinish)} className={`${secondary} w-full`}>Sí, pasar a {state.day.name}</button>
        </div>
      )}
      <Sets key={state.exercise.id} state={state} superset={superset} isDeload={isDeload} nextUp={nextUp} onFinish={onFinish} />
      <Note key={`nota-${state.exercise.id}`} exercise={state.exercise} />
      <nav className="flex justify-between gap-4">
        {previous ? <a href={paths.exercise(previous.id)} className="py-3 text-suave">‹{NBSP}{previous.name}</a> : <span />}
        {next && <a href={paths.exercise(next.id)} className="py-3 text-right font-semibold">{next.name}{NBSP}›</a>}
      </nav>
      <Illustration exerciseId={state.exercise.id} name={state.exercise.name} />
      {isChanging && <ChangeSheet plannedId={id} isStarted={isStarted} isRecovered={isRecovered} onChoose={choose} onClose={closeChange} />}
    </>
  )
}

interface HeaderProps {
  state: ExerciseState
  superset: Superset | null
  isRecovered: boolean
  isStarted: boolean
  onChange: () => void
}

function Header({ state, superset, isRecovered, isStarted, onChange }: HeaderProps) {
  const { exercise, replaced, planned, day, restSeconds } = state
  return (
    <header className="mb-4">
      <div className="flex justify-between">
        <Back href={paths.today}>{isRecovered ? 'Hoy' : day.name}</Back>
        <button onClick={onChange} aria-haspopup="dialog" className="-mr-2 px-2 py-2.5 font-semibold">Cambiar</button>
      </div>
      <Title className="mb-1">{exercise.name}</Title>
      <p className="text-suave">
        {formatPlan(planned)}{exercise.isUnilateral && ' por lado'}{isRecovered && ` · de ${day.name}`} · descanso {formatClock(superset?.restSeconds ?? restSeconds)}{superset && ' por vuelta'}
      </p>
      {replaced && (
        <p className={`${noticeRow} min-h-11 text-suave`}>
          <span className={noticeText}>Hoy, en lugar de {replaced.name}</span>
          {!isStarted && (
            <button onClick={() => void replaceExercise(db, planned.id, replaced.id)} className="-mr-2 min-h-11 shrink-0 px-2 font-semibold">Deshacer</button>
          )}
        </p>
      )}
    </header>
  )
}

/** Mismo ancho mientras entren; si no, pasan a otro renglón. */
const extra = `${secondary} grow basis-0 min-w-fit whitespace-nowrap !px-2 aria-pressed:border-texto aria-pressed:bg-texto aria-pressed:text-fondo`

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

  const open = sets.filter((s) => s.type === 'working' && s.completedAt === null)
  const untouched = open.length > 0 && open.length === sets.filter((s) => s.type === 'working').length
  const current = sets.findIndex((s) => s.completedAt === null)
  // Mandan los kilos sin confirmar: subir de −2,5 puede terminar en lastre. Si no hay, lo elegido.
  const isAssisted = hasAssistance(open) || (choseAssisted && !open.some((s) => s.weightKg !== null && s.weightKg > 0))
  const lastDone = lastDoneIndex(sets)
  // En una superserie a medias, el paso siguiente ya lo da su propio botón.
  const isFinished = current === -1 && lastDone !== -1 && !superset?.turnId
  const previousKg = prefill.previous.filter((s) => s.type === 'working').map((s) => s.weightKg)
  const unusual = sets.flatMap((s, i) => {
    const usual = s.completedAt !== null && s.type === 'working' ? unusualFrom(s.weightKg, previousKg) : null
    return usual === null ? [] : [{ name: `Serie ${nthOf(sets, i) + 1}`, weightKg: s.weightKg!, usual }]
  })[0]

  return (
    <>
      <WeightNotice state={state} isDeload={isDeload} onChange={change} />
      {prefill.otherGymWeightKg !== null && (
        <p className="mb-4 rounded-2xl bg-panel px-3.5 py-3 text-suave">En otro gimnasio usaste {formatKg(prefill.otherGymWeightKg)} kg.</p>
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

      <div className="-mx-2 rounded-2xl bg-panel px-1 pb-1 @container">
        <div aria-hidden className={`${ROW} pb-1 pt-2 text-center text-[0.9375rem] text-suave`}>
          <span className="text-left @max-[21rem]:hidden">Última vez</span><span>kg</span><span>reps</span>
        </div>
        <ol className="space-y-0.5">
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
                className={`${ROW} min-h-17 rounded-xl @max-[21rem]:py-2 ${isCurrent ? 'bg-acento text-sobre-acento' : ''}`}
              >
                <div className={`min-w-0 text-[0.9375rem] leading-tight ${NAME} ${soft}`}>
                  {set.type === 'working' && <span className={`block font-semibold ${isCurrent ? 'text-sobre-acento' : 'text-texto'}`}>{name}</span>}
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
                  {last && last.weightKg !== null && <span className="hidden @max-[21rem]:inline">Última vez </span>}
                  {last && last.weightKg !== null && <span className="whitespace-nowrap tabular-nums">{formatKg(last.weightKg)} × {last.reps}</span>}
                  {/* Antes de hacerla, cómo terminó la última vez; después, lo de hoy. */}
                  {!done && last?.toFailure && <span className="block">al fallo</span>}
                  {aimsToFail && <span className={`block whitespace-nowrap font-semibold ${isCurrent ? 'text-sobre-acento' : 'text-acento'}`}>Hoy al fallo</span>}
                  {result && <span className="block whitespace-nowrap font-semibold">{result}</span>}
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
                      return void setCompleted(db, planned.id, i, !done).then((wasDiscarded) => { if (wasDiscarded) onFinish() })
                    }
                    // Falta un dato: lleva a escribirlo en vez de no hacer nada.
                    const fields = [...e.currentTarget.closest('li')!.querySelectorAll('input')]
                    fields[set.weightKg === null ? 0 : 1]?.focus()
                  }}
                  className={`grid h-12 w-[min(3rem,16cqw)] place-items-center ${isCurrent ? '' : 'text-suave'} ${done || canConfirm(set) ? '' : 'opacity-40'}`}
                >
                  <Check on={done} />
                </button>
              </li>
            )
          })}
        </ol>
      </div>
      {/* Siempre los tres y en el mismo lugar: el que no se puede usar se apaga. */}
      <div className="mt-3 flex flex-wrap gap-2 text-[0.9375rem]">
        <button disabled={nextWarmup(sets, step) === null} onClick={() => change((s) => addWarmup(s, step))} className={extra}>Aproximación</button>
        <button disabled={lastDone === -1} onClick={() => change((s) => addDrop(s, step))} className={extra}>Drop</button>
        <button
          disabled={lastDone === -1}
          aria-pressed={sets[lastDone]?.toFailure ?? false}
          aria-label={lastDone === -1 ? 'Al fallo' : `Al fallo: ${TYPE_LABEL[sets[lastDone]!.type]} ${nthOf(sets, lastDone) + 1}`}
          onClick={() => change((s) => setFailure(s, lastDone, !s[lastDone]?.toFailure))}
          className={extra}
        >
          Al fallo
        </button>
      </div>
      {/* Siempre presente: un lector de pantalla solo anuncia lo que cambia adentro. */}
      <div role="status">
        {unusual && (
          <p className="mt-3 rounded-2xl bg-panel px-3.5 py-3">
            {unusual.name}: <strong className="font-semibold">{formatKg(unusual.weightKg)} kg</strong>. La última vez fueron {formatKg(unusual.usual)}. Si es un error, tocá el número y corregilo.
          </p>
        )}
        {removed && (
          <p className={`${noticeRow} mt-3 rounded-2xl bg-panel px-3.5 py-2`}>
            <span className={noticeText}>Quitaste {removed.name}</span>
            <button onClick={() => change((s) => s.toSpliced(removed.index, 0, removed.set))} className="-mr-2 min-h-11 shrink-0 px-2 font-semibold">Deshacer</button>
          </p>
        )}
      </div>
      {superset && <SupersetNav superset={superset} currentId={planned.id} />}
      {prefill.source === 'empty' && untouched && <p className="mt-3 text-suave">Es la primera vez: escribí el peso, corregí las reps y tocá el círculo. Las demás series se completan solas.</p>}
      {isFinished && <Continue nextUp={nextUp} onFinish={onFinish} />}
    </>
  )
}

/** Con el ejercicio completo: el que toca, aunque se haya dejado antes, o el cierre. */
function Continue({ nextUp, onFinish }: Pick<SetsProps, 'nextUp' | 'onFinish'>) {
  const look = `${primary} mt-3 grid w-full place-items-center py-2 text-center text-lg leading-tight`
  return nextUp
    ? <a href={paths.exercise(nextUp.id)} className={look}>Seguir con {nextUp.name}</a>
    : <button onClick={() => void finishWorkout(onFinish)} className={look}>Finalizar entrenamiento</button>
}
