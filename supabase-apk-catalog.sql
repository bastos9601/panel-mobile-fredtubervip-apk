-- Ejecuta este archivo una sola vez en Supabase > SQL Editor.
-- Los clientes pueden leer el catálogo; solo usuarios autenticados pueden editarlo.
create table if not exists public.apk_catalog (
    id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name text not null check (length(trim(name)) between 1 and 80),
    url text not null check (url ~ '^https://'),
    updated_at timestamptz not null default now()
);

alter table public.apk_catalog add column if not exists logo_url text;

alter table public.apk_catalog enable row level security;

drop policy if exists "Anyone can read APK catalog" on public.apk_catalog;
create policy "Anyone can read APK catalog"
    on public.apk_catalog for select
    to anon, authenticated
    using (true);

drop policy if exists "Authenticated admins manage APK catalog" on public.apk_catalog;
create policy "Authenticated admins manage APK catalog"
    on public.apk_catalog for all
    to authenticated
    using (true)
    with check (true);

grant select on public.apk_catalog to anon, authenticated;
grant insert, update, delete on public.apk_catalog to authenticated;

insert into public.apk_catalog (id, name, url) values
    ('dowforge', 'Dowforge', 'https://dowforge.netlify.app/dowforge/6367074'),
    ('vort3s-tv', 'Vort3s tv', 'https://dowforge.netlify.app/dowforge/0312218'),
    ('cine-x-tv', 'Cine x tv', 'https://dowforge.netlify.app/dowforge/3632942'),
    ('fred-plus-mobile', 'Fred+ mobile', 'https://dowforge.netlify.app/dowforge/3313878'),
    ('fredd-plus-tv-android', 'Fredd+ tv Android', 'https://dowforge.netlify.app/dowforge/0123551'),
    ('fredtus-mobile-espin', 'Fredtus tv MOBILE con espin', 'https://dowforge.netlify.app/dowforge/4255682'),
    ('fredtus-android-espin', 'Fredtus tv Android con espín', 'https://dowforge.netlify.app/dowforge/6270856'),
    ('vip-latino', 'Vip_latino', 'https://dowforge.netlify.app/dowforge/8990599'),
    ('movie-plus', 'Movie +', 'https://dowforge.netlify.app/dowforge/4392889'),
    ('youtube-premium-mobile', 'YouTubes premium MOBILE', 'https://dowforge.netlify.app/dowforge/8283637'),
    ('youtube-music-mobile', 'YouTube miusic mobile', 'https://dowforge.netlify.app/dowforge/6227125'),
    ('youtube-android-tv', 'YouTubes Android tv', 'https://dowforge.netlify.app/dowforge/4561229'),
    ('auvore', 'Auvore', 'https://dowforge.netlify.app/dowforge/7396233'),
    ('vip-play', 'VIP play', 'https://dowforge.netlify.app/dowforge/9202061'),
    ('ipk-lg', 'Ipk LG', 'https://dowforge.netlify.app/dowforge/6168897'),
    ('fredtuber-vip', 'Fredtuber vip', 'https://dowforge.netlify.app/dowforge/1472614'),
    ('fredplay', 'Fredplay', 'https://dowforge.netlify.app/dowforge/0101013')
on conflict (id) do nothing;
