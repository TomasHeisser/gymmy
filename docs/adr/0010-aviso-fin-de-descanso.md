# 0010 · Avisar el fin del descanso con un push

**Estado:** en prueba · 2026-12-23. Está hecho el paso 1 de la propuesta (`docs/nube.md`, punto 8); el aviso definitivo, no (RF-24).

## Contexto
iOS pausa la app en segundo plano y no permite que una PWA programe una notificación local. Para avisar mientras se usa otra app, un servidor tiene que enviar un push cuando termina el descanso. El aviso tiene que ser **visual, sin sonido**.

## Qué permite iOS
- El push funciona solo con la app instalada en la pantalla de inicio (desde iOS 16.4) y con permiso, pedido a partir de un toque.
- Todo push tiene que mostrar una notificación. Si no, iOS puede anular la suscripción.
- **Sin sonido:** la web define la opción `silent: true`. WebKit la transmite al sistema [desde 2023](https://bugs.webkit.org/show_bug.cgi?id=254562), y el formato declarativo de Safari [también la incluye](https://webkit.org/blog/16535/meet-declarative-web-push/), pero no encontramos una fuente de Apple que asegure que el iPhone la respeta. **Hay que probarlo.**

## Opciones gratuitas
| Opción | Precisión | En contra |
|---|---|---|
| **Supabase Cron:** una tarea SQL revisa cada pocos segundos si terminó un descanso y, solo entonces, llama a una Edge Function | Unos segundos | La tarea corre siempre, también cuando no se entrena; hay que limpiar su registro |
| **Cloudflare Durable Objects:** una alarma por descanso, incluida en el [plan gratis](https://developers.cloudflare.com/durable-objects/platform/pricing/) | La mejor | Otra cuenta, otro despliegue y otro lugar con claves |
| **Edge Function que espera** | Buena | No sirve: en el plan gratis vive [150 segundos](https://supabase.com/docs/guides/functions/limits) y hay descansos de 180 |
| **No hacerlo** | — | Hay que volver a la app para ver el timer |

## Propuesta
1. **Primero una prueba corta en el iPhone:** un push con `silent: true`, con la pantalla bloqueada y en otra app. Si suena, no se implementa.
2. Si no suena, **Supabase Cron**: no suma cuentas y unos segundos de diferencia no importan. Si se atrasa demasiado, Durable Objects.

## Riesgos
- Necesita señal al empezar **y** al terminar el descanso. El timer de la app sigue siendo el principal.
- Saltar o cambiar el descanso tiene que cancelar el aviso; sin señal, puede llegar uno viejo.
- La clave privada que firma los push es secreta: va en Supabase, nunca en la app.

## A confirmar antes de aceptarla
- [ ] `silent: true` no suena ni vibra en iPhone 15 con iOS 27.3.
- [ ] Cuánto tarda en llegar con la pantalla bloqueada y con un modo de concentración.
- [ ] Límites del plan gratis para Cron y Edge Functions.
- [ ] Si las notificaciones se acumulan o cada una reemplaza a la anterior (`tag`).
