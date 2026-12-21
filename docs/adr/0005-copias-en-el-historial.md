# 0005 · Copiar la prescripción en cada sesión

**Estado:** aceptada · 2026-12-21

## Contexto
Las rutinas cambian. Lo ya entrenado no puede cambiar con ellas.

## Opciones
- **Apuntar a la rutina:** sin datos repetidos, pero editarla modifica el pasado.
- **Versionar la rutina completa:** correcto, con consultas más complejas.
- **Copiar lo necesario en la sesión:** repite unos pocos campos y es fácil de leer.

## Decisión
Copiar. Cada sesión guarda nombre del día, series, rango y descanso. Cada semana guarda su plan.

## Consecuencias
- ✅ Editar o borrar una rutina es seguro.
- ✅ La adherencia de una semana vieja se calcula con el plan de *esa* semana.
- ⚠️ Hay datos repetidos a propósito. No es un error de normalización: "lo planeado hoy" y "lo planeado aquel día" son datos distintos.
- El nombre del ejercicio **no** se copia: corregir un error de tipeo sí debe verse en todo el historial.
