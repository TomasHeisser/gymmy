-- Qué series se planean hasta el fallo (RF-03). Nulo si ninguna.
-- Hay que correrla antes de publicar la versión de la app que la usa.
alter table public.routine_exercises add column if not exists failure_goal text check (failure_goal in ('last', 'all'));
