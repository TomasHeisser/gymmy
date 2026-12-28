import type { Muscle } from '../domain/types'

const HALF_BODY =
  'M50 24 L55 24 L56 30 L68 34 C76 35 80 41 80 48 L82 70 L88 98 C90 104 87 109 84 108 C81 107 82 102 81 99 L74 72 L70 54 L67 80 L69 102 C71 116 69 134 66 148 C68 162 66 176 62 190 L66 197 L55 197 L54 150 L50 112 Z'

type Shapes = Partial<Record<Muscle, string>>

/** Mitad derecha de cada vista; la otra se dibuja reflejada. */
const FRONT: Shapes = {
  chest: 'M51 40 C57 36 64 37 67 42 C68 50 63 56 56 56 C53 56 51 55 51 53 Z',
  front_delts: 'M66 35 C71 35 75 39 75 46 C72 47 70 46 68.5 43 C67.5 40 66.5 38 66 35 Z',
  side_delts: 'M71 35.5 C78 37 80 43 79.5 51 C77.5 50 76.8 47 76.5 44 C75.5 40 74 37.5 71 35.5 Z',
  biceps: 'M71 49 C75 48 79 52 80 58 C80.5 63 80 67 78 69 C74 67 72 60 71 49 Z',
  forearms: 'M75.5 71 C79 69 82 72 84 80 C85.5 87 86.5 92 87 97 L82.5 98 C80 90 77 82 75.5 71 Z',
  abs: 'M51 59 L59 58 C61 68 61 80 58 93 L51 100 Z',
  adductors: 'M51 106 C55 106 57.5 111 57.5 119 C57.5 127 56 133 54 139 C52 130 51 117 51 106 Z',
  quads: 'M58.5 104 C64 100 68 104 69 113 C70 126 67 138 65 147 L57 147 C56 141 58 130 59.5 120 C60.5 113 59.5 108 58.5 104 Z',
}

const BACK: Shapes = {
  upper_back: 'M51 27 C54 31 60 33 66 36 C65 44 60 53 51 62 Z',
  rear_delts: 'M67.5 35.5 C75 35.5 80 40 79.5 48 C75 48 70 44 67.5 35.5 Z',
  triceps: 'M71.5 48 C76 49 80 52 80.5 58 C81 63 80 67 78 69 C74 66 72 58 71.5 48 Z',
  forearms: FRONT.forearms,
  lats: 'M52 64 C58 56 63 49 67 44 C71 53 69 67 64 80 L52 88 Z',
  glutes: 'M51 95 C58 91 66 93 68.5 101 C70 110 62 114 51 113 Z',
  hamstrings: 'M53 116 C59 117 65 115 69 112 C69 126 66.5 138 64.5 147 L56 147 C54 138 52 128 53 116 Z',
  calves: 'M55 152 C59 149 64.5 151 65.5 159 C66 169 63.5 177 61 185 L56.5 185 C54.5 174 54 162 55 152 Z',
}

interface Props {
  /** Cuánto se pinta cada músculo, de 0 a 1. Los que no están quedan apagados. */
  levels: Map<Muscle, number>
  /** Músculo marcado con un borde. */
  selected?: Muscle | null
  /** Con esto se puede tocar. Es un atajo: la lista de al lado hace lo mismo. */
  onPick?: (muscle: Muscle) => void
  className?: string
}

/** Músculos sobre una silueta. Es un resumen visual: los datos van siempre en texto al lado. */
export function BodyMap({ levels, selected, onPick, className = 'h-44' }: Props) {
  const view = (label: string, shapes: Shapes) => {
    const half = (
      <>
        <path d={HALF_BODY} className="fill-marca" />
        {(Object.keys(shapes) as Muscle[]).map((muscle) => {
          const level = Math.min(1, levels.get(muscle) ?? 0)
          return (
            <g key={muscle} onClick={onPick && (() => onPick(muscle))} className={onPick && 'cursor-pointer'}>
              <path d={shapes[muscle]} className="fill-fondo" />
              {level > 0 && <path d={shapes[muscle]} className="fill-acento" opacity={0.25 + 0.75 * level} />}
              {muscle === selected && <path d={shapes[muscle]} className="fill-none stroke-texto" strokeWidth={1.5} />}
            </g>
          )
        })}
      </>
    )
    return (
      <figure className="text-center">
        <svg viewBox="8 0 84 200" className={`mx-auto ${className}`}>
          <ellipse cx="50" cy="13" rx="8" ry="10.5" className="fill-marca" />
          {half}
          <g transform="translate(100 0) scale(-1 1)">{half}</g>
        </svg>
        <figcaption className="text-[0.9375rem] text-suave">{label}</figcaption>
      </figure>
    )
  }
  return <div aria-hidden className="grid grid-cols-2">{view('De frente', FRONT)}{view('De espalda', BACK)}</div>
}
