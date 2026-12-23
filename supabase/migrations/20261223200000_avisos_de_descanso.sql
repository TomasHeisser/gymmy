-- Qué descanso espera cada dispositivo que le avisen (RF-24, ADR 0010).
-- Hay que correrla antes de desplegar la función `avisar-descanso`.
create table public.rest_alerts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  device_id uuid not null,
  -- Nulo: no hay que avisar, porque se salteó o porque la app está a la vista.
  ends_at timestamptz,
  primary key (user_id, device_id)
);

alter table public.rest_alerts enable row level security;
revoke all on public.rest_alerts from public, anon, authenticated;
grant select, insert, update on public.rest_alerts to authenticated;

create policy "solo lo propio" on public.rest_alerts for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_allowed()))
  with check (user_id = (select auth.uid()) and (select private.is_allowed()));
