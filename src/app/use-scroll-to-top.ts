import { useEffect } from 'react'

/**
 * Al cambiar solo el hash, el navegador deja el scroll donde estaba y la pantalla
 * se abriría por la mitad. Volver atrás no lo usa: ahí se repone el lugar anterior.
 */
export function useScrollToTop(): void {
  // Con llaves: en navegadores nuevos scrollTo devuelve una promesa, y React la tomaría como función de limpieza.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
}
