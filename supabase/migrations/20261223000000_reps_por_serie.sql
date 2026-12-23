-- Objetivo de reps de cada serie, como [12, 11, 11, 10]. Nulo si el ejercicio usa un rango.
-- Hay que correrla antes de publicar la versión de la app que la usa.
alter table public.routine_exercises add column if not exists reps_by_set jsonb;
