/**
 * Los botones de toda la app. El ancho y los márgenes los pone cada pantalla.
 * Cómo responden al tocarlos y el foco del teclado están en `src/index.css`.
 */
const base = 'min-h-12 rounded-[1.625rem] px-4 font-semibold disabled:opacity-50'

export const primary = `${base} bg-acento text-sobre-acento`
export const secondary = `${base} border border-borde`
/** Borra. */
export const danger = `${base} bg-peligro text-fondo`
/** Acción de texto, sin borde. El área de toque la pone cada pantalla. */
export const quiet = 'min-h-11 font-semibold disabled:opacity-50'
/** Abre la confirmación para borrar. */
export const dangerOutline = `${base} border border-borde text-peligro`
