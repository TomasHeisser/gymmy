export interface Change<T> {
  id: string
  /** Qué campo se cambió: seguir escribiendo en el mismo es un solo cambio. */
  field: string
  before: T
}

/** Suma un cambio a los que se pueden deshacer. El último va al final. */
export function pushChange<T>(changes: Change<T>[], next: Change<T>): Change<T>[] {
  const last = changes.at(-1)
  return last?.id === next.id && last.field === next.field ? changes : [...changes, next]
}
