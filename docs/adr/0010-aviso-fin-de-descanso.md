# 0010 · Avisar el fin del descanso con un push

**Estado:** aceptada · 2026-12-23 (RF-24).

## Contexto
iOS pausa la app en segundo plano y no permite que una PWA programe una notificación local. Para avisar mientras se usa otra app, un servidor tiene que enviar un push cuando termina el descanso. El aviso tiene que poder ser **solo visual, sin sonido**.

## Qué permite iOS
- El push funciona solo con la app instalada en la pantalla de inicio (desde iOS 16.4) y con permiso, pedido a partir de un toque.
- Todo push tiene que mostrar una notificación. Si no, iOS puede anular la suscripción.
- **Sin sonido:** la web define la opción `silent: true`. WebKit la transmite al sistema [desde 2023](https://bugs.webkit.org/show_bug.cgi?id=254562), y el formato declarativo de Safari [también la incluye](https://webkit.org/blog/16535/meet-declarative-web-push/), y **lo comprobamos en un iPhone 15 con iOS 27.3**: con la pantalla bloqueada y usando Spotify, el aviso llegó sin sonar ni vibrar.

## Opciones gratuitas
| Opción | Precisión | En contra |
|---|---|---|
| **Supabase Cron:** una tarea SQL revisa cada pocos segundos si terminó un descanso y, solo entonces, llama a una Edge Function | Unos segundos | La tarea corre siempre, también cuando no se entrena; hay que limpiar su registro |
| **Cloudflare Durable Objects:** una alarma por descanso, incluida en el [plan gratis](https://developers.cloudflare.com/durable-objects/platform/pricing/) | La mejor | Otra cuenta, otro despliegue y otro lugar con claves |
| **Edge Function que espera** y, si el descanso es largo, se llama a sí misma | Exacta | Cada proceso vive [150 segundos](https://supabase.com/docs/guides/functions/limits) y puede apagarse antes |
| **No hacerlo** | — | Hay que volver a la app para ver el timer |

## Decisión
**Una Edge Function que espera.** Al empezar un descanso, la app le manda cuándo termina. La función responde enseguida, espera y avisa. A los 110 segundos de vida se llama a sí misma con los mismos datos, y sigue otro proceso.

La tabla `rest_alerts` tiene una fila por dispositivo con el descanso que espera. La función lo anota al empezar y, antes de avisar, mira si sigue siendo ese. Así la app cancela al instante cuando se saltea el descanso.

**Con la app a la vista no avisa**, porque el timer se ve en todas las pantallas. iOS no permite ocultar un aviso que ya llegó, así que hay que evitar mandarlo: unos segundos antes del final, si la app está a la vista, borra esa espera.

Le gana a Supabase Cron, que era la propuesta inicial, porque no deja nada corriendo cuando nadie entrena, no necesita extensiones y avisa en el segundo justo. La función actúa con la sesión de quien la llama: no puede ver más datos que esa persona.

## Consecuencias
- Es un aviso «si se puede»: si el proceso se apaga antes de tiempo o falta señal, no llega. El timer de la app sigue siendo el principal. Si fallara seguido, la alternativa es Cron.
- Necesita señal al empezar **y** al terminar el descanso. Saltarlo sin señal puede dejar llegar un aviso viejo. Sin internet queda el timer de la app, que no la necesita.
- El [plan gratis](https://supabase.com/docs/guides/functions/pricing) incluye 500.000 llamadas por mes; un descanso usa una o dos.
- En iPhone, sonido y vibración van juntos: una web no puede elegir uno solo. Con sonido activado y el teléfono en silencio, decide iOS.
- La clave privada que firma los avisos es secreta: va en Supabase, nunca en la app.
- Las notificaciones comparten `tag`, para que cada una reemplace a la anterior.

## Sin internet: en prueba
iOS 27 no permite programar una notificación desde la web, y pausa la app al salir. Queda ver si se la puede mantener despierta. `public/prueba-sin-conexion.html` mide tres caminos, sin tocar los entrenamientos:

| Camino | Qué se espera |
|---|---|
| Audio mezclado con otra música (`audioSession.type = 'ambient'`) | Que no avise: Safari lo traduce a una [categoría](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/audio/ios/AudioSessionIOS.mm) que iOS silencia en segundo plano |
| Audio en exclusiva (`'playback'`) | Que avise, pero corte Spotify |
| Un atajo que inicia el timer del sistema | Que avise, pero saliendo de Gymmy en cada serie |

Si ninguno sirve sin molestar, se borra la prueba y queda como está.
