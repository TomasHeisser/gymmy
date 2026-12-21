# 0003 · Guardar primero en el dispositivo y sincronizar después

**Estado:** aceptada · 2026-12-21

## Contexto
En el gimnasio la señal puede fallar y nadie quiere esperar una respuesta del servidor entre series. Los datos también tienen que llegar a la Mac.

## Opciones
- **Servidor primero:** simple, pero sin señal no funciona.
- **Local primero, con sincronización propia:** la app lee y escribe siempre en el dispositivo; los cambios se envían cuando hay red.
- **Local primero, con un motor existente** (PowerSync, RxDB): resuelve más casos, con otra dependencia y menos aprendizaje.

## Decisión
Local primero, con sincronización propia sobre IndexedDB, usando Dexie.

1. Cada cambio se guarda y se anota en una cola (*outbox*), en la misma transacción.
2. Con red, se envía la cola y se traen las novedades.
3. Si dos versiones chocan, **gana la última escritura** según `updated_at`.

## Consecuencias
- ✅ Respuesta inmediata, con o sin señal.
- ✅ La Fase 1 sirve por sí sola, sin backend.
- ⚠️ Con "gana la última", si se edita el mismo dato en dos dispositivos, una edición se pierde. Se acepta porque no se usan a la vez.
- ⚠️ Un reloj desajustado puede elegir mal al ganador.
- ⚠️ Es la parte más delicada del sistema: necesita tests propios.
- ⚠️ Hasta la Fase 2, si se borra la app se pierden los datos. Se compensa con el backup en JSON.
