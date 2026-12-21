# 0004 · Supabase como backend

**Estado:** aceptada · 2026-12-21. Se implementa en la Fase 2.

## Contexto
Hace falta login con Google, una base de datos y que cada usuario vea solo lo suyo, sin costo.

## Opciones
- **Supabase:** Postgres con login y permisos por fila.
- **Firebase:** ya trae sincronización offline, pero no es relacional, y rutina → día → ejercicio → serie sí lo es.
- **Backend propio:** se aprende más de servidores; hay que construir y mantener login, API y hosting.

## Decisión
Supabase.

La app habla directo con la base, así que la seguridad no puede depender de la interfaz. Se usa **Row Level Security**: Postgres revisa en cada consulta que la fila sea del usuario. Una lista de mails autorizados limita quién entra.

## Consecuencias
- ✅ SQL estándar: los datos se pueden mover a otro Postgres.
- ✅ La clave pública puede estar en el código; quien protege es RLS.
- ⚠️ La clave `service_role` ignora RLS: **nunca** va en la app ni en el repositorio.
- ⚠️ Cada tabla nueva necesita sus políticas y un test que intente leer datos ajenos.
- ⚠️ En el plan gratis, el proyecto se pausa tras una semana sin uso.
