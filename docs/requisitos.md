# Requisitos

Qué tiene que hacer Gymmy y qué queda afuera. El *cómo* está en el modelo de datos y en los ADRs.

## Objetivo

Reemplazar una planilla de cálculo por una app que, en el gimnasio, muestre qué toca hoy y permita registrarlo casi sin escribir. Con esos registros se calcula después el progreso.

**Usuarios:** una persona al principio; más adelante, amigos autorizados. Cada uno ve solo sus datos.

**Dispositivos:** iPhone (prioridad) y Mac.

**Accesibilidad:** la letra sigue el tamaño elegido en el teléfono, hasta el doble, sin que se corte nada; los bordes de botones y campos tienen un contraste de 3 o más.

**Volver:** cada pantalla se repone como estaba, con su lugar y su búsqueda; entrar por una pestaña empieza de cero.

## Glosario

| Término | Significado |
|---|---|
| **Rutina** | Plantilla con días ordenados. Solo una está activa |
| **Día** | Parte de una rutina, con nombre libre: Lower, Upper, Leg… |
| **Prescripción** | Lo planeado para un ejercicio: `3x 6-10`, descanso 3:00 |
| **Sesión** | Un entrenamiento realizado en una fecha. No es el inicio de sesión de la cuenta; en la interfaz siempre dice "entrenamiento" |
| **Serie efectiva** | Serie de trabajo. Cuenta para las métricas |
| **Drop** | Serie que sigue a otra sin descanso y con menos peso |
| **Semana** | De lunes a domingo |
| **Pendiente** | Ejercicio sin hacer de un día ya empezado esta semana |
| **Omitido** | Lo que no se hizo antes de que terminara la semana, sea un ejercicio o un día entero |
| **Descarga** | Semana con menos exigencia a propósito |

## Requisitos funcionales

### Rutinas y catálogo

| ID | Requisito | Fase |
|---|---|---|
| RF-01 | Crear, editar, duplicar y borrar rutinas, y elegir cuál está activa. La pestaña Rutinas muestra primero la que se usa, después las guardadas y el catálogo. Antes de pasar a otra dice qué cambia, y después deja deshacerlo | 1 |
| RF-02 | Agregar, renombrar y reordenar días y ejercicios. En la Mac se ven todos los días juntos: cada cambio de un ejercicio se guarda solo, se puede deshacer y muestra cuántas series por semana suma cada músculo | 1 |
| RF-03 | Definir por ejercicio: series, rango de reps (o un objetivo por serie, como 12-11-11-10), descanso, aproximaciones (ninguna, 1 o 2) y si se hacen hasta el fallo la última serie o todas | 1 |
| RF-04 | Usar un catálogo de ejercicios compartido entre rutinas. Los que suma una versión nueva aparecen solos, sin repetir los creados a mano ni traer de vuelta los borrados. Si uno cambia de nombre, conserva su historial. Se puede borrar uno que no esté en ninguna rutina: lo entrenado queda, y crearlo de nuevo lo recupera | 1 |
| RF-05 | Guardar por ejercicio: equipo, músculos, si es unilateral, si usa dos mancuernas, incremento de peso y nota fija | 1 |
| RF-06 | Traer una rutina inicial (Lower, Upper, Leg, Push, Pull) e importar pesos iniciales desde un archivo privado | 1 |
| RF-07 | Asociar cada rutina a un gimnasio | 1 |
| RF-08 | Agrupar ejercicios en superseries | 5 |
| RF-09 | La primera vez, elegir entre iniciar sesión, crear una rutina propia o usar la de ejemplo | 6 |

### Entrenamiento

