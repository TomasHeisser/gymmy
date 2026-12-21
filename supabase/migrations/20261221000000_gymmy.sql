-- Gymmy: tablas, permisos y sincronización (ADR 0004, 0008 y 0009).
-- Se ejecuta una sola vez en un proyecto vacío. Los cambios futuros van en otra migración.

-- ---------------------------------------------------------------- Acceso
-- Este esquema no se publica en la API: desde la app no se puede ni nombrar.
create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table private.allowed_emails (
  email text primary key check (email = lower(trim(email))),
  added_at timestamptz not null default now()
);
-- Sin políticas ni permisos: solo se edita desde el panel de Supabase.
alter table private.allowed_emails enable row level security;
revoke all on private.allowed_emails from public, anon, authenticated;

-- Lee la cuenta actual y no el mail del token: sacar a alguien de la lista rige
-- al instante. Exigir la identidad de Google evita que alguien se registre con
-- contraseña usando un mail autorizado ajeno.
create function private.is_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from auth.users u
    join auth.identities i on i.user_id = u.id and i.provider = 'google'
    join private.allowed_emails a on a.email = lower(u.email)
    where u.id = auth.uid()
  )
$$;

-- `p_user` no elige el dueño: solo confirma que la cuenta no cambió (por ejemplo,
-- en otra pestaña) mientras se sincronizaba.
create function private.assert_access(p_user uuid) returns void
language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null or p_user is distinct from auth.uid() then
    raise exception 'La cuenta cambió' using errcode = 'GY001';
  end if;
  if not private.is_allowed() then
    raise exception 'Cuenta no autorizada' using errcode = 'GY002';
  end if;
end $$;

-- ---------------------------------------------------------------- Versión del servidor
create sequence private.server_seq;

-- Una escritura por vez para cada usuario. Sin esto, un número más chico podría
-- confirmarse después que uno más grande y el otro dispositivo se lo saltearía.
create function private.lock_user() returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0))
$$;

create function private.stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    perform private.lock_user();
    new.user_id := auth.uid();
  end if;
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.id := old.id;
  end if;
  new.server_seq := nextval('private.server_seq');
  return new;
end $$;

-- ---------------------------------------------------------------- Tablas
-- La clave incluye al usuario porque la rutina inicial usa los mismos ids para todos.
-- No hay claves foráneas entre tablas: ver ADR 0008.

