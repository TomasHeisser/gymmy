# 0011 · Estilo visual: Hierro ajustado

**Estado:** aceptada · 2026-12-23 · ajustada por la [0012](0012-paneles-y-ambar.md)

## Contexto
La app funcionaba, pero la serie que tocaba se distinguía apenas por un borde fino. Se buscaba algo que se entienda de un vistazo entre serie y serie, con personalidad y sin exceso visual.

## Opciones
Se compararon siete maquetas con las mismas pantallas y los mismos datos.

- **Hierro:** negro, ámbar y números enormes. La más clara, pero lo actual crecía tanto que resultaba tosca y movía lo demás.
- **Discos, Anillo y Ambiente:** un color por día. Más livianas; varios colores a la vez distraían.
- **Planilla:** fondo claro. Ordenada, pero encandila de noche.
- **Hierro fino y Hierro suave:** más livianas, con menos carácter.

## Decisión
**Hierro ajustado.** Lo que toca ahora se destaca **por color, nunca por tamaño**.

- **Un solo acento, el ámbar:** lo que toca, lo que se puede tocar y lo logrado. Se deja de usar el verde.
- **El rojo, solo para borrar o quitar** (agregado el 2026-12-24): esos botones se veían iguales a los demás. No marca errores ni avisos.
- **Barlow Condensed** para títulos y números; **Barlow** para el resto.
- **Líneas en vez de tarjetas** en las listas. El fondo de panel queda para formularios y avisos.
- **Nada cambia de lugar al marcar una serie:** todos los renglones miden lo mismo.
- **Al tocar algo, se atenúa enseguida** (agregado el 2026-12-24): una sola regla para botones y enlaces, sin cambiar de tamaño. Los estilos de los botones viven en `src/ui/button-styles.ts`.
- Los valores viven en `src/index.css`; las pantallas no escriben colores a mano.

## Consecuencias
- ✅ La serie actual se encuentra sin leer, y es más difícil tocar otra por error.
- ✅ Cambiar un color o una letra es cambiar un solo archivo.
- ⚠️ Con un solo color, los estados también necesitan forma o texto: un tilde, un número o una palabra.
- ⚠️ Las letras se incluyen en la app, para que funcione sin conexión: suman unos KB a la primera carga.
