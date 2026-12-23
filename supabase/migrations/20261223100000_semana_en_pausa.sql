-- Semana en pausa: no corta la racha (RN-16). Nulo si nunca se pausó.
-- Hay que correrla antes de publicar la versión de la app que la usa.
alter table public.training_weeks add column if not exists is_paused boolean;
