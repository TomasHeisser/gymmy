import { paths } from '../../app/route'
import { db } from '../../db/schema'
import { finishSession } from '../../db/workouts'

/** Termina el entrenamiento y muestra el resumen. Desde los dos lugares, volver atrás lleva a Hoy. */
export async function finishWorkout(onFinish: () => void): Promise<void> {
  const id = await finishSession(db)
  onFinish()
  const next = id ? paths.summary(id) : paths.today
  // Un ejercicio terminado se reemplaza: volver a él empezaría otro entrenamiento.
  if (window.location.hash.startsWith(paths.exercise(''))) window.location.replace(next)
  else window.location.hash = next
}
