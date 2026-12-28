/**
 * El recuadro del foco sirve a quien se mueve con el teclado. Safari también lo muestra
 * cuando la app enfoca un botón sola, como al abrir un panel después de un toque. Por eso
 * se marca en `<html>` si lo último que se usó fue Tab, y `src/index.css` lo oculta si no.
 */
export function followKeyboard(): void {
  const { dataset } = document.documentElement
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab') dataset.keyboard = '' }, true)
  document.addEventListener('pointerdown', () => { delete dataset.keyboard }, true)
}
