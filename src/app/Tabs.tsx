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
  onNavigate: () => void
}

export function Tabs({ current, onNavigate }: Props) {
  return (
    <nav aria-label="Secciones" className="border-t border-linea">
      <div className="mx-auto grid max-w-xl grid-cols-4">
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
            className="-mt-px flex h-16 flex-col items-center justify-center gap-0.5 border-t-3 border-transparent text-[0.8125rem] font-medium text-suave aria-[current]:border-acento aria-[current]:font-semibold aria-[current]:text-texto"
          >
            {ICONS[icon]}
            {label}
          </a>
        ))}
      </div>
    </nav>
  )
}