| ID | Requisito | Fase |
|---|---|---|
| RF-10 | Abrir en el día que toca, con la opción de elegir otro. Un día ya hecho esta semana muestra las series que se hicieron, con la fecha de lo recuperado en otro. Si quedó incompleto, se ve cuánto se hizo (6/8). Al terminar, muestra lo próximo sin marcarlo como algo que falta. Si hay otro entrenamiento en curso, preguntar cuál se está haciendo: se puede pasar lo hecho al día elegido, seguir, terminarlo o borrarlo | 1 |
| RF-11 | Ver la lista del día con series y reps; al entrar a un ejercicio, el detalle de cada serie | 1 |
| RF-12 | Prellenar peso y reps con la última vez (reglas abajo) | 1 |
| RF-13 | Confirmar una serie sin cambios con un solo toque. Nada se corre de lugar al confirmar, y un segundo toque enseguida no la desmarca. Un peso muy lejos del de la última vez se avisa sin bloquear | 1 |
| RF-14 | Cambiar el peso escribiéndolo en cada serie, o en todas juntas al aceptar la sugerencia de subir o bajar | 1 |
| RF-15 | Agregar series de aproximación y drops en el momento, aunque la rutina no los tenga. Al quitar uno se puede deshacer | 1 |
| RF-16 | Iniciar un timer de descanso al confirmar una serie e indicar qué sigue; un toque lleva ahí. No hay descanso si ya no queda nada por hacer hoy, contando lo que se dejó antes y lo recuperado. Al desmarcar la última serie sigue el descanso de la anterior, y un entrenamiento sin nada hecho se descarta. **Solo visual, sin sonido** (el aviso con la app cerrada es RF-24) | 1 |
| RF-17 | Retomar la sesión y el timer si la app se cierra o se pasa a otra | 1 |
| RF-18 | Opción para mantener la pantalla encendida, en Ajustes | 1 |
| RF-19 | Finalizar la sesión con un botón y registrar su duración. Si falta algo, avisa qué quedó por la mitad y qué sin empezar. Al completar un ejercicio, su pantalla ofrece seguir con el que toca o, si no falta ninguno, finalizar | 1 |
| RF-20 | Sumar a la sesión de hoy ejercicios pendientes de la semana, desde la misma pantalla | 1 |
| RF-21 | Editar sesiones pasadas | 1 |
| RF-22 | Marcar una sesión como día malo y la semana como descarga o en pausa, desde un mismo menú en Hoy y en Historial. La semana lleva una sola marca a la vez | 1 |
| RF-53 | Marcar que una serie se hizo hasta el fallo. Es opcional: si la rutina lo planea, queda marcada al confirmarla (salvo en una descarga) y se puede sacar. Se ve la próxima vez, en el historial y en Progreso, y no cambia sugerencias ni métricas | 1 |
| RF-23 | Sugerir cuándo subir el peso. Nunca lo cambia sola | 1 |
| RF-24 | Avisar el fin del descanso con una notificación cuando se está en otra app o con el teléfono bloqueado; con Gymmy a la vista alcanza el timer. En iPhone funciona sin internet; en Android, no. Se activa en Ajustes, en cada dispositivo, y se elige si suena y vibra; por defecto, no | 2 |
| RF-25 | Proponer una reducción durante la semana de descarga | 5 |
| RF-26 | Reemplazar un ejercicio solo por hoy | 5 |
| RF-27 | Ver en la lista del día el peso de cada ejercicio y si toca subirlo | 6 |
| RF-28 | Al finalizar, ver un resumen: series, volumen, mejoras y qué sube la próxima vez | 6 |
| RF-29 | Ver una ilustración del ejercicio al final de su pantalla | 6 |
| RF-34 | Desde el entrenamiento, cambiar series, reps o descanso en la rutina, o poner otro ejercicio en su lugar, sin perder el historial | 6 |

### Datos y cuenta

| ID | Requisito | Fase |
|---|---|---|
| RF-30 | Exportar e importar todos los datos en JSON | 1 |
| RF-31 | Entrar con Google; solo mails autorizados | 2 |
| RF-32 | Sincronizar iPhone y Mac | 2 |
| RF-54 | Quien administra invita y quita personas desde Cuenta, con su mail de Google | 6 |
| RF-33 | Exportar a PDF y a Google Sheets | 5 |

### Métricas y cuerpo

