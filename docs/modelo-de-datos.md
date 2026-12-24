# Modelo de datos

Las mismas tablas existen en el dispositivo (IndexedDB) y, desde la Fase 2, en Postgres. Los nombres están en inglés porque son los que usa el código.

## La idea principal: plan y registro separados

- **Plan:** lo que querés hacer. Se edita cuando quieras.
- **Registro:** lo que hiciste. Guarda una copia de lo planeado en ese momento.

Si la sesión solo apuntara a la rutina, cambiar `3x 6-10` por `4x 8-12` reescribiría el pasado.

```mermaid
erDiagram
    gyms ||--o{ routines : "se usa en"
    routines ||--o{ routine_days : tiene
    routine_days ||--o{ routine_exercises : tiene
    exercises ||--o{ routine_exercises : "se planea en"

    training_weeks ||--o{ sessions : agrupa
    gyms ||--o{ sessions : "ocurre en"
    sessions ||--o{ session_exercises : tiene
    session_exercises ||--o{ sets : tiene
    exercises ||--o{ session_exercises : "se hace en"
    routine_exercises |o--o{ session_exercises : "da origen a"
```

## Campos comunes

| Campo | Para qué |
|---|---|
| `id` | UUID creado en el dispositivo. Permite crear datos sin conexión y sin choques. Es texto: la rutina inicial, el perfil y los registros de cuerpo usan ids fijos o con la fecha |
| `created_at`, `updated_at` | `updated_at` decide qué versión gana al sincronizar |
| `deleted_at` | Borrado lógico: el borrado también tiene que llegar al otro dispositivo |
| `user_id` | Dueño del dato. Existe solo en Postgres, desde la Fase 2 |

## Plan

**`gyms`** — `name`

**`exercises`** (catálogo)

| Campo | Tipo | Notas |
|---|---|---|
| `name` | texto | |
| `equipment` | enum | `barbell`, `dumbbell`, `machine`, `smith`, `cable`, `bodyweight` |
| `primary_muscle` | enum | Ver lista abajo |
| `secondary_muscles` | lista | |
| `is_unilateral` | booleano | Peso y reps por lado |
| `uses_two_dumbbells` | booleano | Se anota una; el volumen cuenta dos |
| `weight_step_kg` | decimal | 2,5 por defecto |
| `default_rest_seconds` | entero | 180 compuestos, 150 aislamiento |
| `notes` | texto | "Asiento en 4" |

Que el historial se separe por gimnasio **no es un campo**: se deduce de `equipment` (`machine`, `smith` y `cable` se separan). Guardarlo aparte permitiría que se contradigan.

**`routines`** — `name`, `gym_id`

**`routine_days`** — `routine_id`, `name`, `position`, `planned_weekday` (1 a 7, opcional, solo para adherencia)

**`routine_exercises`** — `routine_day_id`, `exercise_id`, `position`, `sets`, `reps_min`, `reps_max`, `reps_by_set` (opcional: el objetivo de cada serie; con él, `sets` y el rango se calculan), `failure_goal` (opcional: `last` o `all`, qué series se planean hasta el fallo), `warmup_sets` (opcional: 1 o 2 aproximaciones), `rest_seconds` (opcional, reemplaza al del ejercicio), `initial_weight_kg` (opcional), `superset_group` (opcional, Fase 5)

**`settings`** (una fila) — `active_routine_id`, `keep_screen_on`

La rutina activa es un puntero y no un `is_active` en cada rutina: así es imposible tener dos activas.

## Registro

**`training_weeks`** — clave `week_start` (siempre lunes), `routine_id`, `is_deload`, `is_paused` (opcional), `plan`

`plan` es una copia en JSON de los días y ejercicios de la semana. Mientras la semana está en curso acompaña los cambios de la rutina; cuando termina, queda fija.

**`sessions`**

| Campo | Tipo | Notas |
|---|---|---|
| `week_start` | fecha | |
| `date` | fecha local | La del inicio, aunque termine después de medianoche |
| `gym_id` | UUID | |
| `routine_day_id`, `day_name` | UUID, texto | El nombre es una copia |
| `started_at`, `finished_at` | instante UTC | Sin `finished_at` está en curso |
| `is_bad_day` | booleano | La descarga se marca en la semana |
| `rest_started_at`, `rest_ends_at` | instante UTC | Horas de inicio y fin del descanso, no segundos restantes |
| `notes` | texto | |

**`session_exercises`** — `session_id`, `exercise_id`, `routine_exercise_id` (opcional), `position`, y las copias `sets`, `reps_min`, `reps_max`, `rest_seconds`

**`sets`**

| Campo | Tipo | Notas |
|---|---|---|
| `session_exercise_id` | UUID | |
| `position` | entero | |
| `type` | enum | `warmup`, `working`, `drop` |
| `weight_kg` | decimal | Con peso corporal: lastre, o ayuda en negativo |
| `to_failure` | booleano, opcional | Se hizo hasta el fallo |
| `reps` | entero | |
| `completed_at` | instante UTC | Vacío = prellenada, todavía no hecha |

Solo cuentan las series con `completed_at`. Ese campo también da el orden real en que se entrenó.

## Lo que se calcula y no se guarda

| Dato | Cómo se obtiene |
|---|---|
| Pendiente u omitido | Está en `plan` y no tiene series hechas esa semana. Si la semana sigue, es pendiente; si terminó, omitido |
| Día que toca | `plan` + sesiones de la semana |
| Prellenado y sugerencia de subir | Series anteriores |
| Volumen, 1RM estimado, récords | Series |

Guardar solo hechos evita datos desactualizados. Además, una PWA no puede ejecutar una tarea el domingo a medianoche: "omitido" tiene que surgir de comparar fechas.

### Fórmulas

- **1RM estimado (Epley):** `peso × (1 + reps / 30)`. Es menos preciso con más de 12 reps; sirve como tendencia.
- **Volumen:** `peso × reps × (2 si usa dos mancuernas) × (2 si es unilateral)`.

## Ejemplo: recuperar un ejercicio

El lunes, en Lower, falta Aductores. Se hace el martes, durante Upper:

| Tabla | Queda |
|---|---|
| `sessions` | La del martes, `day_name = Upper` |
| `session_exercises` | Una fila más, con el `routine_exercise_id` de Aductores **del Lower** |
| `sets` | Con la hora real del martes |

El volumen cae en la fecha correcta y Lower figura completo, sin reabrir la sesión del lunes.

## Fase 4

**`profile`** — `height_cm`, `birth_date`, `sex`, `activity_level`, `goal`, `calorie_adjustment` (opcional: kcal por día que corrigen el gasto estimado)
**`body_weights`** — `date`, `weight_kg`
**`body_measurements`** — `date`, `type`, `value_cm`

## Lista de músculos

Pecho, dorsales, espalda alta, deltoides anterior, deltoides lateral, deltoides posterior, bíceps, tríceps, antebrazo, cuádriceps, isquios, glúteos, aductores, gemelos y abdominales.
