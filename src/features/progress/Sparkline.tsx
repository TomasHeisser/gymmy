const WIDTH = 64
const HEIGHT = 28
const PAD = 5

/** Forma de los últimos valores. Los números están en la fila y en el detalle. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const low = Math.min(...values)
  const range = Math.max(...values) - low
  const x = (i: number) => PAD + (i / (values.length - 1)) * (WIDTH - 2 * PAD)
  const y = (value: number) => (range === 0 ? HEIGHT / 2 : HEIGHT - PAD - ((value - low) / range) * (HEIGHT - 2 * PAD))
  return (
    <svg width={WIDTH} height={HEIGHT} aria-hidden className="shrink-0">
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-suave" />
      <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r={4} className="fill-acento" />
    </svg>
  )
}
