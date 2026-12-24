# Conectar la nube

Guía para guardar los datos en Supabase y entrar con Google. Lleva una media hora y es gratis. Hasta que no la completes, la app funciona igual que siempre, solo en el dispositivo.

> Los nombres de los menús son de diciembre de 2026. Supabase y Google los cambian seguido: si no encontrás uno, buscá el concepto.

## Qué clave se puede compartir

| Dato | Empieza con | ¿Se puede publicar? |
|---|---|---|
| URL del proyecto | `https://….supabase.co` | Sí |
| Clave pública (*publishable*) | `sb_publishable_` | Sí. No da acceso a datos: eso lo decide RLS |
| Clave secreta (*secret* o `service_role`) | `sb_secret_` | **Nunca.** Ignora RLS y puede leer todo |
| Secreto de Google (*client secret*) | `GOCSPX-` | **Nunca.** Va solo en el panel de Supabase |
| Contraseña de la base | — | **Nunca.** La app no la usa |

Si una clave secreta se filtra, anulala desde el panel y creá otra. Borrarla de un commit no alcanza.

**Antes de empezar, exportá un backup desde la app.**

## 1. Crear el proyecto
1. En [supabase.com](https://supabase.com), creá un proyecto en el plan gratis. Elegí la región más cercana y guardá la contraseña en tu gestor.
2. Abrí **SQL Editor**, pegá todo `supabase/migrations/20261221000000_gymmy.sql` y ejecutalo **una sola vez**. Tiene que terminar sin errores. Después, lo mismo con los otros archivos de esa carpeta, en orden de fecha, salvo el de invitar personas, que va en el paso 2.

## 2. Autorizar mails
En **SQL Editor**, con los mails en minúscula:

```sql
insert into private.allowed_emails (email) values ('vos@gmail.com');
```

El primero que cargues es quien administra, así que empezá por el tuyo y **recién después** ejecutá `supabase/migrations/20261224100000_invitar_personas.sql`. Para comprobarlo: `select email from private.allowed_emails where is_admin;`.

A los demás los invitás desde la app, en **Cuenta y datos → Personas**. Quitar a alguien rige al instante y no borra sus datos. Estos mails no van en el repositorio.

## 3. Configurar Google
1. En Supabase, **Authentication → Providers → Google**, copiá la **Callback URL** (`https://….supabase.co/auth/v1/callback`).
2. En [console.cloud.google.com](https://console.cloud.google.com), creá un proyecto y abrí **Google Auth Platform**.
3. En **Branding**, poné el nombre de la app y tu mail.
4. En **Audience**, elegí **External**. Podés dejarla en modo de prueba. No hace falta cargar *test users*: Google [no los pide](https://support.google.com/cloud/answer/15549945) si la app solo usa nombre, mail y perfil.
5. En **Data Access**, solo hacen falta `openid`, `email` y `profile`.
6. En **Clients → Create**, tipo **Web application**:
   - *Authorized JavaScript origins*: `https://TU-USUARIO.github.io` y `http://localhost:5173`
   - *Authorized redirect URIs*: la Callback URL del punto 1
7. Pegá el Client ID y el Client Secret en el panel de Supabase y activá Google.

## 4. Configurar el acceso en Supabase
1. **Authentication → URL Configuration**:
   - *Site URL*: `https://TU-USUARIO.github.io/gymmy/`
   - *Redirect URLs*: esa misma dirección y `http://localhost:5173/gymmy/`

   Van con la barra final y sin `#`. Si no coinciden, Google te devuelve a otra página.
2. **Authentication → Providers**: desactivá **Email**. Solo se entra con Google.

## 5. Cargar las variables
La URL y la clave pública están en **Settings → API Keys** o en el botón **Connect**.

**En tu Mac:** copiá `.env.example` como `.env.local` (git lo ignora), completalo y reiniciá `npm run dev`. Ojo: si entrás con tu cuenta, estás usando tus datos reales.

**En GitHub:** en el repositorio, **Settings → Secrets and variables → Actions → Variables → New repository variable**. Creá `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`, y volvé a ejecutar el workflow **Publicar**. Son *Variables* y no *Secrets* porque terminan a la vista dentro de la app.

## 6. Verificar los permisos
Hacelo **antes** de subir tus datos.

**Todas las tablas tienen RLS.** En SQL Editor; no tiene que devolver filas:

```sql
select relname from pg_class
where relnamespace in ('public'::regnamespace, 'private'::regnamespace) and relkind = 'r' and not relrowsecurity;
```

**Sin iniciar sesión no se lee nada.** En la terminal; tiene que responder `permission denied`:

```bash
curl "https://TU-PROYECTO.supabase.co/rest/v1/sets?select=*" -H "apikey: sb_publishable_…"
```

**Una cuenta ajena no ve nada.** Después de sincronizar, tiene que dar 0 aunque la tabla tenga datos:

```sql
begin;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000"}', true);
set local role authenticated;
select count(*) from public.sets;
rollback;
```

**Un mail no autorizado no entra.** Iniciá sesión con otra cuenta de Google, en una ventana privada. La app tiene que decir "Esta cuenta no está autorizada".

## 7. Primer inicio de sesión
1. **Primero en el iPhone**, que tiene tu historial: abrí la app instalada, tocá el ícono de cuenta (arriba a la derecha) y después **Iniciar sesión con Google**, y esperá "Todo sincronizado".
2. Después en la Mac, con la misma cuenta. Su rutina inicial no pisa la tuya.

Si en el iPhone el inicio de sesión termina en Safari en vez de volver a la app, avisá: es un punto que solo se puede comprobar en el teléfono.

## 8. Aviso de descanso (opcional)
Avisa el fin del descanso con la app cerrada. El porqué está en el [ADR 0010](adr/0010-aviso-fin-de-descanso.md). Sin esto, la opción no aparece en la app.

1. **Crear las claves.** En la terminal: `npx web-push generate-vapid-keys`. Son dos: la app usa la pública para suscribirse, y el servidor firma cada aviso con la privada. Así Apple sabe que lo mandamos nosotros.
2. **Guardarlas en Supabase.** En **Edge Functions → Secrets**, creá `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`. La privada no va en ningún otro lado.
3. **Crear la tabla.** En el SQL Editor, ejecutá `supabase/migrations/20261223200000_avisos_de_descanso.sql`.
4. **Crear la función.** En **Edge Functions → Deploy a new function → Via Editor**, con el nombre `avisar-descanso`: tiene que ser ese, porque se llama a sí misma. Pegá todo `supabase/functions/avisar-descanso/index.ts` y tocá **Deploy**. Para actualizarla, se reemplaza el código y se despliega otra vez.
5. **Mostrar la opción.** Creá en GitHub la variable `VITE_VAPID_PUBLIC_KEY` con la clave pública y volvé a ejecutar el workflow **Publicar**.

Si un aviso no llega, mirá **Edge Functions → avisar-descanso → Logs**.

## Para tener en cuenta
- **Pausa:** en el plan gratis, el proyecto se pausa tras una semana de poca actividad. Se reactiva desde el panel. Mientras tanto la app sigue guardando en el dispositivo.
- **Backups:** el plan gratis no reemplaza al tuyo. Seguí exportando cada tanto.
- **Borrar un usuario** en Authentication borra también todos sus datos de la nube.
- **Cambios en las tablas:** cada uno va en un archivo nuevo de `supabase/migrations/`, y se ejecuta **antes** de publicar la versión de la app que lo usa.