create table public.gyms (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.exercises (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  equipment text not null,
  primary_muscle text not null,
  secondary_muscles jsonb not null,
  is_unilateral boolean not null,
  uses_two_dumbbells boolean not null,
  weight_step_kg numeric not null,
  default_rest_seconds integer not null,
  notes text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.routines (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  gym_id text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.routine_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  routine_id text not null,
  name text not null,
  position integer not null,
  planned_weekday integer,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.routine_exercises (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  routine_day_id text not null,
  exercise_id text not null,
  position integer not null,
  sets integer not null,
  reps_min integer not null,
  reps_max integer not null,
  rest_seconds integer,
  initial_weight_kg numeric,
  superset_group text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  active_routine_id text not null,
  keep_screen_on boolean not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.training_weeks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  week_start date not null,
  routine_id text not null,
  is_deload boolean not null,
  plan jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  week_start date not null,
  date date not null,
  gym_id text not null,
  routine_day_id text not null,
  day_name text not null,
  started_at timestamptz not null,
  finished_at timestamptz,
  is_bad_day boolean not null,
  rest_started_at timestamptz,
  rest_ends_at timestamptz,
  notes text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.session_exercises (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  session_id text not null,
  exercise_id text not null,
  routine_exercise_id text,
  position integer not null,
  sets integer not null,
  reps_min integer not null,
  reps_max integer not null,
  rest_seconds integer not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.sets (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  session_exercise_id text not null,
  position integer not null,
  type text not null,
  weight_kg numeric,
  reps integer,
  completed_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.profile (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  height_cm numeric not null,
  birth_date date not null,
  sex text not null,
  activity_level text not null,
  goal text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.body_weights (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  weight_kg numeric not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

create table public.body_measurements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  type text not null,
  value_cm numeric not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null,
  primary key (user_id, id)
);

-- Padres antes que hijos.
create function private.sync_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'gyms',
    'exercises',
    'routines',
    'routine_days',
    'routine_exercises',
    'settings',
    'training_weeks',
    'sessions',
    'session_exercises',
    'sets',
    'profile',
    'body_weights',
    'body_measurements'
  ]
$$;

-- ---------------------------------------------------------------- Row Level Security
-- No hay permiso ni política de borrado: los borrados son lógicos.
do $$
declare
  tbl text;
begin
  foreach tbl in array private.sync_tables() loop
    execute format('create index on public.%I (user_id, server_seq)', tbl);
    execute format('create trigger stamp before insert or update on public.%I for each row execute function private.stamp()', tbl);
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
    execute format('grant select, insert, update on public.%I to authenticated', tbl);
    execute format('create policy "leer lo propio" on public.%I for select to authenticated
      using (user_id = (select auth.uid()) and (select private.is_allowed()))', tbl);
    execute format('create policy "crear lo propio" on public.%I for insert to authenticated
      with check (user_id = (select auth.uid()) and (select private.is_allowed()))', tbl);
    execute format('create policy "modificar lo propio" on public.%I for update to authenticated
      using (user_id = (select auth.uid()) and (select private.is_allowed()))
      with check (user_id = (select auth.uid()) and (select private.is_allowed()))', tbl);
  end loop;
end $$;

-- ---------------------------------------------------------------- Sincronización
-- Las dos funciones corren con los permisos de quien llama: RLS también las limita.

-- Novedades con número mayor a `p_after`, en orden.
create function public.sync_pull(p_user uuid, p_after bigint, p_limit integer default 1000) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  tbl text;
  parts text[] := '{}';
  result jsonb;
begin
  perform private.assert_access(p_user);
  foreach tbl in array private.sync_tables() loop
    parts := parts || format(
      '(select %1$L as tbl, t.server_seq as seq, to_jsonb(t) - ''user_id'' - ''server_seq'' as data
        from public.%1$I t where t.user_id = $1 and t.server_seq > $2 order by t.server_seq limit $3)', tbl);
  end loop;
  execute 'select coalesce(jsonb_agg(jsonb_build_object(''table'', tbl, ''seq'', seq, ''row'', data) order by seq), ''[]'')
    from (select * from (' || array_to_string(parts, ' union all ') || ') u order by seq limit $3) page'
    into result using auth.uid(), p_after, least(greatest(p_limit, 1), 1000);
  return result;
end $$;

-- Guarda una lista de {table, base, row}. `base` es la versión del servidor que el
-- dispositivo conocía: si ya no es la actual responde `conflict` y no pisa nada.
-- Una fila inválida se informa como `error` sin frenar a las demás.
create function public.sync_push(p_user uuid, p_changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  change jsonb;
  result jsonb := '[]';
  tbl text;
  cols text[];
  col_list text;
  unknown text;
  seq bigint;
begin
  perform private.assert_access(p_user);
  perform private.lock_user();
  for change in select value from jsonb_array_elements(p_changes) with ordinality order by ordinality loop
    begin
      tbl := change ->> 'table';
      if tbl is null or not tbl = any (private.sync_tables()) then
        raise exception 'Tabla desconocida: %', tbl;
      end if;
      select array_agg(attname::text), string_agg(quote_ident(attname), ', ') into cols, col_list
        from pg_attribute
        where attrelid = format('public.%I', tbl)::regclass and attnum > 0 and not attisdropped
          and attname not in ('user_id', 'server_seq');
      -- Si falta una migración es mejor avisar que perder el dato en silencio.
      select k into unknown from jsonb_object_keys(change -> 'row') k where not k = any (cols) limit 1;
      if unknown is not null then
        raise exception 'Columna desconocida: %.%', tbl, unknown;
      end if;

      seq := null;
      execute format(
        'update public.%1$I t set (%2$s) = (select %2$s from jsonb_populate_record(t, $1))
          where t.user_id = $2 and t.id = $1 ->> ''id'' and t.server_seq = $3 returning t.server_seq', tbl, col_list)
        into seq using change -> 'row', auth.uid(), (change ->> 'base')::bigint;
      if seq is null then
        execute format(
          'insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)
            on conflict (user_id, id) do nothing returning server_seq', tbl, col_list)
          into seq using change -> 'row';
      end if;
      result := result || case when seq is null
        then jsonb_build_object('status', 'conflict')
        else jsonb_build_object('status', 'ok', 'seq', seq) end;
    exception when others then
      result := result || jsonb_build_object('status', 'error', 'message', sqlerrm);
    end;
  end loop;
  return result;
end $$;

-- Postgres deja ejecutar funciones a todos, salvo que se diga lo contrario.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_allowed(), private.assert_access(uuid), private.lock_user(), private.sync_tables() to authenticated;
revoke execute on function public.sync_pull(uuid, bigint, integer), public.sync_push(uuid, jsonb) from public, anon;
grant execute on function public.sync_pull(uuid, bigint, integer), public.sync_push(uuid, jsonb) to authenticated;
