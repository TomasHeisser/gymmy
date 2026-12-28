import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { markChangesSeen } from '../../app/changes'
import { isFirstRun } from '../../db/first-run'
import { db } from '../../db/schema'

const KEY = 'gymmy-bienvenida'

/** `undefined` mientras se averigua, para no mostrar Hoy un instante antes. */
export function useWelcome(ready: boolean): { isNew: boolean | undefined; finish: () => void } {
  // Quien elige la rutina de ejemplo no cambia ningún dato: hay que recordar que ya eligió.
  const [isDone, setIsDone] = useState(() => localStorage.getItem(KEY) !== null)
  const first = useLiveQuery(async () => (ready ? isFirstRun(db) : undefined), [ready])
  // Para quien recién llega no hay nada que haya cambiado.
  useEffect(() => { if (first && !isDone) markChangesSeen() }, [first, isDone])
  return {
    isNew: isDone ? false : first,
    finish() {
      localStorage.setItem(KEY, '1')
      setIsDone(true)
    },
  }
}
