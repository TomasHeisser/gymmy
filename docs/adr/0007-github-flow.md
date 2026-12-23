# 0007 · GitHub Flow con squash

**Estado:** aceptada · 2026-12-21. El tamaño de los PRs se actualizó en [CONTRIBUTING](../../CONTRIBUTING.md).

## Contexto
Trabajan una persona y un asistente. Hay una sola versión en uso y se quiere poder rastrear cada cambio.

## Opciones
- **GitHub Flow:** `main` y ramas cortas.
- **Git Flow:** suma `develop`, `release` y `hotfix`. Útil si se mantienen varias versiones a la vez.
- **Todo directo a `main`:** rápido, sin revisión.

## Decisión
GitHub Flow.

- `main` siempre se puede publicar y solo recibe cambios por PR.
- Ramas `feat/`, `fix/`, `docs/`, `chore/`, con commits [Conventional Commits](https://www.conventionalcommits.org/es/).
- Un propósito por PR y unas 300 líneas como referencia, sin contar archivos generados.
- **Squash:** cada PR queda como un solo commit en `main`.
- Recorrido: issue → rama → PR → commit.

## Consecuencias
- ✅ Historial legible, y revertir un cambio es revertir un commit.
- ⚠️ Los commits intermedios quedan solo en el PR.
- ⚠️ Una rama que sale de otra sin mergear puede dar conflictos después del squash. Conviene partir siempre de `main`.
