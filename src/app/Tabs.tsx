import { ICONS } from './icons'
import { paths, type Route } from './route'

const TABS: { label: string; icon: keyof typeof ICONS; href: string; routes: Route['name'][] }[] = [
  { label: 'Hoy', icon: 'dumbbell', href: paths.today, routes: ['today', 'summary'] },
  { label: 'Historial', icon: 'calendar', href: paths.history, routes: ['history', 'workout'] },
  { label: 'Rutinas', icon: 'list', href: paths.routines, routes: ['routines', 'routine'] },
  { label: 'Progreso', icon: 'chart', href: paths.progress, routes: ['progress', 'exerciseProgress'] },
]

interface Props {
  current: Route['name']
  /** En el teléfono, durante un ejercicio, el lugar es del descanso. El menú lateral queda siempre. */
  isHidden?: boolean
  onNavigate: () => void
}

/** Abajo en el teléfono; con ancho de sobra, un menú lateral con las mismas secciones. */
export function Tabs({ current, isHidden, onNavigate }: Props) {
  return (
    <nav aria-label="Secciones" className={`border-t border-linea lg:fixed lg:inset-y-0 lg:left-0 lg:w-52 lg:border-r lg:border-t-0 lg:bg-fondo lg:px-3 lg:pt-8 ${isHidden ? 'max-lg:hidden' : ''}`}>
      <p aria-hidden className="mb-6 px-3 font-titulo text-3xl font-bold uppercase leading-none max-lg:hidden">Gymmy</p>
      <div className="mx-auto grid max-w-xl grid-cols-4 lg:grid-cols-1 lg:gap-1">
        {TABS.map(({ label, icon, href, routes }) => (
          <a
            key={href}
            href={href}
            onClick={() => {
              // Tocar la pestaña en la que ya se está lleva arriba; las demás abren donde corresponde.
              if (routes.includes(current)) window.scrollTo(0, 0)
              onNavigate()
            }}
            aria-current={routes.includes(current) ? 'page' : undefined}
            className="-mt-px flex h-16 flex-col items-center justify-center gap-0.5 border-t-3 border-transparent text-[min(0.8125rem,3.6vw)] font-medium text-suave aria-[current]:border-texto aria-[current]:font-semibold aria-[current]:text-texto lg:mt-0 lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:border-0 lg:px-3 lg:text-base lg:aria-[current]:bg-panel"
          >
            {ICONS[icon]}
            {label}
          </a>
        ))}
      </div>
    </nav>
  )
}
