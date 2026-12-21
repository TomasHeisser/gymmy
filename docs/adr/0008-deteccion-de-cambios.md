# 0008 · Detectar cambios comparando con la última versión compartida

**Estado:** aceptada · 2026-12-21. Precisa el punto 1 del [ADR 0003](0003-local-first.md).

## Contexto
El ADR 0003 pedía anotar cada cambio en una cola (*outbox*), en la misma transacción. Lo importante de esa idea es la garantía: que ningún cambio se pierda si la app se cierra. Muchas pantallas escriben en Dexie, y pedirle a cada una que además anote es fácil de olvidar.

## Opciones
- **Cola con un middleware de Dexie (DBCore):** captura todas las escrituras en un solo lugar y es inmediata. Hay que agregar la cola a cada transacción, distinguir lo que llega de la nube y excluirla de los backups, que recorren todas las tablas. No sirve para lo que ya existía antes de iniciar sesión: igual hace falta comparar todo una vez.
- **Buscar `updatedAt` posteriores a la última sincronización:** simple, pero depende del reloj y no detecta un backup viejo.
- **Comparar cada fila con la última versión compartida:** se guarda, por fila, el `updatedAt` y el número que le dio el servidor. Lo que es distinto está sin subir.

## Decisión
Comparar, con el estado en una base aparte (`gymmy-sync`).

- **Subida:** cada fila viaja con el número de servidor que el dispositivo conocía. Si ya no es el actual, el servidor no la pisa y responde "conflicto"; el dispositivo baja la novedad, resuelve y vuelve a intentar.
- **Bajada:** cada escritura en el servidor recibe un número creciente y se pide "todo lo posterior al último que vi". No interviene ningún reloj. Un candado por usuario hace que los números se confirmen en orden; sin él, una escritura lenta podría quedar salteada.
- **Sin claves foráneas en Postgres:** se envían padres antes que hijos y se guarda todo lo bajado en una sola transacción. Una fila rechazada no frena al resto.

## Consecuencias
- ✅ La garantía del ADR 0003 se mantiene: lo pendiente se deduce de los datos, no hay nada que pueda faltar anotar.
- ✅ Aplicar cambios de la nube no los vuelve a subir.
- ✅ No cambia `schema.ts` ni los backups.
- ⚠️ Cada sincronización lee todas las tablas. Con unas 4.000 series por año no debería notarse; si algún día molesta, se puede pasar a la cola.
- ⚠️ Una escritura que no actualice `updatedAt` no se sube.
- ⚠️ Una columna nueva necesita su migración en Supabase **antes** de publicar la app. Si falta, la fila queda pendiente con un aviso, y un test lo detecta antes.
