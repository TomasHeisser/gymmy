# 0002 · React, TypeScript y Vite

**Estado:** aceptada · 2026-12-21

## Contexto
Una app de una sola persona, muy interactiva, que corre completa en el teléfono. También es un proyecto para aprender.

## Opciones
- **React:** más material, librerías y demanda laboral.
- **Svelte o Vue:** menos código, ecosistema más chico.
- **Angular:** completo, pero pesado para este tamaño.
- **Next.js:** su fuerte es renderizar en el servidor, que acá no hace falta.

## Decisión
React + TypeScript + Vite, con Tailwind para estilos, `vite-plugin-pwa` para el uso sin conexión y Vitest y Playwright para tests.

Las reglas de negocio van en **funciones puras**, sin React ni base de datos: entran datos y sale un resultado. Se prueban en milisegundos y no dependen de la interfaz.

## Consecuencias
- ✅ Los tipos describen el modelo y detectan errores antes de ejecutar.
- ⚠️ React pide aprender conceptos propios, como estado y efectos.
- ⚠️ Son varias dependencias para mantener al día.
