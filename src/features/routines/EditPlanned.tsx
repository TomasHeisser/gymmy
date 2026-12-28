import { useLiveQuery } from 'dexie-react-hooks'
import { paths } from '../../app/route'
import { getRoutine } from '../../db/routines'
import { db } from '../../db/schema'
import { PlannedForm } from './PlannedForm'

/** El formulario de la rutina, abierto desde el entrenamiento: al guardar se vuelve al ejercicio. */
export function EditPlanned({ id }: { id: string }) {
  const found = useLiveQuery(async () => {
    const row = await db.routineExercises.get(id)
    const parent = row && (await db.routineDays.get(row.routineDayId))
    const view = parent && (await getRoutine(db, parent.routineId))
    const day = view?.days.find((d) => d.id === parent?.id)
    const planned = day?.exercises.find((e) => e.id === id)
    return day && planned ? { routineId: day.routineId, day, planned } : null
  }, [id])
  if (found === undefined) return null
  if (!found) return <a href={paths.today} className="font-semibold">Volver a Hoy</a>
  return <PlannedForm {...found} exerciseHref={paths.exercise(id)} />
}