| ID | Requisito | Fase |
|---|---|---|
| RF-40 | Progresión por ejercicio, con 1RM estimado y récords personales | 3 |
| RF-41 | Volumen por entrenamiento, dentro de cada ejercicio. No se suma por semana: una prensa pesa mucho más que un curl y el total no dice si se mejoró | 3 |
| RF-42 | Series semanales por músculo contra las que planea la rutina, y qué ejercicios faltan para completarlas | 3 |
| RF-43 | Adherencia: días entrenados contra planeados y, aparte, ejercicios completados. Un día a medias cuenta como hecho | 3 |
| RF-44 | Progreso abre con los ejercicios que suben, los que van parejos y los estancados | 3 |
| RF-45 | Comparación entre rutinas, desde la pestaña Rutinas | 3 |
| RF-46 | Calendario mensual con los días entrenados. Debajo se ve el día elegido, o el último de ese mes: lo que se hizo y, si faltó algo, cuántos ejercicios (6 de 8); corregirlo es un paso aparte | 6 |
| RF-47 | Racha de días entrenados, con pausa por semana | 6 |
| RF-48 | Mapa del cuerpo con las series por músculo, y en la ficha de cada ejercicio, con lo que trabaja | 6 |
| RF-49 | Cargar desde el calendario un entrenamiento de un día pasado, con los pesos de la vez anterior | 6 |
| RF-50 | Registrar peso corporal y ver el promedio semanal. Cuerpo abre diciendo si el ritmo es el buscado; medidas, objetivo y pesos cargados están a un toque. Hoy lo recuerda una vez por semana, solo a quien ya lo registra | 4 |
| RF-51 | Calcular un objetivo de calorías según peso, altura, edad, sexo, actividad y meta. Si el peso no cambia al ritmo esperado, propone un ajuste que se guarda con un toque | 4 |
| RF-52 | Medidas corporales opcionales | 4 |

## Reglas de negocio

**RN-01 · Prellenado.** Se usa el primer caso que tenga datos:

1. la última sesión normal con ese mismo ejercicio en ese mismo día de la rutina;
2. la última sesión normal con ese ejercicio en cualquier otro día o rutina;
3. el peso inicial cargado en la rutina, con el máximo del rango de reps: es el peso con el que se llega al techo en la primera serie;
4. el peso vacío, o 0 si es con el peso del cuerpo, y el máximo del rango de reps.

Una sesión es *normal* si no es día malo ni cae en una semana de descarga.

**RN-02 · Gimnasios.** El historial de máquinas, Smith y poleas se separa por gimnasio. El de barra libre, mancuernas y peso corporal se comparte. En un gimnasio nuevo, el peso del otro se muestra solo como referencia.

**RN-03 · El equipo define el ejercicio.** Press plano con barra, con mancuernas y en Smith son tres ejercicios distintos.

**RN-04 · Cuándo cambiar el peso.** La app propone y la persona decide con un toque; nunca cambia sola. Se miran las dos primeras series efectivas, con el mismo peso, de los entrenamientos normales de ese ejercicio. Ejemplo con `3x 8-12` y 40 kg:

| Cómo fue | Qué dice | Qué ofrece |
|---|---|---|
| 12-12-10, una vez | Repetí 40 y confirmalo | Subir igual |
| 12-12-10, dos veces seguidas | Dos veces en 12 reps | Subir a 42,5 |
| 14-14-11: dos reps de más en ambas | Te sobraron reps | Subir a 42,5 |
| El escalón pasa el 10 % del peso y con el nuevo no llegaría al mínimo | Buscá 20 reps antes de subir | Subir igual |
| Subió y la primera serie quedó dos veces debajo de 8 | Dos veces debajo de 8 | Volver a 40, con las reps de aquella vez |

Al subir, las reps vuelven al mínimo del rango. Las reps que se piden ante un escalón grande salen de la fórmula de Epley, la misma del 1RM estimado: son las que igualan el esfuerzo de hacer el mínimo con el peso nuevo. No se aplica con peso corporal, porque el escalón se suma al cuerpo. Con un objetivo por serie cuentan **todas**, cada una en el suyo, y sube lo mismo en cada una.

**RN-05 · Qué peso se anota.**

| Caso | Se anota |
|---|---|
| Mancuernas | El peso de **una** |
| Barra | El total, con la barra incluida |
| Máquina con discos | El total de discos |
| Unilateral | Peso y reps **por lado** |
| Peso corporal | El lastre; 0 si no hay. La ayuda, de una máquina o una banda, va en negativo: 20 kg de ayuda es −20 |

**RN-06 · Volumen.** `peso × reps`, por 2 si usa dos mancuernas y por 2 si es unilateral. Solo cuentan series efectivas y drops confirmados. Con peso corporal, el lastre se suma al peso registrado y la ayuda se resta.

**RN-07 · Series por músculo.** El primario suma 1 y cada secundario 0,5. Un drop no suma otra serie.

