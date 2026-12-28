import { type ComponentProps, useEffect, useRef } from 'react'

/** Aire entre lo que aparece y la barra de abajo. */
const GAP_PX = 16

/** Para lo que aparece al tocar algo: desplaza lo justo para que la barra de abajo no lo tape. */
export function Reveal(props: ComponentProps<'div'>) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    // Con un descanso en marcha la barra es más alta: se mide en el momento.
    const bar = document.getElementById('barra')?.offsetHeight ?? 0
    element.style.scrollMarginBottom = `${bar + GAP_PX}px`
    element.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])
  return <div ref={ref} {...props} />
}
