import type { SetType, SetValues } from './types'

export interface ExportWorkout {
  date: string
  dayName: string
  isBadDay: boolean
  isDeload: boolean
  exercises: { name: string; sets: SetValues[] }[]
}

const TYPE_NAME: Record<SetType, string> = { warmup: 'Calentamiento', working: 'Efectiva', drop: 'Drop' }
const HEADER = ['Fecha', 'Día', 'Ejercicio', 'Tipo', 'Serie', 'Kg', 'Reps', 'Etiquetas', 'Al fallo']

export const workoutTags = (w: { isBadDay: boolean; isDeload: boolean }): string[] =>
  [w.isBadDay && 'Día malo', w.isDeload && 'Descarga'].filter((tag) => tag !== false)

/**
 * Una planilla ejecuta como fórmula el texto que empieza con estos signos,
 * incluidas sus variantes de ancho completo. El apóstrofo la obliga a tratarlo como texto.
 */
const safeText = (text: string) => (/^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(text) ? `'${text}` : text)

const decimalComma = (value: number | null) =>
  value === null ? '' : String(Math.round(value * 100) / 100).replace('.', ',')

/** Las comillas en los decimales evitan que la coma se confunda con un separador. */
const quote = (cell: string) => (/[;,"\r\n\t]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell)

/**
 * RF-33: una fila por serie hecha, para planillas en español de Argentina.
 * - `;` como separador, porque la coma es el decimal.
 * - Fecha AAAA-MM-DD: no se confunde día con mes en ninguna configuración.
 * - BOM: sin él, Excel lee mal las tildes. Google Sheets no lo necesita, pero lo acepta.
 */
export function toCsv(workouts: ExportWorkout[]): string {
  const rows = workouts.flatMap((workout) =>
    workout.exercises.flatMap(({ name, sets }) =>
      sets.map((set, i) => [
        workout.date,
        safeText(workout.dayName),
        safeText(name),
        TYPE_NAME[set.type],
        String(sets.slice(0, i + 1).filter((s) => s.type === set.type).length),
        decimalComma(set.weightKg),
        String(set.reps ?? ''),
        workoutTags(workout).join(', '),
        set.toFailure ? 'Sí' : '',
      ]),
    ),
  )
  return `\uFEFF${[HEADER, ...rows].map((row) => row.map(quote).join(';')).join('\r\n')}\r\n`
}
