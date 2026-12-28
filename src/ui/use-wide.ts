import { useSyncExternalStore } from 'react'

/** El mismo ancho que `lg:` en Tailwind: para cuando cambia qué se muestra y no solo cómo se acomoda. */
const WIDE = '(width >= 64rem)'

function subscribe(notify: () => void) {
  const media = window.matchMedia(WIDE)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

export const useIsWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches)
