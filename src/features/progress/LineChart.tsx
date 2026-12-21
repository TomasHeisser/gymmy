import { type KeyboardEvent, type PointerEvent, useCallback, useState } from 'react'
import { daysBetween, type WorkoutStatus } from '../../domain/metrics'
import { formatDecimal, formatFullDate, formatShortDate, formatWhole } from './labels'

export interface ChartPoint {
  date: string
  status: WorkoutStatus
  value: number | null
}

interface Props {
  label: string
  /** Al menos uno tiene que tener valor. */
  points: ChartPoint[]
  selected: number
  onSelect: (index: number) => void
  /** Lectura del punto elegido, para el lector de pantalla. */
  valueText: string
  fromZero?: boolean
}

const HEIGHT = 180
const PLOT = { left: 56, right: 10, top: 12, bottom: 30 }
/** Con más puntos, los círculos se tocan y tapan la línea. */
const MAX_DOTS = 40

/** SVG propio: son dos gráficos simples y así Progreso no suma una librería a la descarga. */
export function LineChart({ label, points, selected, onSelect, valueText, fromZero = false }: Props) {
  const [width, setWidth] = useState(0)
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const values = points.flatMap((p) => p.value ?? [])
  const ticks = niceTicks(fromZero ? 0 : Math.min(...values), Math.max(...values))
  const low = ticks[0]!
  const high = ticks.at(-1)!
  const first = points[0]!.date
  const last = points.at(-1)!.date
  const span = daysBetween(first, last)
  const formatEnd = first.slice(0, 4) === last.slice(0, 4) ? formatShortDate : formatFullDate
  const plotWidth = Math.max(0, width - PLOT.left - PLOT.right)
  const x = (date: string) => PLOT.left + (span === 0 ? plotWidth / 2 : (daysBetween(first, date) / span) * plotWidth)
  const y = (value: number) => PLOT.top + (1 - (value - low) / (high - low)) * (HEIGHT - PLOT.top - PLOT.bottom)

  const drawn = points.flatMap((p, index) => (p.value === null ? [] : [{ ...p, index, cx: x(p.date), cy: y(p.value) }]))
  // Los días malos y las descargas se ven, pero la línea del progreso no pasa por ellos.
  const line = drawn.filter((p) => p.status === 'normal').map((p) => `${p.cx},${p.cy}`).join(' ')

  function pick(event: PointerEvent<HTMLDivElement>) {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left
    const nearest = drawn.reduce((a, b) => (Math.abs(b.cx - at) < Math.abs(a.cx - at) ? b : a))
    if (nearest.index !== selected) onSelect(nearest.index)
  }

  function move(event: KeyboardEvent) {
    const target = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: points.length - 1 }[event.key]
    if (target === undefined) return
    event.preventDefault()
    onSelect(Math.min(points.length - 1, Math.max(0, target)))
  }

  return (
    <div
      ref={measure}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={points.length}
      aria-valuenow={selected + 1}
      aria-valuetext={valueText}
      onPointerDown={pick}
      onPointerMove={pick}
      onKeyDown={move}
      // Deslizar hacia los costados recorre los puntos; hacia arriba, la página.
      className="touch-pan-y rounded-lg select-none focus-visible:outline-2 focus-visible:outline-acento"
      style={{ height: HEIGHT }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden className="block fill-suave text-[0.9375rem] tabular-nums">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PLOT.left} x2={width - PLOT.right} y1={y(t)} y2={y(t)} className="stroke-linea" />
              <text x={PLOT.left - 8} y={y(t)} dy="0.35em" textAnchor="end">{high >= 10_000 ? `${formatDecimal(t / 1000)} mil` : formatWhole(t)}</text>
            </g>
          ))}
          <text x={span === 0 ? x(first) : PLOT.left} y={HEIGHT - 6} textAnchor={span === 0 ? 'middle' : 'start'}>{formatEnd(first)}</text>
          {span > 0 && <text x={width - PLOT.right} y={HEIGHT - 6} textAnchor="end">{formatEnd(last)}</text>}
          <line x1={x(points[selected]!.date)} x2={x(points[selected]!.date)} y1={PLOT.top} y2={HEIGHT - PLOT.bottom} className="stroke-suave" />
          <polyline points={line} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-acento" />
          {drawn.map((p) => {
            const isSelected = p.index === selected
            if (p.status === 'normal' && !isSelected && drawn.length > MAX_DOTS) return null
            return <Mark key={p.index} status={p.status} cx={p.cx} cy={p.cy} size={isSelected ? 6 : 4} />
          })}
        </svg>
      )}
    </div>
  )
}

/** La forma distingue el estado, no solo el color. */
export function Mark({ status, cx, cy, size }: { status: WorkoutStatus; cx: number; cy: number; size: number }) {
  if (status === 'normal') return <circle cx={cx} cy={cy} r={size} strokeWidth={2} className="fill-acento stroke-panel" />
  const className = 'fill-panel stroke-texto'
  return status === 'bad_day'
    ? <circle cx={cx} cy={cy} r={size} strokeWidth={2} className={className} />
    : <rect x={cx - size} y={cy - size} width={size * 2} height={size * 2} strokeWidth={2} className={className} />
}

/** Marcas en números enteros y redondos que abarcan los datos. */
function niceTicks(min: number, max: number): number[] {
  const raw = Math.max((max - min) / 3, 1)
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].find((m) => m * power >= raw)! * power
  const start = Math.floor(min / step)
  const end = Math.max(Math.ceil(max / step), start + 1)
  return Array.from({ length: end - start + 1 }, (_, i) => (start + i) * step)
}
