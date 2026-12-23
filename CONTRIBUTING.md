# Cómo se trabaja

[GitHub Flow](docs/adr/0007-github-flow.md): issue → rama corta desde `main` → pull request → squash.

## Pull requests

- **Un propósito.** Un rediseño y un arreglo van en PRs distintos. Tampoco se parte un cambio solo para llegar a un número.
- **Tamaño: entre 100 y 400 líneas.** Más de 400 se justifica en la descripción; más de 800 se divide. No cuentan imágenes, `package-lock.json` ni archivos generados. Es una guía para que se pueda revisar de una sentada, no una meta.
- **Siempre funciona.** Con cada PR mergeado, la app anda y pasan lint, tests y build.
- **Rastreable.** Se vincula a su issue y queda como un solo commit en `main`, con [Conventional Commits](https://www.conventionalcommits.org/es/).
- **Revisión.** Primero se revisa el código; después se pide el visto bueno para mergear.

La [plantilla](.github/pull_request_template.md) pide qué cambia, por qué y cómo se probó.

## PRs encadenados

Si un cambio necesita a otro que todavía no entró, su rama sale de esa y el PR apunta a ella, así muestra solo lo propio. Se mergean en orden: después de cada squash, el siguiente pasa a apuntar a `main`.

Cada merge a `main` publica la app. Una serie que cambia el aspecto se mergea completa, para no publicar pantallas a medio hacer.
