import { useLiveQuery } from 'dexie-react-hooks'
import { Back } from '../../app/Back'
import { useCameFrom, usePlace } from '../../app/history'
import { ICONS } from '../../app/icons'
import { paths } from '../../app/route'
import { getCatalog } from '../../db/routines'
import { db, type Exercise } from '../../db/schema'
import { getActiveRoutine, getHistory } from '../../db/workouts'
import { BodyMap } from '../../ui/BodyMap'
import { formatKg } from '../../ui/format'
import { MUSCLES } from '../../ui/muscles'
import { Title } from '../../ui/Title'
import { Illustration } from '../exercise/Illustration'
import { EQUIPMENT } from './labels'
import { links } from './nav'

/** Un ejercicio del catálogo, para leer: cómo se hace, qué trabaja y dónde está. Cambiarlo es un paso aparte. */
export function ExerciseCard({ id }: { id: string }) {
  usePlace()
  const from = useCameFrom({ href: links.catalog, label: 'Ejercicios' })
  const data = useLiveQuery(async () => {
    const [catalog, active, history] = await Promise.all([getCatalog(db), getActiveRoutine(db), getHistory(db, id)])
    return {
      exercise: catalog.find((e) => e.id === id),
      routineId: active?.routine.id ?? '',
      uses: active?.days.flatMap((day) => day.exercises.filter((e) => e.exerciseId === id).map((planned) => ({ day, planned }))) ?? [],
      last: history.toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))[0]?.sets.find((s) => s.type === 'working'),
    }
  }, [id])
  if (!data) return null
  const { exercise, routineId, uses, last } = data
  if (!exercise) return <><Back href={from.href}>{from.label}</Back><p>Este ejercicio ya no existe.</p></>

  return (
    <>
      <div className="flex justify-between">
        <Back href={from.href}>{from.label}</Back>
        <a href={links.catalogExerciseData(id)} className="-mr-2 px-2 py-2.5 font-semibold">Editar</a>
      </div>
      <Title className="mb-1">{exercise.name}</Title>
      <p className="text-suave">{EQUIPMENT[exercise.equipment]} · sube de a {formatKg(exercise.weightStepKg)} kg{exercise.isUnilateral && ' · por lado'}</p>
      {exercise.notes && <p className="mt-2 whitespace-pre-line">{exercise.notes}</p>}
      <Illustration exerciseId={exercise.id} name={exercise.name} />
      <section className="mt-4 rounded-2xl bg-panel p-4">
        <h2 className="font-semibold">Trabaja {MUSCLES[exercise.primaryMuscle].toLowerCase()}</h2>
        {exercise.secondaryMuscles.length > 0 && (
          <p className="text-[0.9375rem] text-suave">También {list.format(exercise.secondaryMuscles.map((m) => MUSCLES[m].toLowerCase()))}: cada serie les suma la mitad</p>
        )}
        <div className="mt-3"><BodyMap levels={workedBy(exercise)} /></div>
      </section>
      <nav className="mt-4 rounded-2xl bg-panel px-3.5">
        {last && last.weightKg !== null && <Row href={paths.exerciseProgress(id)} label="Tu progreso" value={`Última vez ${formatKg(last.weightKg)} × ${last.reps}`} />}
        {uses.map(({ day, planned }) => <Row key={planned.id} href={links.planned(routineId, day.id, planned.id)} label="En tu rutina" value={day.name} />)}
        {!last && uses.length === 0 && <p className="py-4 text-suave">Todavía no lo hiciste ni está en tu rutina. Se agrega desde un día, en Rutinas.</p>}
      </nav>
    </>
  )
}

const list = new Intl.ListFormat('es-AR')

const workedBy = ({ primaryMuscle, secondaryMuscles }: Exercise) =>
  new Map([...secondaryMuscles.map((m) => [m, 0.3] as const), [primaryMuscle, 1] as const])

function Row({ href, label, value }: { href: string; label: string; value: string }) {
  return (
    <a href={href} className="flex min-h-14 items-center justify-between gap-3 border-b border-linea py-2 last:border-transparent">
      <span className="font-semibold">{label}</span>
      <span className="flex items-center gap-2 text-right text-suave">{value}<span aria-hidden className="shrink-0 [&_svg]:size-5">{ICONS.next}</span></span>
    </a>
  )
}
