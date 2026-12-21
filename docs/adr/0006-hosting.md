# 0006 · Empezar en GitHub Pages

**Estado:** aceptada · 2026-12-21

## Contexto
Para instalarse y funcionar sin conexión, una PWA necesita HTTPS. La primera idea era Cloudflare Pages.

## Opciones
- **GitHub Pages:** gratis para repositorios públicos (con uno privado hay que pagar), sin crear otra cuenta. Límites: sitio de 1 GB y unos 100 GB de tráfico por mes; la app pesa menos de 1 MB.
- **Cloudflare Pages:** además da una vista previa por PR y convive con el servicio de push. Requiere una cuenta.

## Decisión
GitHub Pages en la Fase 1. En la Fase 2, cuando haga falta el push, se vuelve a evaluar.

## Consecuencias
- ✅ La app puede estar publicada el primer día.
- ⚠️ No hay vista previa por PR: los cambios se prueban en local.
- ⚠️ **Los datos locales pertenecen a la dirección web y a la app instalada.** Si cambia la URL hay que exportar, reinstalar e importar. Desde la Fase 2 alcanza con iniciar sesión.
