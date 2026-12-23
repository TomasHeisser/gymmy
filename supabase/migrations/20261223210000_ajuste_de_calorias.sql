-- Ajuste de calorías según la tendencia del peso (RF-51). Nulo si nunca se guardó uno.
-- Hay que correrla antes de publicar la versión de la app que la usa.
alter table public.profile add column if not exists calorie_adjustment integer;
