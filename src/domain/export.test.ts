import { expect, it } from 'vitest'
import { type ExportWorkout, toCsv } from './export'

const workout = (patch: Partial<ExportWorkout> = {}): ExportWorkout => ({
  date: '2026-12-21', dayName: 'Lower', isBadDay: false, isDeload: false,
  exercises: [{ name: 'Hack', sets: [{ type: 'working', weightKg: 50, reps: 10 }] }],
  ...patch,
})
const lines = (csv: string) => csv.replace('\uFEFF', '').trimEnd().split('\r\n')

it('escribe una fila por serie, con BOM, punto y coma y coma decimal', () => {
  const csv = toCsv([workout({
    exercises: [{
      name: 'Hack',
      sets: [
        { type: 'warmup', weightKg: 25, reps: 8 },
        { type: 'working', weightKg: 52.5, reps: 10 },
        { type: 'working', weightKg: 52.5, reps: 9, toFailure: true },
        { type: 'drop', weightKg: 0, reps: 12 },
      ],
    }],
  })])
  expect(csv.startsWith('\uFEFFFecha;')).toBe(true)
  expect(lines(csv)).toEqual([
    'Fecha;Día;Ejercicio;Tipo;Serie;Kg;Reps;Etiquetas;Al fallo',
    '2026-12-21;Lower;Hack;Calentamiento;1;25;8;;',
    '2026-12-21;Lower;Hack;Efectiva;1;"52,5";10;;',
    '2026-12-21;Lower;Hack;Efectiva;2;"52,5";9;;Sí',
    '2026-12-21;Lower;Hack;Drop;1;0;12;;',
  ])
})

it('anota las etiquetas', () => {
  expect(lines(toCsv([workout({ isBadDay: true, isDeload: true })]))[1]).toMatch(/;"Día malo, Descarga";$/)
})

it.each(['=1+1', '+1', '-1', '@SUM(A1)', '  =1+1', '\t=1', '＝1+1'])('no deja que %j se ejecute como fórmula', (name) => {
  const csv = toCsv([workout({ dayName: name, exercises: [{ name, sets: [{ type: 'working', weightKg: 1, reps: 1 }] }] })])
  expect(csv.split(`'${name}`)).toHaveLength(3)
})

it('escapa separadores, comillas y saltos de línea', () => {
  const [exercise] = workout().exercises
  const csv = toCsv([workout({ exercises: [{ ...exercise!, name: 'Press; "banco"\nalto' }] })])
  expect(csv).toContain(';"Press; ""banco""\nalto";')
})

it('sin entrenamientos queda solo el encabezado', () => {
  expect(lines(toCsv([]))).toHaveLength(1)
})
