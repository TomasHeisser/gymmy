# 0009 · Conflictos, primer inicio de sesión y backups

**Estado:** aceptada · 2026-12-21. Completa el punto 3 del [ADR 0003](0003-local-first.md).

## Contexto
"Gana la última escritura" alcanza para el uso diario. Aplicada sin excepciones, en algunos casos borraría datos.

## Decisión
**Si solo cambió un lado, gana ese lado**, sin mirar fechas. Si cambiaron los dos, gana el `updatedAt` más nuevo, salvo:

| Caso | Regla | Qué evita |
|---|---|---|
| Rutina inicial sin editar | Siempre pierde contra una versión editada | Que instalar la app en la Mac pise tu rutina |
| Entrenamiento cerrado en los dos | Vale el que tuvo actividad más tarde; uno vivo le gana a uno descartado | Que una Mac desactualizada, al aplicar el cierre automático (RN-10), acorte o borre un entrenamiento que siguió en el iPhone |
| La misma semana creada en los dos | Queda una, con la última marca de descarga | Semanas repetidas |

**Cuentas**

- El dispositivo recuerda de qué cuenta son sus datos. Cerrar sesión no los borra.
- Al entrar con otra cuenta no se sube ni se baja nada hasta confirmar que se borren los datos locales.
- Una cuenta no autorizada no cambia nada.
- Una sola cuenta administra: invita y quita personas desde la app. Lo controla el servidor, en cada función; que la sección no se vea en las demás cuentas es solo comodidad.

**Importar un backup.** Si los datos retroceden, la sincronización se detiene y pregunta:

- **Juntar los dos** (recomendado): vuelve a bajar todo y conserva lo más nuevo de cada fila.
- **Usar solo el backup:** la nube y los otros dispositivos quedan como en el backup. Pide una segunda confirmación.

## Consecuencias
- ✅ Ningún caso borra datos de la nube sin una decisión explícita.
- ⚠️ Si se edita la misma fila en dos dispositivos sin conexión, una edición se pierde (ya aceptado en el ADR 0003).
- ⚠️ Para combinar dos ediciones a la vez, un reloj muy desajustado todavía puede elegir mal.
- ⚠️ Un reloj atrasado más de 5 minutos puede hacer que la app pregunte por un backup que nadie importó.
