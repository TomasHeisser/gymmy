-- Si la serie se hizo hasta el fallo (RF-53). Nulo si nunca se marcó.
-- Hay que correrla antes de publicar la versión de la app que la usa.
alter table public.sets add column if not exists to_failure boolean;
