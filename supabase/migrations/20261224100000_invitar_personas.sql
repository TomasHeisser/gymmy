-- Invitar personas desde la app, sin escribir SQL (RF-54, ADR 0009).
-- Hay que correrla antes de publicar la versión de la app que la usa.
alter table private.allowed_emails add column is_admin boolean not null default false;
-- Administra quien se autorizó primero: quien armó el proyecto.
update private.allowed_emails set is_admin = true
  where email = (select email from private.allowed_emails order by added_at, email limit 1);

-- Las funciones de abajo leen y escriben la lista con los permisos de quien las
-- creó, así que cada una tiene que preguntar esto primero.
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_allowed() and exists (
    select 1
    from auth.users u
    join private.allowed_emails a on a.email = lower(u.email)
    where u.id = auth.uid() and a.is_admin
  )
$$;

create function private.assert_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo para quien administra' using errcode = 'GY003';
  end if;
end $$;

-- Para los demás responde vacío, sin error: así la app sabe si mostrar la sección.
create function public.allowed_people() returns table (email text, is_admin boolean, has_joined boolean)
language sql stable security definer set search_path = '' as $$
  select a.email, a.is_admin, exists (select 1 from auth.users u where lower(u.email) = a.email)
  from private.allowed_emails a
  where private.is_admin()
  order by a.added_at, a.email
$$;

create function public.allow_person(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  clean text := lower(trim(p_email));
begin
  perform private.assert_admin();
  if clean is null or length(clean) > 254 or clean !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Mail inválido' using errcode = 'GY004';
  end if;
  insert into private.allowed_emails (email) values (clean) on conflict do nothing;
end $$;

-- Quien administra no se puede quitar: nadie podría volver a invitar.
create function public.remove_person(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  delete from private.allowed_emails a where a.email = lower(trim(p_email)) and not a.is_admin;
end $$;

-- Postgres deja ejecutar funciones a todos, salvo que se diga lo contrario.
revoke execute on function private.is_admin(), private.assert_admin() from public, anon, authenticated;
revoke execute on function public.allowed_people(), public.allow_person(text), public.remove_person(text) from public, anon;
grant execute on function public.allowed_people(), public.allow_person(text), public.remove_person(text) to authenticated;
