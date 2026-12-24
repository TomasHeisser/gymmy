-- Cuántas series de aproximación se planean (RN-18). Nulo si ninguna.
-- Hay que correrla antes de publicar la versión de la app que la usa.
alter table public.routine_exercises add column if not exists warmup_sets smallint check (warmup_sets in (1, 2));
