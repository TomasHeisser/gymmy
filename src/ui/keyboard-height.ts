interface Visible {
  height: number
  offsetTop: number
  scale: number
}

/** Cuánto tapa el teclado, en px. Con la pantalla ampliada con los dedos no se puede saber: 0. */
export function keyboardHeight(pageHeight: number, visible: Visible): number {
  if (visible.scale > 1.01) return 0
  return Math.max(0, Math.round(pageHeight - visible.height - visible.offsetTop))
}

/**
 * Avisa cada vez que el teclado sube o baja. El teléfono no achica la página: solo
 * lo visible, así que lo pegado abajo queda detrás. Devuelve cómo dejar de escuchar.
 */
export function followKeyboardHeight(onChange: (height: number) => void): () => void {
  const visible = window.visualViewport
  if (!visible) return () => {}
  const update = () => onChange(keyboardHeight(document.documentElement.clientHeight, visible))
  visible.addEventListener('resize', update)
  visible.addEventListener('scroll', update)
  return () => {
    visible.removeEventListener('resize', update)
    visible.removeEventListener('scroll', update)
  }
}
