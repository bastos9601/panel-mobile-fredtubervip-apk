-- Ejecutar una vez en Supabase SQL Editor para guardar enlaces de logos.
alter table public.apk_catalog add column if not exists logo_url text;
