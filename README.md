# gym-tracker

> Nombre provisorio.

App web instalable (PWA) para armar rutinas de gimnasio y registrar pesos y repeticiones, pensada para usarse con una mano entre serie y serie y sin depender de la señal.

**Estado:** Fase 0, diseño. Todavía no hay código.

## Idea central

Cada entrenamiento arranca con los pesos y las repeticiones de la última vez. Si repetís lo mismo, alcanza con un toque por serie; solo se edita lo que cambió.

## Fases

| Fase | Alcance |
|---|---|
| 0. Diseño | Requisitos, modelo de datos, decisiones de arquitectura y wireframes |
| 1. MVP local | Rutinas, entrenamiento con prellenado, timer y backup manual |
| 2. Nube | Login, sincronización y aviso de fin de descanso |
| 3. Métricas | Progresión, volumen, adherencia y estancamiento |
| 4. Cuerpo | Peso corporal y objetivo de calorías |
| 5. Extras | Superseries, reemplazos, exportación a PDF y Sheets |

## Cómo se trabaja

GitHub Flow: cada cambio sale de `main` en una rama corta (`feat/`, `fix/`, `docs/`, `chore/`), entra por pull request y se une con squash. Los commits siguen [Conventional Commits](https://www.conventionalcommits.org/es/).