**RN-08 · Día que toca.** El siguiente al último entrenado esta semana. Si no queda ninguno, el primero sin hacer. El orden es libre: faltar no saltea el día, y elegir otro no da por perdido el que tocaba. El lunes vuelve a empezar.

**RN-09 · Pendientes.** Solo son pendientes los ejercicios que faltaron en un día ya empezado. Los de un día sin empezar se pueden adelantar, pero no figuran como faltantes. Un ejercicio recuperado se guarda con la fecha real y completa el día al que pertenecía: 6/8 pasa a 7/8 y, con el último, a hecho. Al terminar la semana, lo que falta pasa a omitido.

**RN-10 · Cierre automático.** Si te olvidás de tocar "Finalizar", un entrenamiento sin actividad por 3 horas se da por terminado con la hora de la última serie, para no falsear su duración. No necesita internet, no cierra la cuenta y se puede editar después. Si no tiene series, se descarta.

**RN-11 · Estancamiento.** Tres sesiones normales seguidas sin superar el mejor 1RM estimado anterior.

**RN-12 · Historial intacto.** Editar o borrar una rutina no cambia nada de lo ya registrado.

**RN-13 · Superseries.** Se pasa de un ejercicio al otro sin descanso; al completar la vuelta se descansa el mayor tiempo del bloque. Si tienen distinta cantidad de series, las que sobran se hacen seguidas, con descanso.

**RN-14 · Reemplazo por hoy.** Completa el lugar del ejercicio planeado, pero usa y suma al historial del que se hizo. No se puede cambiar con series confirmadas.

**RN-15 · Descarga.** Se propone un 10 % menos de peso, redondeado al incremento del ejercicio, con las mismas series y reps. Nunca se aplica sola.

**RN-16 · Racha.** Suma cada día entrenado, en cualquier orden; dos entrenamientos el mismo día cuentan uno. El de hoy cuenta desde la primera serie, igual en Historial, Progreso y el resumen. Faltar o descansar no la corta durante la semana. Vuelve a cero solo si la semana termina con dos o más días sin hacer. Una semana en pausa (vacaciones, enfermedad) no la corta, y lo que se entrene en ella suma; tampoco cuenta para la adherencia ni los promedios de Progreso. Se puede pausar la semana en curso o, después, la que la cortó.

**RN-17 · Corregir una serie.** Volver a confirmar una serie anterior a otra ya hecha no reinicia el descanso.

**RN-18 · Aproximación.** El botón agrega, antes de las efectivas, una serie de 5 reps al 75 % del peso; con otro toque suma una de 8 al 50 % adelante. Se puede hasta confirmar la primera serie. Con poco peso, si el redondeo las iguala, va una sola. Si la rutina las planea, aparecen solas, calculadas con la primera serie de ese día; las agregadas con el botón valen solo por ese día. Si ese peso cambia antes de hacerlas, se ajustan, salvo que se hayan corregido a mano. Descansan 1:30, o lo del ejercicio si es menos. No suman volumen ni series. Con ayuda, más liviano es más ayuda: 125 % y 150 %.

## Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-01 | Todo el entrenamiento funciona sin conexión |
| RNF-02 | Desde que se abre la app hasta registrar una serie: 2 toques como máximo |
| RNF-03 | Cada cambio se guarda al instante; no existe un botón "Guardar" durante el entrenamiento |
| RNF-04 | Botones de 44 × 44 px como mínimo, al alcance del pulgar |
| RNF-05 | Modo oscuro |
| RNF-06 | Interfaz en español; acepta coma y punto decimal |
| RNF-07 | Costo de operación: USD 0 |
| RNF-08 | Ningún secreto ni dato personal en el repositorio |
| RNF-09 | Las reglas de negocio tienen tests unitarios |
| RNF-10 | Se lee completa con la letra al 200 % y un lector de pantalla anuncia el fin del descanso |
| RNF-11 | Una versión nueva se descarga sola, pero se usa recién al tocar «Actualizar» en Hoy o al cerrar y volver a abrir. No se ofrece durante un entrenamiento, y después cuenta en tres renglones qué cambió |
| RNF-12 | Desde 1024 px de ancho, las secciones van en un menú lateral, y Historial, Rutinas y Progreso aprovechan el ancho |

## Fuera de alcance

Registro de comidas, integración con Apple Health, edición simultánea del mismo dato y app nativa.

## A definir más adelante

- Ícono e identidad visual definitiva.
