/** Cuerpo de texto de iOS con el tamaño de letra de fábrica. */
const IOS_DEFAULT_PX = 17
const BASE_PX = 16
/** Más grande, los números de una serie ya no entran en el ancho de un iPhone. */
const MAX_SCALE = 2

export const scaleOf = (bodyPx: number): number => Math.min(MAX_SCALE, Math.max(0.8, bodyPx / IOS_DEFAULT_PX))

/**
 * Sigue el tamaño de letra elegido en los ajustes del iPhone. Safari solo lo da en
 * la fuente del sistema: se mide ahí y se aplica a `rem`, que es la unidad de toda
 * la app. En Android lo hace el navegador, y en la Mac no hay un tamaño para seguir.
 */
export function followTextSize(): void {
  if (!CSS.supports('font', '-apple-system-body') || !CSS.supports('-webkit-touch-callout', 'none')) return
  const root = document.documentElement
  function apply() {
    const probe = document.createElement('span')
    probe.style.cssText = 'font: -apple-system-body; position: absolute; visibility: hidden'
    document.body.append(probe)
    root.style.fontSize = `${BASE_PX * scaleOf(parseFloat(getComputedStyle(probe).fontSize))}px`
    probe.remove()
  }
  apply()
  // Se puede cambiar desde el Centro de control, sin cerrar la app.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply() })
}
