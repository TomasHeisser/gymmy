# Gymmy

App web instalable (PWA) para armar rutinas de gimnasio y registrar pesos y repeticiones, pensada para usarse con una mano entre serie y serie y sin depender de la señal.

**Estado:** en uso, con sincronización entre iPhone y Mac.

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
| 6. Mejoras de uso | Resumen al finalizar, calendario, racha, mapa del cuerpo e ilustraciones |

## Cómo se trabaja

GitHub Flow: cada cambio sale de `main` en una rama corta (`feat/`, `fix/`, `docs/`, `chore/`), entra por pull request y se une con squash. Los commits siguen [Conventional Commits](https://www.conventionalcommits.org/es/).

## Desarrollo

Requiere Node 22 o superior.

```bash
npm install
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm test` | Tests |
| `npm run lint` | Busca errores comunes |
| `npm run build` | Revisa los tipos y genera la app en `dist/` |
| `npm run preview` | Sirve `dist/`, con el modo sin conexión activo |

El diseño está en [requisitos](docs/requisitos.md), [modelo de datos](docs/modelo-de-datos.md), [ADRs](docs/adr/README.md) y [wireframes](docs/wireframes/README.md).

## Créditos

Ilustraciones de ejercicios de [Everkinetic](https://github.com/everkinetic/data), con licencia [CC BY-SA 4.0](public/ejercicios/LICENCIA.md).
